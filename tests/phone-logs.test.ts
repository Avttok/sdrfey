import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

describe("registros do app VocallPhone (banco real)", () => {
  let d: typeof import("@/db"); let route: typeof import("@/app/api/phone/logs/route"); let keys: typeof import("@/modules/phone/keys"); let uid = 0; let key = "";
  beforeAll(async () => {
    d = await import("@/db"); route = await import("@/app/api/phone/logs/route"); keys = await import("@/modules/phone/keys");
    await d.db.delete(d.users).where(like(d.users.username, "zzlg%"));
    const [u] = await d.db.insert(d.users).values({ username: "zzlg1", name: "ZZ LG1", passwordHash: "x" }).returning();
    uid = u.id; key = await keys.createPhoneKey(uid, "teste");
  });
  afterAll(async () => { await d.db.delete(d.users).where(like(d.users.username, "zzlg%")); });
  const post = (body: unknown, k = key) => route.POST(new Request("http://x/api/phone/logs", { method: "POST", headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }));

  it("sem chave: 401", async () => { expect((await post({ lines: [] }, "vp_" + "0".repeat(48))).status).toBe(401); });
  it("grava os registros e tira senha e chave do texto", async () => {
    const r = await post({ build: 207, session: "abc", lines: [
      { t: Date.now(), k: "rede", w: "main", m: JSON.stringify({ u: "/login", body: "{\"password\":\"segredo123\",\"user\":\"x\"}" }) },
      { t: Date.now(), k: "ipc", w: "ui", m: "senha=abc123&ramal=1 Authorization: Bearer vp_" + "a".repeat(48) },
    ] });
    expect((await r.json()).saved).toBe(2);
    const rows = await d.db.select().from(d.phoneLogs).where(eq(d.phoneLogs.userId, uid));
    expect(rows).toHaveLength(2);
    const all = rows.map((x) => x.msg).join("\n");
    expect(all).not.toContain("segredo123"); expect(all).not.toContain("abc123"); expect(all).not.toMatch(/vp_a{48}/);
    expect(all).toContain("[oculto]");
    expect(rows[0].build).toBe(207);
  });
});
