"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, settings } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { getCurrentUser, requireAdmin } from "@/modules/auth/guard";
import type { ActionResult } from "@/modules/leads/actions";
import { invalidateSettings } from "@/modules/settings/get";
import { digitsOf, eoxDescribeFull, eoxFields, eoxFindByCnpj, eoxFindByCode, eoxForget, eoxLoginCached, withEox } from "./client";
import { parseBlockRules, parseQualRules, QUAL_BLOCKS_KEY, QUAL_RULES_KEY } from "@/config/eox-qualify-fields";
import { EOX_KEY, eoxReady, parseEox } from "./config";
import { ensureEoxId, eoxBaseUrl, eoxProfileUrl, eoxRecordForCall, eoxStep, loadEox, syncEoxLinks, type EoxStep } from "./sync";

const fail = (message: string): ActionResult => ({ ok: false, message });

/** Salva a integração. Chave de acesso em branco = mantém a que já estava. Só o Adm. */
export async function saveEoxConfigAction(input: unknown): Promise<ActionResult> {
  const me = await requireAdmin();
  const old = await loadEox();
  const c = parseEox(input);
  if (!c.accessKey) c.accessKey = old.accessKey;
  if (c.on && (!c.baseUrl || !c.username || !c.accessKey || !c.cnpjField)) return fail("Preencha endereço, usuário, chave de acesso e o campo do CNPJ para ligar.");
  await db.insert(settings).values({ key: EOX_KEY, value: c, updatedBy: me.id }).onConflictDoUpdate({ target: settings.key, set: { value: c, updatedAt: new Date(), updatedBy: me.id } });
  invalidateSettings();
  await logAudit(db, { userId: me.id, entity: "setting", action: "alterou integração EOX", field: EOX_KEY, newValue: c.on ? `ligada (${c.baseUrl}, usuário ${c.username})` : "desligada" });
  revalidatePath("/admin/eox");
  return { ok: true, message: "Integração salva." };
}

/** Testa o login e devolve os campos do módulo (para achar o do CNPJ). */
export async function testEoxAction(): Promise<ActionResult & { fields?: { name: string; label: string }[] }> {
  await requireAdmin();
  const c = await loadEox();
  if (!c.baseUrl || !c.username || !c.accessKey) return fail("Salve endereço, usuário e chave de acesso primeiro.");
  try {
    eoxForget(c);
    const s = await eoxLoginCached(c);
    const fields = await eoxFields(s);
    return { ok: true, message: `Conectou na EOX. O módulo ${c.module} tem ${fields.length} campos.`, fields };
  } catch (e) { return fail(`Não conectou: ${(e as Error).message}`); }
}

/** Sincroniza agora (a tarefa diária faz o mesmo sozinha). */
export async function syncEoxNowAction(): Promise<ActionResult> {
  const me = await requireAdmin();
  const r = await syncEoxLinks({ userId: me.id, budgetMs: 40_000 });
  revalidatePath("/admin/eox");
  return { ok: r.ok, message: r.message };
}

/** Usada pelo botão Ligar: lead sem link da EOX → procura pelo CNPJ e grava. */
export async function ensureEoxLinkAction(leadId: number): Promise<string | null> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword || !Number.isInteger(leadId)) return null;
  return eoxProfileUrl(await eoxBaseUrl(), await ensureEoxId(leadId, me.id));
}

/** Ao iniciar uma ligação: o link do cadastro na EOX, pelo lead ou pelo telefone discado. Procura na EOX se ainda não estiver ligado. */
export async function resolveEoxLinkAction(digits: string, leadId: number | null): Promise<string | null> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return null;
  const { record } = await eoxRecordForCall(me.id, String(digits ?? ""), leadId);
  return eoxProfileUrl(await eoxBaseUrl(), record);
}

export type EoxCoverage = { total: number; withCode: number; withId: number; withInfo: number; blocked: number; customers: number; lastSyncAt: string | null };
/** Quantos leads já têm cada número da EOX e o retrato do cadastro (para o painel da integração). */
export async function eoxCoverage(): Promise<EoxCoverage> {
  await requireAdmin();
  const [r] = await db.execute<{ total: number; with_code: number; with_id: number; with_info: number; blocked: number; customers: number; last_sync: string | null }>(sql`
    select count(*)::int as total, count(*) filter (where eox_id ~ '^\\d{7,}$' and eox_id is distinct from eox_code)::int as with_code, count(*) filter (where eox_code is not null)::int as with_id,
      count(*) filter (where eox_info is not null)::int as with_info, count(*) filter (where eox_info->>'Discagens bloqueadas' ilike 'sim')::int as blocked,
      count(*) filter (where eox_info->>'Tipo' = 'Customer')::int as customers, max(eox_synced_at) as last_sync
    from leads where is_test = false`);
  return { total: Number(r.total), withCode: Number(r.with_code), withId: Number(r.with_id), withInfo: Number(r.with_info), blocked: Number(r.blocked), customers: Number(r.customers), lastSyncAt: r.last_sync ? new Date(r.last_sync).toISOString() : null };
}

/** Um passo da varredura da base inteira (a tela chama em loop até acabar ou o usuário pausar). */
export async function eoxStepAction(phase: "direct" | "scan", restart = false): Promise<EoxStep> {
  const me = await requireAdmin();
  const r = await eoxStep(phase === "scan" ? "scan" : "direct", { userId: me.id, restart, budgetMs: 25_000 });
  if (r.linked) await logAudit(db, { userId: me.id, entity: "setting", action: "varredura da EOX", field: phase, newValue: `${r.linked} cadastros ligados em ${r.checked} verificados` });
  return r;
}


/** Conta EOX: salva, liga a integração, entra e já sugere o campo do CNPJ. Um clique só. */
export async function eoxConnectAction(input: unknown): Promise<ActionResult & { fields?: { name: string; label: string }[]; cnpjField?: string }> {
  const me = await requireAdmin();
  const old = await loadEox();
  const c = parseEox(input);
  if (!c.accessKey) c.accessKey = old.accessKey;
  if (!c.baseUrl || !c.username || !c.accessKey) return fail("Preencha o endereço, o usuário e a chave de acesso.");
  let fields: { name: string; label: string }[];
  try { eoxForget(c); fields = await eoxFields(await eoxLoginCached(c)); } catch (e) { return fail(`A EOX recusou o login: ${(e as Error).message}`); }
  if (!c.cnpjField) {
    const hit = fields.filter((f) => /cnpj/i.test(`${f.label} ${f.name}`));
    if (hit.length === 1) c.cnpjField = hit[0].name;
  }
  if (!c.codeField) { const hit = fields.find((f) => f.name === "account_no"); if (hit) c.codeField = hit.name; }
  c.on = !!c.cnpjField;
  await db.insert(settings).values({ key: EOX_KEY, value: c, updatedBy: me.id }).onConflictDoUpdate({ target: settings.key, set: { value: c, updatedAt: new Date(), updatedBy: me.id } });
  invalidateSettings();
  await logAudit(db, { userId: me.id, entity: "setting", action: "conectou conta EOX", field: EOX_KEY, newValue: `${c.baseUrl}, usuário ${c.username}` });
  revalidatePath("/admin/eox");
  return { ok: true, message: c.on ? `Conta ${c.username} conectada e ligada. O sistema vai consultar o Código EOX nas ligações.` : "Conectou, mas escolha o campo do CNPJ abaixo para ligar a consulta.", fields, cnpjField: c.cnpjField };
}

/** Desconecta a conta (apaga a chave guardada e desliga a consulta). */
export async function eoxDisconnectAction(): Promise<ActionResult> {
  const me = await requireAdmin();
  const old = await loadEox();
  eoxForget(old);
  const c = { ...old, on: false, accessKey: "" };
  await db.insert(settings).values({ key: EOX_KEY, value: c, updatedBy: me.id }).onConflictDoUpdate({ target: settings.key, set: { value: c, updatedAt: new Date(), updatedBy: me.id } });
  invalidateSettings();
  revalidatePath("/admin/eox");
  return { ok: true, message: "Conta EOX desconectada." };
}

/** Adm: quais campos do Atendimento seguem para a EOX (global, por cargo, por pessoa). Descrição, Resultado e Origem são sempre enviados. */
export async function saveQualFieldsAction(input: unknown): Promise<ActionResult> {
  const me = await requireAdmin();
  const rules = parseQualRules(input);
  await db.insert(settings).values({ key: QUAL_RULES_KEY, value: rules, updatedBy: me.id }).onConflictDoUpdate({ target: settings.key, set: { value: rules, updatedAt: new Date(), updatedBy: me.id } });
  invalidateSettings();
  await logAudit(db, { userId: me.id, entity: "setting", action: "alterou campos enviados na qualificação", field: QUAL_RULES_KEY, newValue: JSON.stringify(rules).slice(0, 200) });
  revalidatePath("/admin/eox");
  return { ok: true, message: "Campos da qualificação salvos." };
}

/** Adm: valores de lista (Resultado, Motivo, Origem) bloqueados, global/cargo/pessoa. */
export async function saveQualBlocksAction(input: unknown): Promise<ActionResult> {
  const me = await requireAdmin();
  const rules = parseBlockRules(input);
  await db.insert(settings).values({ key: QUAL_BLOCKS_KEY, value: rules, updatedBy: me.id }).onConflictDoUpdate({ target: settings.key, set: { value: rules, updatedAt: new Date(), updatedBy: me.id } });
  invalidateSettings();
  await logAudit(db, { userId: me.id, entity: "setting", action: "alterou valores bloqueados na qualificação", field: QUAL_BLOCKS_KEY, newValue: JSON.stringify(rules).slice(0, 200) });
  revalidatePath("/admin/eox");
  return { ok: true, message: "Bloqueios salvos." };
}

/** Adm: lê da EOX as listas de Resultado, Motivo e Origem do Atendimento (para marcar o que bloquear). */
export async function qualOptionsAction(): Promise<ActionResult & { lists?: Record<"resultado" | "motivo" | "origem", { value: string; label: string }[]> }> {
  await requireAdmin();
  const c = await loadEox();
  if (!c.baseUrl || !c.username || !c.accessKey) return fail("Salve a conexão com a EOX primeiro.");
  try {
    const s = await eoxLoginCached(c);
    const d = await eoxDescribeFull(s, "Atendimentos");
    const pick = (n: string) => (d.fields.find((f) => f.name === n)?.picklist ?? []).map((p) => ({ value: p.value, label: p.label }));
    return { ok: true, lists: { resultado: pick("resultado"), motivo: pick("motivo"), origem: pick("origem_atendimento") } };
  } catch (e) { return fail(`A EOX não respondeu: ${e instanceof Error ? e.message : "erro"}.`); }
}
