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
    expect(TASK_KEYS).toEqual(expect.arrayContaining(["visita", "conferir", "negociacao"]));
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
    expect((await m.act.createTaskAction({ area: "sdr", kind: "conferir", title: "Qualificar", due: null, leadId: 99999999 })).ok).toBe(false);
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

describe("tarefas ligadas a negociação, cotação e pessoa (banco real)", () => {
  it("guarda os vínculos, recusa vínculo de outro lead e a cotação nova agenda a cobrança", async () => {
    const db = await import("@/db"); const act = await import("@/modules/tasks/actions"); const sync = await import("@/modules/tasks/sync"); const q = await import("@/modules/tasks/queries");
    const [u] = await db.db.select({ id: db.users.id }).from(db.users).limit(1); user.id = u.id;
    await db.db.delete(db.leads).where(like(db.leads.company, "ZZLINK%"));
    const [a] = await db.db.insert(db.leads).values({ cnpj: "55666777000201", company: "ZZLINK A" }).returning();
    const [b] = await db.db.insert(db.leads).values({ cnpj: "55666777000202", company: "ZZLINK B" }).returning();
    const [pa] = await db.db.insert(db.leadPeople).values({ leadId: a.id, name: "Ana" }).returning();
    const [d] = await db.db.insert(db.deals).values({ leadId: a.id, sellerId: u.id, stage: "contato" }).returning();
    try {
      expect((await act.createTaskAction({ area: "vendas", kind: "negociacao", title: "Acompanhar", due: null, dealId: d.id, personId: pa.id })).ok).toBe(true);
      expect((await act.createTaskAction({ area: "vendas", kind: "ligar", title: "Ligar de novo", due: null, leadId: a.id, touchId: 99999999 })).ok).toBe(true); // contato que não existe mais: sem o vínculo
      const o = await act.taskLinkOptionsAction(a.id);
      expect(o.people.map((x) => x.name)).toEqual(["Ana"]);
      expect(o.deals.map((x) => x.id)).toEqual([d.id]);
      expect((await act.createTaskAction({ area: "vendas", kind: "negociacao", title: "Outro lead", due: null, leadId: b.id, dealId: d.id })).ok).toBe(false);
      const [qt] = await db.db.insert(db.dealQuotes).values({ dealId: d.id, createdBy: u.id, number: "Z1" }).returning();
      await db.db.insert(db.tasks).values({ area: "vendas", userId: u.id, leadId: a.id, dealId: d.id, kind: "cotacao", title: "Enviar cotação" });
      await sync.onQuoteCreated(db.db, { userId: u.id, leadId: a.id, dealId: d.id, quoteId: qt.id, days: 3 });
      const { open, done } = await q.listTasks(u.id, "vendas");
      const mine = open.filter((t) => t.lead?.id === a.id);
      expect(mine.find((t) => t.title.startsWith("Acompanhar"))?.links).toMatchObject({ dealId: d.id, person: { name: "Ana" } });
      expect(mine.find((t) => t.title.startsWith("Cobrar retorno"))?.links.quote?.number).toBe("Z1");
      expect(done.some((t) => t.kind === "cotacao" && t.lead?.id === a.id)).toBe(true);
    } finally { await db.db.delete(db.leads).where(like(db.leads.company, "ZZLINK%")); }
  });
});

describe("etapa de ligação: editar e apagar pessoas do lead (banco real)", () => {
  it("corrige nome e cargo, apaga a pessoa e solta os contatos dela", async () => {
    const db = await import("@/db"); const cap = await import("@/modules/leads/capture");
    const [u] = await db.db.select({ id: db.users.id }).from(db.users).limit(1); user.id = u.id;
    await db.db.delete(db.leads).where(like(db.leads.company, "ZZPESSOA%"));
    const [l] = await db.db.insert(db.leads).values({ cnpj: "55666777000301", company: "ZZPESSOA" }).returning();
    try {
      const [p] = await db.db.insert(db.leadPeople).values({ leadId: l.id, name: "Joao" }).returning();
      const [c] = await db.db.insert(db.leadChannels).values({ leadId: l.id, kind: "phone", value: "47999990003", personId: p.id }).returning();
      const e = await cap.editPersonAction(l.id, p.id, { name: "João Silva", roleTitle: "Comprador" });
      expect(e.person).toMatchObject({ name: "João Silva", roleTitle: "Comprador" });
      expect((await cap.editPersonAction(l.id, p.id, { name: " ", roleTitle: "" })).ok).toBe(false);
      expect((await cap.deletePersonAction(l.id, p.id)).ok).toBe(true);
      expect((await cap.deletePersonAction(l.id, p.id)).ok).toBe(false);
      const [after] = await db.db.select().from(db.leadChannels).where(eq(db.leadChannels.id, c.id));
      expect(after.personId).toBeNull();
    } finally { await db.db.delete(db.leads).where(like(db.leads.company, "ZZPESSOA%")); }
  });
});
