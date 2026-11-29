import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { dueBucket, dueFromDays } from "@/config/tasks";

const user = { id: 0, roles: ["user"], isAdmin: false, mustChangePassword: false, profileDone: true };
vi.mock("@/modules/auth/guard", () => ({ getCurrentUser: async () => user, requireUser: async () => user }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

describe("tarefas: prazos", () => {
  it("dias úteis: sábado e domingo vão para segunda, às 9h de Brasília", () => {
    const sex = new Date("2026-11-20T15:00:00Z");
    const d = dueFromDays(2, sex);
    expect(d.toISOString()).toBe("2026-11-23T12:00:00.000Z");
  });
  it("hoje (0 dias) fica hoje", () => {
    const d = dueFromDays(0, new Date("2026-11-18T15:00:00Z"));
    expect(d.toISOString().slice(0, 10)).toBe("2026-11-18");
  });
  it("agrupa por atrasada / hoje / amanhã / sem data", () => {
    const now = new Date("2026-11-18T15:00:00Z");
    expect(dueBucket(new Date("2026-11-17T12:00:00Z"), now)).toBe("atrasada");
    expect(dueBucket(new Date("2026-11-18T20:00:00Z"), now)).toBe("hoje");
    expect(dueBucket(new Date("2026-11-19T12:00:00Z"), now)).toBe("amanha");
    expect(dueBucket(null, now)).toBe("sem_data");
  });
});

describe("tarefas: tipos e criação (banco real)", () => {
  it("todo tipo tem rótulo, ícone e cor", async () => {
    const { TASK_KEYS, TASK_KINDS } = await import("@/config/tasks");
    const { TASK_ICON, TASK_HEX } = await import("@/components/task-ui");
    for (const k of TASK_KEYS) { expect(TASK_KINDS[k].label).toBeTruthy(); expect(TASK_ICON[k]).toBeTruthy(); expect(TASK_HEX[k]).toMatch(/^#/); }
    expect(TASK_KEYS).toEqual(expect.arrayContaining(["visita", "qualificar", "conferir", "negociacao"]));
  });
});

describe("tarefas: lead obrigatório existir, busca e conclusão automática (banco real)", () => {
  let m: { db: typeof import("@/db"); act: typeof import("@/modules/tasks/actions"); sync: typeof import("@/modules/tasks/sync") };
  let leadId = 0;
  beforeAll(async () => {
    m = { db: await import("@/db"), act: await import("@/modules/tasks/actions"), sync: await import("@/modules/tasks/sync") };
    const [u] = await m.db.db.select({ id: m.db.users.id }).from(m.db.users).limit(1);
    user.id = u.id;
    await m.db.db.delete(m.db.leads).where(like(m.db.leads.company, "ZZTASK%"));
    const [l] = await m.db.db.insert(m.db.leads).values({ cnpj: "55666777000199", company: "ZZTASK Lead", phones: ["47999991234"] }).returning();
    leadId = l.id;
  });
  afterAll(async () => { await m.db.db.delete(m.db.leads).where(like(m.db.leads.company, "ZZTASK%")); });
  it("cria com lead, recusa lead que não existe e acha o lead por nome, CNPJ e telefone", async () => {
    expect((await m.act.createTaskAction({ area: "sdr", kind: "visita", title: "Confirmar visita", due: null, leadId })).ok).toBe(true);
    expect((await m.act.createTaskAction({ area: "sdr", kind: "qualificar", title: "Qualificar", due: null, leadId: 99999999 })).ok).toBe(false);
    expect((await m.act.searchTaskLeadsAction("zztask")).map((h) => h.id)).toContain(leadId);
    expect((await m.act.searchTaskLeadsAction("55666777000199")).map((h) => h.id)).toContain(leadId);
    expect((await m.act.searchTaskLeadsAction("99991234")).map((h) => h.id)).toContain(leadId);
    expect(await m.act.searchTaskLeadsAction("z")).toEqual([]);
  });
  it("agendar a visita conclui a tarefa de visita aberta", async () => {
    await m.sync.completeLeadTasks(m.db.db, user.id, leadId, "visita");
    const rows = await m.db.db.select().from(m.db.tasks).where(eq(m.db.tasks.leadId, leadId));
    expect(rows.find((t) => t.kind === "visita")?.doneAt).not.toBeNull();
  });
});
