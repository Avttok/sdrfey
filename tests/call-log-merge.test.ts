import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

describe("ligação do site + do app = uma linha só (banco real)", () => {
  let d: typeof import("@/db"); let cl: typeof import("@/modules/vocall/call-log"); let uid = 0;
  beforeAll(async () => {
    d = await import("@/db"); cl = await import("@/modules/vocall/call-log");
    await d.db.delete(d.users).where(like(d.users.username, "zzcl%"));
    const [u] = await d.db.insert(d.users).values({ username: "zzcl1", name: "ZZ CL", passwordHash: "x" }).returning();
    uid = u.id;
  });
  afterAll(async () => { await d.db.delete(d.users).where(like(d.users.username, "zzcl%")); });

  it("junta instantes próximos, guarda o sourceuuid e marca qualificada", async () => {
    const t = Date.now() - 600_000;
    await cl.upsertCallLog(uid, { since: t, telefone: "11999990000", answered: true, endedAt: t + 40_000, talkSec: 30 });
    const r2 = await cl.upsertCallLog(uid, { since: t + 4_000, telefone: "11999990000", answered: true, endedAt: t + 41_000, sourceuuid: "123456" });
    expect(r2?.inserted).toBe(false);
    const rows = await d.db.select().from(d.callLog).where(eq(d.callLog.userId, uid));
    expect(rows).toHaveLength(1);
    expect(rows[0].sourceUuid).toBe("123456");
    expect(rows[0].qualifiedAt).toBeNull();
    await cl.markCallQualified(uid, "123456", null);
    const [q] = await d.db.select().from(d.callLog).where(eq(d.callLog.userId, uid));
    expect(q.qualifiedAt).not.toBeNull();
    // ligação bem depois do mesmo número: é outra
    const r3 = await cl.upsertCallLog(uid, { since: t + 300_000, telefone: "11999990000", answered: false, endedAt: t + 310_000 });
    expect(r3?.inserted).toBe(true);
    // sem sourceuuid: qualifica pela ligação mais recente do número ainda para fazer
    await cl.markCallQualified(uid, null, "11999990000");
    const all = await d.db.select().from(d.callLog).where(eq(d.callLog.userId, uid));
    expect(all.every((x) => x.qualifiedAt)).toBe(true);
  });
});
