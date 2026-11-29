import { like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("escopo do vendedor nos leads (banco real)", () => {
  let m: { db: typeof import("@/db"); scope: typeof import("@/modules/auth/lead-scope") };
  let mine = 0, other = 0, uid = 0;
  beforeAll(async () => {
    m = { db: await import("@/db"), scope: await import("@/modules/auth/lead-scope") };
    const [u] = await m.db.db.select({ id: m.db.users.id }).from(m.db.users).limit(1);
    uid = u.id;
    await m.db.db.delete(m.db.leads).where(like(m.db.leads.company, "ZZSCOPE%"));
    const [a] = await m.db.db.insert(m.db.leads).values({ cnpj: "55666777000301", company: "ZZSCOPE A" }).returning();
    const [b] = await m.db.db.insert(m.db.leads).values({ cnpj: "55666777000302", company: "ZZSCOPE B" }).returning();
    mine = a.id; other = b.id;
    await m.db.db.insert(m.db.deals).values({ leadId: mine, sellerId: uid });
  });
  afterAll(async () => { await m.db.db.delete(m.db.leads).where(like(m.db.leads.company, "ZZSCOPE%")); });
  it("vendedor só mexe em lead com negociação dele", async () => {
    const seller = { id: uid, roles: ["seller"] } as never;
    await expect(m.scope.assertLeadScope(seller, mine)).resolves.toBeUndefined();
    await expect(m.scope.assertLeadScope(seller, other)).rejects.toThrow();
  });
  it("quem não é só vendedor passa em qualquer lead", async () => {
    await expect(m.scope.assertLeadScope({ id: uid, roles: ["sdr"] } as never, other)).resolves.toBeUndefined();
  });
});
