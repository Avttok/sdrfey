"use server";

import { eoxResultadoRule } from "@/config/eox-resultados";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, users } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { getCurrentUser, requireAdmin } from "@/modules/auth/guard";
import type { ActionResult } from "@/modules/leads/actions";
import { isBlocked, parseBlockRules, parseQualRules, QUAL_BLOCKS_KEY, QUAL_RULES_KEY, resolveBlocked, resolveQualFields } from "@/config/eox-qualify-fields";
import { settingValue } from "@/modules/settings/get";
import { eoxCreate, eoxDelete, eoxDescribeFull, eoxListTypes, eoxLogin, type EoxPick } from "./client";
import { loadEox } from "./sync";
import { decryptKey, encryptKey } from "./user-key";

const fail = (message: string): ActionResult => ({ ok: false, message });

/** Guarda o login e a chave de acesso da EOX de quem está logado, depois de conferir que a EOX aceita. */
export async function saveMyEoxKeyAction(username: string, accessKey: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return fail("Entre de novo.");
  const u = username.trim().slice(0, 80), key = accessKey.trim().slice(0, 80);
  if (!u || !key) return fail("Preencha o usuário e a chave de acesso da EOX.");
  const cfg = await loadEox();
  if (!cfg.baseUrl) return fail("O endereço da EOX ainda não foi configurado pelo Adm.");
  try { await eoxLogin({ ...cfg, username: u, accessKey: key }); }
  catch (e) {
    const m = e instanceof Error ? e.message : "";
    // o Vtiger responde "token invalid or expired" quando o usuário não existe (o desafio nasce sem dono); "invalid username or password" quando a chave não confere
    if (/token/i.test(m)) return fail("A EOX não reconhece esse usuário. Use o login exato da EOX (o mesmo que você digita ao entrar nela, não o nome nem o e-mail, se forem diferentes), sem espaços.");
    if (/invalid username or password|credenciais|password/i.test(m)) return fail("A EOX reconheceu o usuário, mas a chave de acesso não confere. Copie de novo em EOX → Minhas preferências → Chave de acesso (não é a senha de entrada).");
    return fail(`A EOX não aceitou esse usuário e chave${m ? ` (${m})` : ""}.`);
  }
  await db.update(users).set({ eoxUsername: u, eoxKeyEnc: encryptKey(key) }).where(eq(users.id, me.id));
  await logAudit(db, { userId: me.id, entity: "user", action: "guardou o próprio acesso à EOX", field: me.name, newValue: u });
  revalidatePath("/conta");
  return { ok: true, message: "A EOX aceitou. Acesso guardado." };
}

export async function clearMyEoxKeyAction(): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return fail("Entre de novo.");
  await db.update(users).set({ eoxUsername: null, eoxKeyEnc: null }).where(eq(users.id, me.id));
  await logAudit(db, { userId: me.id, entity: "user", action: "removeu o próprio acesso à EOX", field: me.name, newValue: "removido" });
  revalidatePath("/conta");
  return { ok: true, message: "Acesso removido." };
}

export type AtendimentosCheck = {
  ok: boolean; message: string; modules?: string[]; module?: string; userId?: string;
  fields?: { name: string; label: string; type: string; mandatory?: boolean; refersTo: string[]; picklist: EoxPick[] }[];
};

/** Só o Adm: a conta da API enxerga o módulo Atendimentos? Quais campos pede e quais opções as listas aceitam? Não grava nada. */
export async function checkAtendimentosAction(): Promise<AtendimentosCheck> {
  await requireAdmin();
  const cfg = await loadEox();
  if (!cfg.baseUrl || !cfg.username || !cfg.accessKey) return { ok: false, message: "Configure o endereço, o usuário e a chave da EOX antes." };
  try {
    const s = await eoxLogin(cfg);
    const types = await eoxListTypes(s);
    const mod = types.find((t) => /^atendimentos?$/i.test(t)) ?? types.find((t) => /atend/i.test(t));
    const related = types.filter((t) => /atend|chamad|ligac|ligaç|telefon|qualif/i.test(t));
    if (!mod) return { ok: false, message: "A API não lista nenhum módulo de Atendimentos para esta conta. Então não dá para salvar o Atendimento por ela (só pelo navegador).", modules: related.length ? related : types.slice(0, 60) };
    const d = await eoxDescribeFull(s, mod);
    return { ok: true, message: `A API enxerga o módulo "${mod}" (${d.fields.length} campos). Falta confirmar se ela deixa CRIAR registros nele: use o teste abaixo.`, module: mod, modules: related, userId: s.userId, fields: d.fields };
  } catch (e) { return { ok: false, message: `A EOX não respondeu: ${e instanceof Error ? e.message : "erro"}.` }; }
}

export type AtendimentoTestInput = { as: "api" | "mine"; record: string; resultado: string; origem: string; summary: string; motivo?: string; description?: string };
export type AtendimentoTestResult = { ok: boolean; message: string; as?: string; sentAs?: string; sent?: Record<string, unknown>; created?: Record<string, unknown>; id?: string };

/** Só o Adm: CRIA de verdade um Atendimento na EOX (para o teste), com a conta da API ou com a chave pessoal de quem clica. */
export async function createAtendimentoTestAction(input: AtendimentoTestInput): Promise<AtendimentoTestResult> {
  const me = await requireAdmin();
  const record = String(input.record ?? "").replace(/\D/g, "");
  if (record.length < 5) return { ok: false, message: "Informe o Código do perfil na EOX (o número que aparece em \"Código do perfil\" no teste de cliente)." };
  const resultado = String(input.resultado ?? "").trim(), origem = String(input.origem ?? "").trim(), summary = String(input.summary ?? "").trim().slice(0, 200);
  if (!resultado || !origem || !summary) return { ok: false, message: "Preencha o resultado, a origem e a descrição." };
  const cfg = await loadEox();
  if (!cfg.baseUrl) return { ok: false, message: "Configure o endereço da EOX antes." };
  let use = cfg, label = `conta da API (${cfg.username})`;
  if (input.as === "mine") {
    const [u] = await db.select({ n: users.eoxUsername, k: users.eoxKeyEnc }).from(users).where(eq(users.id, me.id));
    const key = decryptKey(u?.k);
    if (!u?.n || !key) return { ok: false, message: "Você ainda não guardou o seu acesso à EOX em Minha conta." };
    use = { ...cfg, username: u.n, accessKey: key }; label = `seu acesso pessoal (${u.n})`;
  }
  try {
    const s = await eoxLogin(use);
    const acc = await eoxDescribeFull(s, cfg.module);
    if (!acc.idPrefix) return { ok: false, message: "A EOX não informou o prefixo dos IDs do módulo de clientes." };
    const element: Record<string, unknown> = {
      parent_id: `${acc.idPrefix}x${record}`,
      assigned_user_id: s.userId,
      summary,
      origem_atendimento: origem,
      resultado,
      ...(input.motivo ? { motivo: input.motivo } : {}),
      description: (input.description?.trim() || "Teste do SDR Fey: pode apagar.").slice(0, 2000),
    };
    try {
      const created = await eoxCreate(s, "Atendimentos", element);
      await logAudit(db, { userId: me.id, entity: "setting", action: "criou Atendimento de teste na EOX", field: record, newValue: String(created.id ?? "").slice(0, 60) });
      return { ok: true, message: `A EOX CRIOU o Atendimento (${String(created.id ?? "sem id")}) usando ${label}.`, as: label, sentAs: s.userId, sent: element, created, id: String(created.id ?? "") };
    } catch (e) { return { ok: false, message: `A EOX recusou criar: ${e instanceof Error ? e.message : "erro"}.`, as: label, sentAs: s.userId, sent: element }; }
  } catch (e) { return { ok: false, message: `Não foi possível entrar na EOX: ${e instanceof Error ? e.message : "erro"}.` }; }
}

/** Só o Adm: apaga um Atendimento de teste criado pelo botão acima. */
export async function deleteAtendimentoTestAction(id: string, as: "api" | "mine"): Promise<ActionResult> {
  const me = await requireAdmin();
  if (!/^\d+x\d+$/.test(id)) return { ok: false, message: "ID inválido." };
  const cfg = await loadEox();
  let use = cfg;
  if (as === "mine") {
    const [u] = await db.select({ n: users.eoxUsername, k: users.eoxKeyEnc }).from(users).where(eq(users.id, me.id));
    const key = decryptKey(u?.k);
    if (!u?.n || !key) return { ok: false, message: "Acesso pessoal não encontrado." };
    use = { ...cfg, username: u.n, accessKey: key };
  }
  try { await eoxDelete(await eoxLogin(use), id); } catch (e) { return { ok: false, message: `A EOX não apagou: ${e instanceof Error ? e.message : "erro"}. Apague pela própria EOX.` }; }
  await logAudit(db, { userId: me.id, entity: "setting", action: "apagou Atendimento de teste na EOX", field: id, newValue: "apagado" });
  return { ok: true, message: "Atendimento de teste apagado na EOX." };
}

/** Entra na EOX com o acesso pessoal de quem está logado. null = a pessoa não guardou o acesso. */
type MySession = { noKey: true } | { off: true } | { err: string } | { me: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>; cfg: Awaited<ReturnType<typeof loadEox>>; s: Awaited<ReturnType<typeof eoxLogin>> };
async function requireMyEoxSession(): Promise<MySession> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return { err: "Entre de novo." };
  if (!me.isAdmin && !me.permissions["fn.dialer"]) return { err: "Você não tem permissão para usar o discador." };
  const [u] = await db.select({ n: users.eoxUsername, k: users.eoxKeyEnc }).from(users).where(eq(users.id, me.id));
  const key = decryptKey(u?.k);
  if (!u?.n || !key) return { noKey: true };
  const cfg = await loadEox();
  if (!cfg.baseUrl) return { err: "A EOX ainda não foi configurada pelo Adm." };
  if (!cfg.qualifyApi) return { off: true };
  try { return { me, cfg, s: await eoxLogin({ ...cfg, username: u.n, accessKey: key }) }; }
  catch (e) { return { err: `A EOX não aceitou o seu acesso${e instanceof Error && e.message ? ` (${e.message})` : ""}. Guarde de novo em Minha conta.` }; }
}

/** Campos que o Adm deixou enviar para esta pessoa. */
async function myQualFields(me: { id: number; shownRoles: readonly string[] }): Promise<string[]> {
  return resolveQualFields(parseQualRules(await settingValue(QUAL_RULES_KEY)), me.shownRoles, me.id);
}

async function myBlocked(me: { id: number; shownRoles: readonly string[] }) {
  return resolveBlocked(parseBlockRules(await settingValue(QUAL_BLOCKS_KEY)), me.shownRoles, me.id);
}

export type AtendimentoOptions = { ok: boolean; noKey?: boolean; off?: boolean; /** Adm liberou o formulário Qualificar no sistema */ form?: boolean; /** Adm deixou o botão "Não atendeu" visível */ noAnswer?: boolean; /** campos que podem ser enviados (Adm) */ fields?: string[]; message?: string; resultado?: EoxPick[]; motivo?: EoxPick[]; /** opções de "Origem do atendimento" */ origem?: EoxPick[] };

/** Opções de Resultado e Motivo do Atendimento (as listas da EOX). Só funciona para quem guardou o acesso pessoal. */
export async function myAtendimentoOptionsAction(): Promise<AtendimentoOptions> {
  const r = await requireMyEoxSession();
  if ("off" in r) return { ok: false, off: true };
  if ("noKey" in r) return { ok: false, noKey: true };
  if ("err" in r) return { ok: false, message: r.err };
  try {
    const d = await eoxDescribeFull(r.s, "Atendimentos");
    const bl = await myBlocked(r.me);
    // o que o Adm bloqueou nem aparece para a pessoa
    const pick = (n: string, kind: "resultado" | "motivo" | "origem") => (d.fields.find((f) => f.name === n)?.picklist ?? []).filter((p) => !isBlocked(bl, kind, p.value) && !isBlocked(bl, kind, p.label));
    return { ok: true, form: r.cfg.qualifyForm, noAnswer: r.cfg.noAnswerBtn, fields: await myQualFields(r.me), resultado: pick("resultado", "resultado"), motivo: pick("motivo", "motivo"), origem: pick("origem_atendimento", "origem") };
  } catch (e) { return { ok: false, message: `A EOX não respondeu: ${e instanceof Error ? e.message : "erro"}.` }; }
}

export type SaveAtendimentoInput = { /** quem chamou (só para o Registro): "um clique" ou "formulário" */ via?: string; record: string; sourceuuid: string; telefone?: string; resultado: string; motivo?: string; summary: string; description?: string; /** origem do atendimento (padrão: Telefone Ativo) */ origem?: string };

/** Salva o Atendimento da ligação na EOX em nome de quem ligou (acesso pessoal), ligado à chamada pelo sourceuuid. */
export async function saveMyAtendimentoAction(input: SaveAtendimentoInput): Promise<ActionResult & { id?: string }> {
  const record = String(input.record ?? "").replace(/\D/g, "");
  if (record.length < 5) return fail("Este número não tem cadastro na EOX.");
  if (!/^[\w-]{1,80}$/.test(String(input.sourceuuid ?? "").trim())) return fail("Falta o código da ligação (sourceuuid): qualifique pela EOX.");
  const resultado = String(input.resultado ?? "").trim(), summary = String(input.summary ?? "").trim().slice(0, 200);
  if (!resultado || !summary) return fail("Escolha o resultado e escreva a descrição.");
  const r = await requireMyEoxSession();
  if ("off" in r) return fail("O módulo de qualificar pelo discador está desligado.");
  if ("noKey" in r) return fail("Guarde o seu acesso à EOX em Minha conta.");
  if ("err" in r) return fail(r.err);
  try {
    const acc = await eoxDescribeFull(r.s, r.cfg.module);
    if (!acc.idPrefix) return fail("A EOX não informou o prefixo dos IDs do módulo de clientes.");
    const sid = String(input.sourceuuid ?? "").trim();
    const bl = await myBlocked(r.me);
    for (const [kind, v, nome] of [["resultado", resultado, "Resultado"], ["motivo", input.motivo, "Motivo"], ["origem", input.origem, "Origem"]] as const) {
      if (isBlocked(bl, kind, v)) return fail(`${nome} “${v}” não está liberado para você pelo Adm.`);
    }
    const allowed = await myQualFields(r.me); // o Adm decide quais campos opcionais seguem (servidor manda, o navegador só esconde)
    const element: Record<string, unknown> = {
      parent_id: `${acc.idPrefix}x${record}`,
      assigned_user_id: r.s.userId,
      summary,
      origem_atendimento: String(input.origem ?? "").trim().slice(0, 80) || "Telefone Ativo",
      resultado,
      ...(allowed.includes("motivo") && input.motivo ? { motivo: input.motivo } : {}),
      ...(input.description?.trim() ? { description: input.description.trim().slice(0, 2000) } : {}),
      ...(/^[\w-]{1,80}$/.test(sid) ? { sourceuuid: sid } : {}),
      ...(allowed.includes("telefone") && input.telefone && /^\d{8,15}$/.test(input.telefone) ? { telefone: input.telefone } : {}),
    };
    if (r.cfg.qualifyRules) {
      // campos que o formulário real da EOX manda e que fazem ela aplicar a regra do Resultado (Delay, Próximo Contato…). Só os que o módulo conhece.
      const rule = eoxResultadoRule(resultado);
      if (rule) {
        const known = new Set((await eoxDescribeFull(r.s, "Atendimentos")).fields.map((f) => f.name));
        const extra: Record<string, unknown> = { acao: "close", resultado_acao: rule.acao, produtivo: rule.produtivo ? "1" : "0", resultadoid: rule.id };
        for (const [k, v] of Object.entries(extra)) if (known.has(k)) element[k] = v;
      }
    }
    await logAudit(db, { userId: r.me.id, entity: "setting", action: `enviou Atendimento à EOX (${String(input.via ?? "?").slice(0, 20)})`, field: record, newValue: JSON.stringify(element).slice(0, 480) });
    const created = await eoxCreate(r.s, "Atendimentos", element);
    await logAudit(db, { userId: r.me.id, entity: "setting", action: "salvou Atendimento na EOX pelo discador", field: record, newValue: `${String(created.id ?? "")} · ${resultado}`.slice(0, 100) });
    // a EOX devolve o registro como guardou: confere se o Resultado/Motivo escolhidos ficaram mesmo
    const same = (a: unknown, b: string) => String(a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
    const lost = [!same(created.resultado, resultado) && "Resultado", input.motivo && !same(created.motivo, input.motivo) && "Motivo"].filter(Boolean);
    if (lost.length) return { ok: true, message: `Atendimento criado na EOX, mas ela não guardou: ${lost.join(" e ")} (veio “${String(created.resultado ?? "")}”${input.motivo ? ` / “${String(created.motivo ?? "")}”` : ""}). Confira na EOX.`, id: String(created.id ?? "") };
    return { ok: true, message: "Atendimento salvo na EOX.", id: String(created.id ?? "") };
  } catch (e) { return fail(`A EOX recusou salvar: ${e instanceof Error ? e.message : "erro"}.`); }
}
