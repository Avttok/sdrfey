import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const req = (url: string, key: string, init: RequestInit = {}) => new Request(`http://x${url}`, { ...init, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" } });

describe("App VocallPhone: roteiro e tarefas (banco real)", () => {
  let m: { db: typeof import("@/db"); k: typeof import("@/modules/phone/keys"); sc: typeof import("@/app/api/phone/scripts/route"); tk: typeof import("@/app/api/phone/tasks/route"); lead: typeof import("@/app/api/phone/lead/route") };
  let keyA = "", keyB = "", leadId = 0, uidA = 0;
  beforeAll(async () => {
    m = { db: await import("@/db"), k: await import("@/modules/phone/keys"), sc: await import("@/app/api/phone/scripts/route"), tk: await import("@/app/api/phone/tasks/route"), lead: await import("@/app/api/phone/lead/route") };
    await m.db.db.delete(m.db.users).where(like(m.db.users.username, "zzst%"));
    await m.db.db.delete(m.db.leads).where(eq(m.db.leads.cnpj, "00000000000381"));
    const [a] = await m.db.db.insert(m.db.users).values({ username: "zzst1", name: "ZZ Ana", passwordHash: "x" }).returning();
    const [b] = await m.db.db.insert(m.db.users).values({ username: "zzst2", name: "ZZ Beto", passwordHash: "x" }).returning();
    uidA = a.id; keyA = await m.k.createPhoneKey(a.id); keyB = await m.k.createPhoneKey(b.id);
    const [l] = await m.db.db.insert(m.db.leads).values({ company: "ZZ ROTEIRO LTDA", cnpj: "00000000000381", city: "Santos", uf: "SP" } as never).returning({ id: m.db.leads.id });
    leadId = l.id;
    await m.db.db.insert(m.db.leadChannels).values({ leadId, kind: "phone", value: "13999990381" });
  });
  afterAll(async () => {
    await m.db.db.delete(m.db.leads).where(eq(m.db.leads.id, leadId));
    await m.db.db.delete(m.db.users).where(like(m.db.users.username, "zzst%"));
  });

  it("sem chave: 401 nas duas rotas", async () => {
    expect((await m.sc.GET(req("/api/phone/scripts", "vp_" + "0".repeat(48)))).status).toBe(401);
    expect((await m.tk.GET(req("/api/phone/tasks", "vp_" + "0".repeat(48)))).status).toBe(401);
  });
  it("lista de roteiros, script com falas preenchidas e rodada gravada com as tarefas do caminho", async () => {
    const list = await (await m.sc.GET(req(`/api/phone/scripts?leadId=${leadId}`, keyA))).json();
    expect(list.ok).toBe(true); expect(list.list.length).toBeGreaterThan(0);
    const id = list.list[0].id;
    const doc = await (await m.sc.GET(req(`/api/phone/scripts?id=${id}&leadId=${leadId}`, keyA))).json();
    expect(doc.script.nodes.length).toBeGreaterThan(0);
    expect(JSON.stringify(doc.script.nodes)).not.toMatch(/\{(empresa|contato|cidade|meunome)\}/);
    const first = doc.script.nodes.find((n: { id: string }) => n.id === doc.script.startId);
    const runId = crypto.randomUUID();
    const body = { leadId, run: { runId, scriptId: id, scriptTitle: doc.script.title, goal: doc.script.goal, segment: doc.script.segment, objective: null, contactName: null, steps: [{ id: first.id, title: first.title, mood: first.mood, say: first.say, answer: null, kind: null }], notes: [], outcome: null, finished: false } };
    expect((await m.sc.POST(req("/api/phone/scripts", keyA, { method: "POST", body: JSON.stringify(body) }))).status).toBe(200);
    const [row] = await m.db.db.select().from(m.db.callScripts).where(eq(m.db.callScripts.runId, runId));
    expect(row).toMatchObject({ leadId, userId: uidA, finished: false });
    // outro usuário não consegue sobrescrever a rodada
    await m.sc.POST(req("/api/phone/scripts", keyB, { method: "POST", body: JSON.stringify({ leadId, run: { ...body.run, finished: true } }) }));
    const [row2] = await m.db.db.select().from(m.db.callScripts).where(eq(m.db.callScripts.runId, runId));
    expect(row2.userId).toBe(uidA); expect(row2.finished).toBe(false);
    expect((await m.sc.POST(req("/api/phone/scripts", keyA, { method: "POST", body: JSON.stringify({ leadId, run: { runId: "x" } }) }))).status).toBe(400);
  });
  it("tarefas: criar, listar só as minhas, concluir só as minhas", async () => {
    const post = (key: string, b: unknown) => m.tk.POST(req("/api/phone/tasks", key, { method: "POST", body: JSON.stringify(b) }));
    expect((await post(keyA, { action: "create", leadId, kind: "ligar", title: "Ligar amanhã", days: 1 })).status).toBe(200);
    expect((await post(keyA, { action: "create", leadId, kind: "xyz", title: "Inválida" })).status).toBe(400);
    const a = await (await m.tk.GET(req(`/api/phone/tasks?leadId=${leadId}`, keyA))).json();
    expect(a.tasks.map((t: { title: string }) => t.title)).toEqual(["Ligar amanhã"]);
    expect((await (await m.tk.GET(req(`/api/phone/tasks?leadId=${leadId}`, keyB))).json()).tasks).toEqual([]);
    const tid = a.tasks[0].id;
    expect((await (await post(keyB, { action: "done", id: tid })).json()).ok).toBe(false);
    expect((await (await post(keyA, { action: "done", id: tid })).json()).ok).toBe(true);
    expect((await (await m.tk.GET(req(`/api/phone/tasks?leadId=${leadId}`, keyA))).json()).tasks).toEqual([]);
  });
  it("ficha completa traz negociações, visitas e pessoas", async () => {
    await m.db.db.insert(m.db.leadPeople).values({ leadId, name: "ZZ Maria", roleTitle: "Compradora" } as never);
    const r = await (await m.lead.GET(req("/api/phone/lead?number=13999990381&full=1", keyA))).json();
    expect(r.lead.full.people[0]).toMatchObject({ name: "ZZ Maria" });
    expect(Array.isArray(r.lead.full.visits)).toBe(true); expect(Array.isArray(r.lead.full.deals)).toBe(true);
  });
});
