import { like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
const me = { id: 0, isAdmin: false, mustChangePassword: false };
vi.mock("@/modules/auth/guard", () => ({ getCurrentUser: async () => (me.id ? me : null) }));

describe("exportar diagnóstico das ligações (banco real)", () => {
  let d: typeof import("@/db"); let route: typeof import("@/app/api/me/diagnostico/route"); let a = 0; let b = 0;
  beforeAll(async () => {
    d = await import("@/db"); route = await import("@/app/api/me/diagnostico/route");
    await d.db.delete(d.users).where(like(d.users.username, "zzdg%"));
    const [u1] = await d.db.insert(d.users).values({ username: "zzdg1", name: "ZZ DG1", passwordHash: "x", eoxKeyEnc: "segredo-cifrado" }).returning();
    const [u2] = await d.db.insert(d.users).values({ username: "zzdg2", name: "ZZ DG2", passwordHash: "x" }).returning();
    a = u1.id; b = u2.id;
    const t = Date.now() - 60_000;
    await d.db.insert(d.callLog).values([{ userId: a, target: "11999990001", startedMs: t, startedAt: new Date(t), answered: true, sourceUuid: "777" }, { userId: b, target: "11999990002", startedMs: t, startedAt: new Date(t), answered: false }]);
    await d.db.insert(d.auditLog).values({ userId: a, entity: "setting", action: "discador: reconferir pendência", newValue: "{\"passada\":1}" });
  });
  afterAll(async () => { await d.db.delete(d.users).where(like(d.users.username, "zzdg%")); });

  it("sem sessão: 401", async () => {
    me.id = 0;
    expect((await route.GET(new Request("http://x/api/me/diagnostico"))).status).toBe(401);
  });
  it("usuário comum NUNCA baixa relatório (403)", async () => {
    me.id = a; me.isAdmin = false;
    const r = await route.GET(new Request("http://x/api/me/diagnostico?user=all"));
    expect(r.status).toBe(403);
    expect((await route.GET(new Request("http://x/api/me/diagnostico"))).status).toBe(403);
  });
  it("o Adm vê o de uma pessoa, sem segredo, com registros do app e passos do discador", async () => {
    me.id = b; me.isAdmin = true;
    await d.db.insert(d.phoneLogs).values({ userId: a, atMs: Date.now() - 1000, kind: "rede", msg: "POST /x", build: 207, session: "s1" });
    const txt = await (await route.GET(new Request(`http://x/api/me/diagnostico?user=${a}`))).text();
    expect(txt).not.toContain("segredo-cifrado");
    const j = JSON.parse(txt);
    expect(j.ligacoes).toHaveLength(1);
    expect(j.ligacoes[0].sourceuuid).toBe("777");
    expect(j.pessoas[0].temChaveEox).toBe(true);
    expect(j.registroDoApp.some((x: { texto: string }) => x.texto === "POST /x")).toBe(true);
    expect(j.registroDoDiscador.some((x: { passo: string }) => x.passo === "reconferir pendência")).toBe(true);
  });
  it("o Adm pode pedir o de todos", async () => {
    me.id = a; me.isAdmin = true;
    const j = await (await route.GET(new Request("http://x/api/me/diagnostico?user=all"))).json();
    expect(j.ligacoes.length).toBeGreaterThanOrEqual(2);
    expect(j.escopo).toBe("todos");
  });
});
