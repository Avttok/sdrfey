import { createHash } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const req = (url: string, init: RequestInit & { key?: string } = {}) =>
  new Request(`http://x${url}`, { ...init, headers: { ...(init.key ? { authorization: `Bearer ${init.key}` } : {}), "content-type": "application/json" } });

describe("App VocallPhone: ligações, qualificação e versões (banco real)", () => {
  let d: typeof import("@/db"), k: typeof import("@/modules/phone/keys");
  let ping: typeof import("@/app/api/phone/ping/route"), call: typeof import("@/app/api/phone/call/route"), qual: typeof import("@/app/api/phone/qualify/route");
  let manifest: typeof import("@/app/phone/manifest.json/route"), file: typeof import("@/app/phone/[file]/route"), rel: typeof import("@/modules/phone/releases");
  let key = "", uid = 0, leadId = 0;
  const T0 = 1_800_000_000_000;
  beforeAll(async () => {
    d = await import("@/db"); k = await import("@/modules/phone/keys"); rel = await import("@/modules/phone/releases");
    ping = await import("@/app/api/phone/ping/route"); call = await import("@/app/api/phone/call/route"); qual = await import("@/app/api/phone/qualify/route");
    manifest = await import("@/app/phone/manifest.json/route"); file = await import("@/app/phone/[file]/route");
    await d.db.delete(d.users).where(like(d.users.username, "zzpa%"));
    await d.db.delete(d.leads).where(eq(d.leads.cnpj, "00000000000373"));
    await d.db.delete(d.phoneReleases).where(eq(d.phoneReleases.build, 987654));
    const [u] = await d.db.insert(d.users).values({ username: "zzpa1", name: "ZZ App", passwordHash: "x" }).returning();
    uid = u.id; key = await k.createPhoneKey(u.id, "pc");
    const [l] = await d.db.insert(d.leads).values({ company: "ZZ APP LOJA", cnpj: "00000000000373" } as never).returning({ id: d.leads.id });
    leadId = l.id;
    await d.db.insert(d.leadChannels).values({ leadId, kind: "phone", value: "92991112222" });
  });
  afterAll(async () => {
    await d.db.delete(d.leads).where(eq(d.leads.id, leadId));
    await d.db.delete(d.users).where(like(d.users.username, "zzpa%"));
    await d.db.delete(d.phoneReleases).where(eq(d.phoneReleases.build, 987654));
  });

  it("ping guarda versão/build/sistema e exige chave", async () => {
    expect((await ping.POST(req("/api/phone/ping", { method: "POST", body: "{}" }))).status).toBe(401);
    expect((await ping.POST(req("/api/phone/ping", { method: "POST", key, body: JSON.stringify({ build: 3, version: "1.7.1", info: { so: "Windows 10", tela: "1920x1080" } }) }))).status).toBe(200);
    const [row] = await d.db.select().from(d.phoneKeys).where(eq(d.phoneKeys.userId, uid));
    expect(row).toMatchObject({ lastBuild: 3, lastVersion: "1.7.1" });
    expect(row.lastInfo).toMatchObject({ so: "Windows 10" });
  });

  it("ligação do app: entra no total, vira contato com resultado provisório e nunca duplica", async () => {
    const body = { since: T0, telefone: "(92) 99111-2222", answered: true, endedAt: T0 + 45_000, ringSec: 6, talkSec: 39 };
    const r1 = await (await call.POST(req("/api/phone/call", { method: "POST", key, body: JSON.stringify(body) }))).json();
    expect(r1).toMatchObject({ ok: true, leadId });
    expect(r1.touchId).toBeGreaterThan(0);
    const r2 = await (await call.POST(req("/api/phone/call", { method: "POST", key, body: JSON.stringify(body) }))).json();
    expect(r2.touchId).toBeNull();
    const logs = await d.db.select().from(d.callLog).where(eq(d.callLog.userId, uid));
    expect(logs).toHaveLength(1);
    const evs = await d.db.select().from(d.contactEvents).where(eq(d.contactEvents.leadId, leadId));
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ outcome: "atendeu", channel: "call", userId: uid, target: "92991112222" });
    expect((await call.POST(req("/api/phone/call", { method: "POST", key, body: JSON.stringify({ since: 5, telefone: "1" }) }))).status).toBe(400);
  });

  it("qualificar: sem acesso à EOX guardado recusa com aviso claro (não cria nada)", async () => {
    const o = await (await qual.GET(req("/api/phone/qualify?number=92991112222", { key }))).json();
    expect(o.ok).toBe(false);
    expect(o.lead).toMatchObject({ id: leadId });
    const r = await qual.POST(req("/api/phone/qualify", { method: "POST", key, body: JSON.stringify({ telefone: "92991112222", sourceuuid: "abc", resultado: "Atendeu", summary: "x" }) }));
    expect(r.status).toBe(422);
    expect((await qual.POST(req("/api/phone/qualify", { method: "POST", body: "{}" }))).status).toBe(401);
  });

  it("versões: só vale completa e com hash certo; manifesto e download batem", async () => {
    expect((await manifest.GET()).status === 404 || (await manifest.GET()).status === 200).toBe(true);
    const data = Buffer.alloc(5000, 7), sha = createHash("sha256").update(data).digest("hex");
    const [r] = await d.db.insert(d.phoneReleases).values({ build: 987654, sha256: sha, size: data.length, notes: "teste" }).returning();
    await d.db.insert(d.phoneReleaseChunks).values([{ releaseId: r.id, idx: 0, data: data.subarray(0, 3000) }, { releaseId: r.id, idx: 1, data: data.subarray(3000) }]);
    expect(await rel.verifyRelease(r.id, data.length, "0".repeat(64))).toBe(false);
    expect(await rel.verifyRelease(r.id, data.length, sha)).toBe(true);
    expect((await file.GET(new Request("http://x/phone/app-987654.asar"), { params: Promise.resolve({ file: "app-987654.asar" }) })).status).toBe(404); // ainda não está pronta
    await d.db.update(d.phoneReleases).set({ ready: true }).where(eq(d.phoneReleases.id, r.id));
    const m = await (await manifest.GET()).json();
    expect(m).toMatchObject({ build: expect.any(Number), file: expect.stringMatching(/^app-\d+\.asar$/) });
    const res = await file.GET(new Request("http://x/phone/app-987654.asar"), { params: Promise.resolve({ file: "app-987654.asar" }) });
    expect(res.status).toBe(200);
    const got = Buffer.from(await res.arrayBuffer());
    expect(createHash("sha256").update(got).digest("hex")).toBe(sha);
    expect((await file.GET(new Request("http://x/phone/..%2Fx"), { params: Promise.resolve({ file: "../x" }) })).status).toBe(404);
  });
});
