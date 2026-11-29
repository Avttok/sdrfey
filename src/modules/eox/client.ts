import { createHash } from "node:crypto";
import type { EoxConfig } from "./config";

type Fetch = typeof fetch;
export type EoxSession = { cfg: EoxConfig; session: string; f: Fetch; /** ID da pessoa logada na EOX, no formato da API (ex.: 19x5). */ userId?: string };

const TIMEOUT = 15_000;

/** O "id" da API vem como "6x1293925": o número do cadastro é o que fica depois do x. */
export const recordOf = (apiId: string): string | null => /^\d+x(\d+)$/.exec(String(apiId))?.[1] ?? null;
export const eoxLink = (baseUrl: string, module: string, record: string) => `${baseUrl}/index.php?module=${module}&view=Detail&record=${record}`;
export const EOX_FALLBACK_BASE = "https://fey.vocallcontact.com.br";
export const digitsOf = (s: unknown) => String(s ?? "").replace(/\D/g, "");

async function call(f: Fetch, url: string, init?: RequestInit): Promise<unknown> {
  const r = await f(url, { ...init, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
  const j = JSON.parse(await r.text()) as { success?: boolean; result?: unknown; error?: { message?: string } };
  if (!j.success) throw new Error(j.error?.message ?? "a EOX recusou o pedido");
  return j.result;
}

/** Entra na API (desafio + login com md5), como o Vtiger exige. */
export async function eoxLogin(cfg: EoxConfig, f: Fetch = fetch): Promise<EoxSession> {
  const ws = `${cfg.baseUrl}/webservice.php`;
  const ch = (await call(f, `${ws}?operation=getchallenge&username=${encodeURIComponent(cfg.username)}`)) as { token?: string };
  if (!ch.token) throw new Error("a EOX não devolveu o desafio de login");
  const accessKey = createHash("md5").update(ch.token + cfg.accessKey).digest("hex");
  const lg = (await call(f, ws, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ operation: "login", username: cfg.username, accessKey }) })) as { sessionName?: string; userId?: string };
  if (!lg.sessionName) throw new Error("login recusado");
  return { cfg, session: lg.sessionName, f, userId: lg.userId };
}

/** Sessão guardada em memória (14 min): a conta fica "logada" e as consultas não pedem login a cada ligação. */
const sessions = new Map<string, { s: EoxSession; at: number }>();
const sessionKey = (c: EoxConfig) => createHash("md5").update(`${c.baseUrl}|${c.username}|${c.accessKey}`).digest("hex");
/** Se o campo configurado não existe no módulo (ex.: um "cf_850" chutado), usa os campos reais do perfil: cnpj e id_erp_original. */
export async function healConfig(s: EoxSession): Promise<EoxSession> {
  try {
    const names = new Set((await eoxFields(s)).map((f) => f.name));
    if (!names.size) return s;
    const cfg = { ...s.cfg };
    if (!names.has(cfg.cnpjField) && names.has("cnpj")) cfg.cnpjField = "cnpj";
    if (cfg.codeField && !names.has(cfg.codeField)) cfg.codeField = names.has("id_erp_original") ? "id_erp_original" : "";
    if (!cfg.codeField && names.has("id_erp_original")) cfg.codeField = "id_erp_original";
    return { ...s, cfg };
  } catch { return s; }
}
export async function eoxLoginCached(cfg: EoxConfig, f: Fetch = fetch): Promise<EoxSession> {
  const k = sessionKey(cfg), hit = sessions.get(k);
  if (hit && Date.now() - hit.at < 14 * 60_000) return hit.s;
  const s = await healConfig(await eoxLogin(cfg, f));
  sessions.set(k, { s, at: Date.now() });
  return s;
}
export const eoxForget = (cfg: EoxConfig) => { sessions.delete(sessionKey(cfg)); };
/** Executa com a sessão guardada; se a EOX derrubou a sessão, entra de novo e repete uma vez. */
export async function withEox<T>(cfg: EoxConfig, fn: (s: EoxSession) => Promise<T>): Promise<T> {
  try { return await fn(await eoxLoginCached(cfg)); }
  catch (e) { eoxForget(cfg); try { return await fn(await eoxLoginCached(cfg)); } catch { throw e; } }
}

export async function eoxQuery(s: EoxSession, sql: string): Promise<Record<string, unknown>[]> {
  const u = `${s.cfg.baseUrl}/webservice.php?operation=query&sessionName=${encodeURIComponent(s.session)}&query=${encodeURIComponent(sql)}`;
  return (await call(s.f, u)) as Record<string, unknown>[];
}

/** Campos do módulo (para o Adm achar o nome do campo do CNPJ). */
export async function eoxFields(s: EoxSession): Promise<{ name: string; label: string }[]> {
  const r = (await call(s.f, `${s.cfg.baseUrl}/webservice.php?operation=describe&sessionName=${encodeURIComponent(s.session)}&elementType=${encodeURIComponent(s.cfg.module)}`)) as { fields?: { name: string; label: string }[] };
  return (r.fields ?? []).map((x) => ({ name: x.name, label: x.label }));
}

export type EoxAccount = { record: string; cnpj: string; code: string };
/** Uma página de cadastros (a API entrega no máximo 100 por vez). */
export async function eoxAccountsPage(s: EoxSession, offset: number): Promise<{ rows: EoxAccount[]; end: boolean }> {
  const rows = await eoxQuery(s, `SELECT id, ${s.cfg.cnpjField}${s.cfg.codeField ? `, ${s.cfg.codeField}` : ""} FROM ${s.cfg.module} LIMIT ${offset}, 100;`);
  const out: EoxAccount[] = [];
  for (const r of rows) {
    const record = recordOf(String(r.id)), cnpj = digitsOf(r[s.cfg.cnpjField]);
    const code = s.cfg.codeField ? String(r[s.cfg.codeField] ?? "").trim() : "";
    if (record && (cnpj.length === 14 || code)) out.push({ record, cnpj: cnpj.length === 14 ? cnpj : "", code });
  }
  return { rows: out, end: rows.length < 100 };
}

const mask = (d: string) => d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
/** Procura um cliente pelo CNPJ (com ou sem pontuação). Se houver mais de um, fica o mais recente. */
export async function eoxFindByCnpj(s: EoxSession, cnpj: string): Promise<string | null> {
  const d = digitsOf(cnpj);
  if (d.length !== 14 || !s.cfg.cnpjField) return null;
  const rows = await eoxQuery(s, `SELECT id FROM ${s.cfg.module} WHERE ${s.cfg.cnpjField} = '${d}' OR ${s.cfg.cnpjField} = '${mask(d)}';`);
  const ids = rows.map((r) => Number(recordOf(String(r.id)))).filter((n) => n > 0);
  return ids.length ? String(Math.max(...ids)) : null;
}

/** Procura pelo Código do cliente (campo configurado). Se houver mais de um, fica o mais recente. */
export async function eoxFindByCode(s: EoxSession, code: string): Promise<string | null> {
  const c = code.trim();
  if (!s.cfg.codeField || !/^[A-Za-z0-9._-]{1,30}$/.test(c)) return null;
  const rows = await eoxQuery(s, `SELECT id FROM ${s.cfg.module} WHERE ${s.cfg.codeField} = '${c}';`);
  const ids = rows.map((r) => Number(recordOf(String(r.id)))).filter((n) => n > 0);
  return ids.length ? String(Math.max(...ids)) : null;
}

export type EoxFieldInfo = { name: string; label: string; type: string; refersTo: string[]; mandatory?: boolean };
/** Campos de um módulo com o tipo e, nos campos de ligação, para qual módulo apontam. */
export async function eoxDescribe(s: EoxSession, module: string): Promise<EoxFieldInfo[]> {
  const r = (await call(s.f, `${s.cfg.baseUrl}/webservice.php?operation=describe&sessionName=${encodeURIComponent(s.session)}&elementType=${encodeURIComponent(module)}`)) as { fields?: { name: string; label: string; type?: { name?: string; refersTo?: string[] }; mandatory?: boolean }[] };
  return (r.fields ?? []).map((x) => ({ name: x.name, label: x.label, type: x.type?.name ?? "", refersTo: x.type?.refersTo ?? [], mandatory: x.mandatory === true }));
}

/** Módulos que a conta enxerga pela API (operação listtypes). */
export async function eoxListTypes(s: EoxSession): Promise<string[]> {
  const r = (await call(s.f, `${s.cfg.baseUrl}/webservice.php?operation=listtypes&sessionName=${encodeURIComponent(s.session)}`)) as { types?: string[] };
  return r.types ?? [];
}

export type EoxPick = { label: string; value: string };
export type EoxFieldFull = EoxFieldInfo & { picklist: EoxPick[] };
/** Campos completos de um módulo (com as opções das listas) e o prefixo dos IDs da API (ex.: "6" em 6x123). */
export async function eoxDescribeFull(s: EoxSession, module: string): Promise<{ idPrefix: string; fields: EoxFieldFull[] }> {
  const r = (await call(s.f, `${s.cfg.baseUrl}/webservice.php?operation=describe&sessionName=${encodeURIComponent(s.session)}&elementType=${encodeURIComponent(module)}`)) as { idPrefix?: string; fields?: { name: string; label: string; mandatory?: boolean; type?: { name?: string; refersTo?: string[]; picklistValues?: { label?: string; value?: string }[] } }[] };
  return {
    idPrefix: String(r.idPrefix ?? ""),
    fields: (r.fields ?? []).map((x) => ({ name: x.name, label: x.label, type: x.type?.name ?? "", refersTo: x.type?.refersTo ?? [], mandatory: x.mandatory === true, picklist: (x.type?.picklistValues ?? []).slice(0, 200).map((p) => ({ label: String(p.label ?? p.value ?? ""), value: String(p.value ?? p.label ?? "") })) })),
  };
}

/** Cria um registro pela API. Devolve o registro como a EOX o guardou (com o "id"). */
export async function eoxCreate(s: EoxSession, elementType: string, element: Record<string, unknown>): Promise<Record<string, unknown>> {
  return (await call(s.f, `${s.cfg.baseUrl}/webservice.php`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ operation: "create", sessionName: s.session, elementType, element: JSON.stringify(element) }) })) as Record<string, unknown>;
}

export async function eoxDelete(s: EoxSession, id: string): Promise<void> {
  await call(s.f, `${s.cfg.baseUrl}/webservice.php`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ operation: "delete", sessionName: s.session, id }) });
}
