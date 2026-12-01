import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let created: Record<string, string> | null = null;
let me: Record<string, unknown> = {};
vi.mock("@/modules/auth/guard", () => ({ requireAdmin: async () => ({ id: 1 }), getCurrentUser: async () => me }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const PICK = (vals: string[]) => ({ name: "picklist", picklistValues: vals.map((v) => ({ label: v, value: v })) });
const fakeFetch = (async (url: string, init?: RequestInit) => {
  const u = new URL(url);
  const body = new URLSearchParams(String(init?.body ?? ""));
  const op = u.searchParams.get("operation") ?? body.get("operation");
  const ok = (result: unknown) => new Response(JSON.stringify({ success: true, result }));
  if (op === "getchallenge") return ok({ token: "TOK" });
  if (op === "login") return ok({ sessionName: "S", userId: "19x135" });
  if (op === "describe") {
    const el = u.searchParams.get("elementType");
    if (el === "Atendimentos") return ok({ idPrefix: "31", fields: [
      { name: "resultado", label: "Resultado", type: PICK(["Caixa postal", "Ocupado", "Atendeu"]) },
      { name: "motivo", label: "Motivo", type: PICK(["Contato inicial", "Outro"]) },
      { name: "origem_atendimento", label: "Origem", type: PICK(["Telefone Ativo", "Telefone Receptivo"]) },
      ...["acao", "resultado_acao", "produtivo", "resultadoid"].map((name) => ({ name, label: name, type: { name: "string" } })) ] });
    return ok({ idPrefix: "6", fields: [] });
  }
  if (op === "create") { created = Object.fromEntries(JSON.parse(body.get("element") ?? "{}") ? Object.entries(JSON.parse(body.get("element")!)) : []) as Record<string, string>; return ok({ id: "31x9", ...created }); }
  return ok([]);
}) as unknown as typeof fetch;

describe("qualificar pelo discador: fluxo completo (EOX de mentira)", () => {
  let m: { db: typeof import("@/db"); cfg: typeof import("@/modules/eox/config"); s: typeof import("@/modules/settings/get"); ua: typeof import("@/modules/eox/user-actions"); key: typeof import("@/modules/eox/user-key"); f: typeof import("@/config/eox-qualify-fields") };
  let uid = 0;
  beforeAll(async () => {
    m = { db: await import("@/db"), cfg: await import("@/modules/eox/config"), s: await import("@/modules/settings/get"), ua: await import("@/modules/eox/user-actions"), key: await import("@/modules/eox/user-key"), f: await import("@/config/eox-qualify-fields") };
    vi.stubGlobal("fetch", fakeFetch);
    await m.db.db.delete(m.db.users).where(like(m.db.users.username, "zzqf%"));
    const [u] = await m.db.db.insert(m.db.users).values({ username: "zzqf1", name: "ZZ QF", passwordHash: "x", eoxUsername: "zz", eoxKeyEnc: m.key.encryptKey("chave") }).returning();
    uid = u.id;
    me = { id: uid, roles: ["user"], shownRoles: ["user"], isAdmin: false, mustChangePassword: false, permissions: { "fn.dialer": true } };
    await m.db.db.insert(m.db.settings).values({ key: m.cfg.EOX_KEY, value: m.cfg.parseEox({ on: true, baseUrl: "fey.exemplo.com.br", username: "robo", accessKey: "segredo", cnpjField: "cnpj", codeField: "id_erp_original", qualifyApi: true }) }).onConflictDoUpdate({ target: m.db.settings.key, set: { value: m.cfg.parseEox({ on: true, baseUrl: "fey.exemplo.com.br", username: "robo", accessKey: "segredo", cnpjField: "cnpj", codeField: "id_erp_original", qualifyApi: true }) } });
    m.s.invalidateSettings();
  });
  afterAll(async () => { vi.unstubAllGlobals(); await m.db.db.delete(m.db.users).where(eq(m.db.users.id, uid)); await m.db.db.delete(m.db.settings).where(eq(m.db.settings.key, m.cfg.EOX_KEY)); m.s.invalidateSettings(); });

  it("opções e salvar (formulário e Não atendeu) mandam os 4 campos", async () => {
    const o = await m.ua.myAtendimentoOptionsAction();
    expect(o.ok).toBe(true);
    expect(o.resultado?.map((p) => p.value)).toContain("Caixa postal");
    const r = await m.ua.saveMyAtendimentoAction({ record: "1585120", sourceuuid: "545696", resultado: "Caixa postal", motivo: "Contato inicial", origem: "Telefone Ativo", summary: "Atendimento ao Cliente" });
    expect(r.ok, r.message).toBe(true);
    expect(created).toMatchObject({ summary: "Atendimento ao Cliente", resultado: "Caixa postal", motivo: "Contato inicial", origem_atendimento: "Telefone Ativo", sourceuuid: "545696", parent_id: "6x1585120" });
  });

  it("esconder o Não atendeu (salvando a conexão como o Adm faz) não atrapalha o Qualificar", async () => {
    const acts = await import("@/modules/eox/actions");
    const cur = await m.db.db.select().from(m.db.settings).where(eq(m.db.settings.key, m.cfg.EOX_KEY));
    const saved = { ...(cur[0].value as object), accessKey: "", noAnswerBtn: false };
    const prev = me; me = { ...me, id: uid };
    const r = await acts.saveEoxConfigAction(saved);
    expect(r.ok, r.message).toBe(true);
    const o = await m.ua.myAtendimentoOptionsAction();
    expect(o).toMatchObject({ ok: true, noAnswer: false, form: true });
    const s2 = await m.ua.saveMyAtendimentoAction({ record: "1585120", sourceuuid: "545697", resultado: "Ocupado", motivo: "Contato inicial", origem: "Telefone Ativo", summary: "Atendimento ao Cliente" });
    expect(s2.ok, s2.message).toBe(true);
    me = prev;
  });

  it("regras do Resultado: desligado não manda; ligado manda acao/resultado_acao/produtivo/resultadoid", async () => {
    const acts = await import("@/modules/eox/actions");
    const cur = await m.db.db.select().from(m.db.settings).where(eq(m.db.settings.key, m.cfg.EOX_KEY));
    const prev = me; me = { ...me, id: uid };
    const input = { record: "1585120", sourceuuid: "545698", resultado: "Caixa postal", motivo: "Contato inicial", origem: "Telefone Ativo", summary: "Atendimento ao Cliente" };
    await m.ua.saveMyAtendimentoAction(input);
    expect(created).not.toHaveProperty("acao");
    const r0 = await acts.saveEoxConfigAction({ ...(cur[0].value as object), accessKey: "", qualifyRules: true });
    expect(r0.ok, r0.message).toBe(true);
    const r = await m.ua.saveMyAtendimentoAction(input);
    expect(r.ok, r.message).toBe(true);
    expect(created).toMatchObject({ acao: "close", resultado_acao: "Delay", produtivo: "1", resultadoid: expect.any(String) });
    me = prev;
  });
});
