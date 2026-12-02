import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const req = (url: string, init: RequestInit & { key?: string } = {}) =>
  new Request(`http://x${url}`, { ...init, headers: { ...(init.key ? { authorization: `Bearer ${init.key}` } : {}), "content-type": "application/json" } });

describe("API do VocallPhone (banco real)", () => {
  let m: { db: typeof import("@/db"); k: typeof import("@/modules/phone/keys"); pin: typeof import("@/app/api/phone/pin/route"); log: typeof import("@/app/api/phone/log/route"); lead: typeof import("@/app/api/phone/lead/route"); s: typeof import("@/modules/settings/get") };
  let adminKey = "", userKey = "", leadId = 0;
  beforeAll(async () => {
    m = { db: await import("@/db"), k: await import("@/modules/phone/keys"), pin: await import("@/app/api/phone/pin/route"), log: await import("@/app/api/phone/log/route"), lead: await import("@/app/api/phone/lead/route"), s: await import("@/modules/settings/get") };
    await m.db.db.delete(m.db.users).where(like(m.db.users.username, "zzph%"));
    await m.db.db.delete(m.db.leads).where(eq(m.db.leads.cnpj, "00000000000272"));
    const [a] = await m.db.db.insert(m.db.users).values({ username: "zzph1", name: "ZZ Adm", passwordHash: "x", roles: ["admin"] }).returning();
    const [u] = await m.db.db.insert(m.db.users).values({ username: "zzph2", name: "ZZ User", passwordHash: "x" }).returning();
    adminKey = await m.k.createPhoneKey(a.id, "teste"); userKey = await m.k.createPhoneKey(u.id);
    await m.k.setDebugPin("4321", a.id); m.s.invalidateSettings();
    const [l] = await m.db.db.insert(m.db.leads).values({ company: "ZZ CEARA LOJA", cnpj: "00000000000272", city: "Manaus", uf: "AM" } as never).returning({ id: m.db.leads.id });
    leadId = l.id;
    await m.db.db.insert(m.db.leadChannels).values({ leadId, kind: "phone", value: "92994979386" });
  });
  afterAll(async () => {
    await m.db.db.delete(m.db.leads).where(eq(m.db.leads.id, leadId));
    await m.db.db.delete(m.db.users).where(like(m.db.users.username, "zzph%"));
    await m.db.db.delete(m.db.settings).where(eq(m.db.settings.key, m.k.PIN_KEY)); m.s.invalidateSettings();
  });

  it("sem chave ou com chave errada: 401", async () => {
    expect((await m.lead.GET(req("/api/phone/lead?number=92994979386"))).status).toBe(401);
    expect((await m.lead.GET(req("/api/phone/lead?number=1", { key: "vp_" + "0".repeat(48) }))).status).toBe(401);
  });
  it("PIN: só Adm, só o PIN certo, trava com 5 erros", async () => {
    const post = (key: string, pin: string) => m.pin.POST(req("/api/phone/pin", { method: "POST", key, body: JSON.stringify({ pin }) }));
    expect((await post(userKey, "4321")).status).toBe(403);
    expect((await post(adminKey, "0000")).status).toBe(403);
    expect((await post(adminKey, "4321")).status).toBe(200);
    for (let i = 0; i < 5; i++) await post(adminKey, "1111");
    expect((await post(adminKey, "4321")).status).toBe(429);
  });
  it("lead pelo número (com ou sem 55) e registro (sem máscara, ambiente de teste)", async () => {
    const r = await (await m.lead.GET(req("/api/phone/lead?number=%2B55%2092%2099497-9386", { key: userKey }))).json();
    expect(r.lead).toMatchObject({ id: leadId, company: "ZZ CEARA LOJA", city: "Manaus", path: `/leads/${leadId}` });
    const f = await (await m.lead.GET(req("/api/phone/lead?number=92994979386&full=1", { key: userKey }))).json();
    expect(f.lead.full).toMatchObject({ cnpj: "00000000000272" });
    expect(f.lead.full.channels[0]).toMatchObject({ kind: "phone", value: "92994979386" });
    expect((await (await m.lead.GET(req("/api/phone/lead?number=11999990000", { key: userKey }))).json()).lead).toBeNull();
    await m.db.db.delete(m.db.auditLog).where(like(m.db.auditLog.action, "VocallPhone:%"));
    const l = await m.log.POST(req("/api/phone/log", { method: "POST", key: userKey, body: JSON.stringify({ events: [{ t: "15:00:00", k: "WS", m: 'login {"senha":"segredo123","ramal":7311} chave vp_' + "a".repeat(48) }] }) }));
    expect((await l.json()).saved).toBe(1);
    const [row] = await m.db.db.select().from(m.db.auditLog).where(like(m.db.auditLog.action, "VocallPhone:%"));
    expect(row.newValue).toContain("ramal");
    expect(row.newValue).toContain("segredo123");
    expect(row.newValue).toMatch(/vp_a{48}/);
  });
  it("qualificação: toda tentativa fica guardada (mesmo falhando) e aparece na lista", async () => {
    const q = await import("@/app/api/phone/qualify/route");
    const j = await (await q.POST(req("/api/phone/qualify", { method: "POST", key: userKey, body: JSON.stringify({ telefone: "92994979386", resultado: "Caixa postal", summary: "Atendimento ao Cliente" }) }))).json();
    expect(j.ok).toBe(false);
    expect(j.qualId).toBeGreaterThan(0);
    const l = await (await q.GET(req("/api/phone/qualify?attempts=1", { key: userKey }))).json();
    expect(l.items[0]).toMatchObject({ id: j.qualId, status: "falhou", attempts: 1 });
    expect(l.items[0].error).toBeTruthy();
    const again = await (await q.POST(req("/api/phone/qualify", { method: "POST", key: userKey, body: JSON.stringify({ retryId: j.qualId }) }))).json();
    expect(again.qualId).toBe(j.qualId);
    expect((await (await q.GET(req("/api/phone/qualify?attempts=1", { key: userKey }))).json()).items[0].attempts).toBe(2);
  });
});
