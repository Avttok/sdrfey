import { eoxResultadoRule } from "@/config/eox-resultados";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { logAudit } from "@/modules/audit/log";
import type { ActionResult } from "@/modules/leads/actions";
import { isBlocked, parseBlockRules, parseQualRules, QUAL_BLOCKS_KEY, QUAL_RULES_KEY, resolveBlocked, resolveQualFields } from "@/config/eox-qualify-fields";
import { settingValue } from "@/modules/settings/get";
import { eoxCreate, eoxDescribeFull, eoxLogin, type EoxPick } from "./client";
import { loadEox } from "./sync";
import { markCallQualified } from "@/modules/vocall/call-log";
import { decryptKey } from "./user-key";

/** Núcleo da qualificação pela EOX: serve ao discador do site (por cookie) e ao app VocallPhone (por chave). NÃO é "use server": nada aqui pode ser chamado do navegador. */
const fail = (message: string): ActionResult => ({ ok: false, message });

/** Quem está qualificando (o site monta a partir do cookie; o app, a partir da chave). */
export type EoxUserCtx = { id: number; shownRoles: readonly string[]; isAdmin: boolean; permissions: Record<string, boolean>; mustChangePassword: boolean };

/** Entra na EOX com o acesso pessoal de quem está logado. null = a pessoa não guardou o acesso. */
export type MySession = { noKey: true } | { off: true } | { err: string } | { me: EoxUserCtx; cfg: Awaited<ReturnType<typeof loadEox>>; s: Awaited<ReturnType<typeof eoxLogin>> };
/** A EOX libera conexões aos poucos (as primeiras tentativas costumam falhar): tenta de novo até dar resposta positiva. Só para LER/entrar, nunca para criar (evita duplicar). */
export async function eoxRetry<T>(fn: () => Promise<T>, tries = 6, gapMs = 2000): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) { last = e; if (i < tries - 1) await new Promise((r) => setTimeout(r, gapMs)); }
  }
  throw last;
}

export async function eoxSessionFor(me: EoxUserCtx | null): Promise<MySession> {
  if (!me || me.mustChangePassword) return { err: "Entre de novo." };
  if (!me.isAdmin && !me.permissions["fn.dialer"]) return { err: "Você não tem permissão para usar o discador." };
  const [u] = await db.select({ n: users.eoxUsername, k: users.eoxKeyEnc }).from(users).where(eq(users.id, me.id));
  const key = decryptKey(u?.k);
  if (!u?.n || !key) return { noKey: true };
  const cfg = await loadEox();
  if (!cfg.baseUrl) return { err: "A EOX ainda não foi configurada pelo Adm." };
  if (!cfg.qualifyApi) return { off: true };
  const username = u.n;
  try { return { me, cfg, s: await eoxRetry(() => eoxLogin({ ...cfg, username, accessKey: key })) }; }
  catch (e) { return { err: `A EOX não aceitou o seu acesso${e instanceof Error && e.message ? ` (${e.message})` : ""}. Guarde de novo em Minha conta.` }; }
}

/** Campos que o Adm deixou enviar para esta pessoa. */
export async function myQualFields(me: { id: number; shownRoles: readonly string[] }): Promise<string[]> {
  return resolveQualFields(parseQualRules(await settingValue(QUAL_RULES_KEY)), me.shownRoles, me.id);
}

export async function myBlocked(me: { id: number; shownRoles: readonly string[] }) {
  return resolveBlocked(parseBlockRules(await settingValue(QUAL_BLOCKS_KEY)), me.shownRoles, me.id);
}


export type AtendimentoOptions = { ok: boolean; noKey?: boolean; off?: boolean; /** Adm liberou o formulário Qualificar no sistema */ form?: boolean; /** Adm deixou o botão "Não atendeu" visível */ noAnswer?: boolean; /** campos que podem ser enviados (Adm) */ fields?: string[]; message?: string; resultado?: EoxPick[]; motivo?: EoxPick[]; /** opções de "Origem do atendimento" */ origem?: EoxPick[] };


/** Opções de Resultado e Motivo do Atendimento (as listas da EOX). Só funciona para quem guardou o acesso pessoal. */
export async function atendimentoOptionsFor(r: MySession): Promise<AtendimentoOptions> {
  if ("off" in r) return { ok: false, off: true };
  if ("noKey" in r) return { ok: false, noKey: true };
  if ("err" in r) return { ok: false, message: r.err };
  try {
    const d = await eoxRetry(() => eoxDescribeFull(r.s, "Atendimentos"), 4);
    const bl = await myBlocked(r.me);
    // o que o Adm bloqueou nem aparece para a pessoa
    const pick = (n: string, kind: "resultado" | "motivo" | "origem") => (d.fields.find((f) => f.name === n)?.picklist ?? []).filter((p) => !isBlocked(bl, kind, p.value) && !isBlocked(bl, kind, p.label));
    return { ok: true, form: r.cfg.qualifyForm, noAnswer: r.cfg.noAnswerBtn, fields: await myQualFields(r.me), resultado: pick("resultado", "resultado"), motivo: pick("motivo", "motivo"), origem: pick("origem_atendimento", "origem") };
  } catch (e) { return { ok: false, message: `A EOX não respondeu: ${e instanceof Error ? e.message : "erro"}.` }; }
}


export type SaveAtendimentoInput = { /** quem chamou (só para o Registro): "um clique" ou "formulário" */ via?: string; record: string; sourceuuid: string; telefone?: string; resultado: string; motivo?: string; summary: string; description?: string; /** origem do atendimento (padrão: Telefone Ativo) */ origem?: string };


/** Salva o Atendimento da ligação na EOX em nome de quem ligou (acesso pessoal), ligado à chamada pelo sourceuuid. */
export async function saveAtendimentoFor(input: SaveAtendimentoInput, session: (me: EoxUserCtx | null) => Promise<MySession>, me: EoxUserCtx | null): Promise<ActionResult & { id?: string }> {
  const record = String(input.record ?? "").replace(/\D/g, "");
  if (record.length < 5) return fail("Este número não tem cadastro na EOX.");
  if (input.via !== "app" && input.via !== "site" && !/^[\w-]{1,80}$/.test(String(input.sourceuuid ?? "").trim())) return fail("Falta o código da ligação (sourceuuid): qualifique pela EOX.");
  const resultado = String(input.resultado ?? "").trim(), summary = String(input.summary ?? "").trim().slice(0, 200);
  if (!resultado || !summary) return fail("Escolha o resultado e escreva a descrição.");
  const r = await session(me);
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
    await markCallQualified(r.me.id, sid, input.telefone);
    // a EOX devolve o registro como guardou: confere se o Resultado/Motivo escolhidos ficaram mesmo
    const same = (a: unknown, b: string) => String(a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
    const lost = [!same(created.resultado, resultado) && "Resultado", input.motivo && !same(created.motivo, input.motivo) && "Motivo"].filter(Boolean);
    if (lost.length) return { ok: true, message: `Atendimento criado na EOX, mas ela não guardou: ${lost.join(" e ")} (veio “${String(created.resultado ?? "")}”${input.motivo ? ` / “${String(created.motivo ?? "")}”` : ""}). Confira na EOX.`, id: String(created.id ?? "") };
    return { ok: true, message: "Atendimento salvo na EOX.", id: String(created.id ?? "") };
  } catch (e) { return fail(`A EOX recusou salvar: ${e instanceof Error ? e.message : "erro"}.`); }
}
