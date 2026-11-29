"use server";

import { and, eq, ilike, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, leads, tasks } from "@/db";
import { isSellerOnly } from "@/config/roles";
import { TASK_KEYS, dueFromDays, fromLocalInput } from "@/config/tasks";
import { logAudit } from "@/modules/audit/log";
import { requireUser } from "@/modules/auth/guard";
import { runTasks, type TaskRow } from "./queries";

const refresh = () => { revalidatePath("/tarefas"); revalidatePath("/tarefas-vendas"); };
const kind = z.enum(TASK_KEYS as [string, ...string[]]);
const when = z.string().max(20).nullable();
const dueOf = (s: string | null | undefined): Date | null | undefined => (s === undefined ? undefined : s === null || s === "" ? null : fromLocalInput(s));

const createInput = z.object({ area: z.enum(["sdr", "vendas"]), kind, title: z.string().trim().min(2, "Dê um nome à tarefa.").max(120), due: when, leadId: z.number().int().nullable().optional(), note: z.string().trim().max(300).nullish() });
/** Tarefa criada à mão na janela de Tarefas (ou a partir de um lead). */
export async function createTaskAction(raw: unknown): Promise<{ ok: boolean; message?: string }> {
  const me = await requireUser();
  const p = createInput.safeParse(raw);
  if (!p.success) return { ok: false, message: p.error.issues[0]?.message ?? "Confira os campos." };
  const d = p.data;
  const due = dueOf(d.due);
  if (due === null && d.due) return { ok: false, message: "Data inválida." };
  if (d.leadId != null) { const [l] = await db.select({ id: leads.id }).from(leads).where(eq(leads.id, d.leadId)); if (!l) return { ok: false, message: "Lead não encontrado." }; }
  await db.insert(tasks).values({ area: d.area, userId: me.id, leadId: d.leadId ?? null, kind: d.kind, title: d.title, note: d.note || null, dueAt: due ?? null });
  await logAudit(db, { userId: me.id, leadId: d.leadId ?? null, entity: "task", action: "criou tarefa", field: d.kind, newValue: d.title, meta: { prazo: due?.toISOString() ?? null } });
  refresh();
  return { ok: true };
}

const patchInput = z.object({ title: z.string().trim().min(2).max(120).optional(), kind: kind.optional(), due: when.optional(), note: z.string().trim().max(300).nullable().optional(), done: z.boolean().optional() });
/** Muda o nome, o tipo, a data ou o andamento de uma tarefa sua. */
export async function updateTaskAction(id: number, raw: unknown): Promise<{ ok: boolean; message?: string }> {
  const me = await requireUser();
  const p = patchInput.safeParse(raw);
  if (!p.success || !Number.isInteger(id)) return { ok: false, message: "Confira os campos." };
  const d = p.data;
  const set: Partial<typeof tasks.$inferInsert> = {};
  if (d.title !== undefined) set.title = d.title;
  if (d.kind !== undefined) set.kind = d.kind;
  if (d.note !== undefined) set.note = d.note || null;
  if (d.due !== undefined) { const due = dueOf(d.due); if (due === null && d.due) return { ok: false, message: "Data inválida." }; set.dueAt = due ?? null; }
  if (d.done !== undefined) set.doneAt = d.done ? new Date() : null;
  if (!Object.keys(set).length) return { ok: true };
  const r = await db.update(tasks).set(set).where(and(eq(tasks.id, id), eq(tasks.userId, me.id))).returning({ id: tasks.id });
  if (r.length) await logAudit(db, { userId: me.id, entity: "task", action: d.done !== undefined ? (d.done ? "concluiu tarefa" : "reabriu tarefa") : "alterou tarefa", field: d.title ?? null, newValue: d.title ?? null, meta: { tarefa: id } });
  refresh();
  return r.length ? { ok: true } : { ok: false, message: "Tarefa não encontrada." };
}

/** Adia: para daqui a N dias (9h; fim de semana vai para segunda) ou para um dia exato. */
export async function snoozeTaskAction(id: number, days: number): Promise<{ ok: boolean }> {
  const me = await requireUser();
  if (!Number.isInteger(id) || !Number.isFinite(days) || days < 0 || days > 365) return { ok: false };
  const r = await db.update(tasks).set({ dueAt: dueFromDays(days) }).where(and(eq(tasks.id, id), eq(tasks.userId, me.id))).returning({ id: tasks.id });
  if (r.length) await logAudit(db, { userId: me.id, entity: "task", action: "adiou tarefa", newValue: `${days} dia(s)`, meta: { tarefa: id } });
  refresh();
  return { ok: r.length > 0 };
}

export async function deleteTaskAction(id: number): Promise<{ ok: boolean }> {
  const me = await requireUser();
  if (!Number.isInteger(id)) return { ok: false };
  const r = await db.delete(tasks).where(me.isAdmin ? eq(tasks.id, id) : and(eq(tasks.id, id), eq(tasks.userId, me.id))).returning({ id: tasks.id });
  if (r.length) await logAudit(db, { userId: me.id, entity: "task", action: "excluiu tarefa", meta: { tarefa: id } });
  refresh();
  return { ok: r.length > 0 };
}

/** Tarefas que uma ligação gerou (a tela de fim da ligação mostra para a pessoa ajustar). */
export async function runTasksAction(runId: string): Promise<TaskRow[]> {
  const me = await requireUser();
  if (!z.string().uuid().safeParse(runId).success) return [];
  return runTasks(me.id, runId);
}

export type TaskLeadHit = { id: number; name: string; city: string | null; uf: string | null };
/** Procura leads (nome, fantasia, CNPJ ou telefone) para ligar a uma tarefa. Vendedor puro só enxerga os leads das próprias negociações. */
export async function searchTaskLeadsAction(q: string): Promise<TaskLeadHit[]> {
  const me = await requireUser();
  const t = String(q ?? "").trim().slice(0, 60);
  if (t.length < 2) return [];
  const digits = t.replace(/\D/g, "");
  const like = `%${t.replace(/[%_]/g, "")}%`;
  const rows = await db.select({ id: leads.id, company: leads.company, tradeName: leads.tradeName, city: leads.city, uf: leads.uf }).from(leads)
    .where(and(eq(leads.isTest, false), or(ilike(leads.company, like), ilike(leads.tradeName, like), digits.length >= 4 ? ilike(leads.cnpj, `%${digits}%`) : undefined, digits.length >= 6 ? sql`exists (select 1 from unnest(${leads.phones}) p where regexp_replace(p, '\\D', '', 'g') like ${`%${digits}%`})` : undefined),
      isSellerOnly(me.roles) ? sql`exists (select 1 from deals d where d.lead_id = ${leads.id} and d.seller_id = ${me.id})` : undefined))
    .limit(8);
  return rows.map((r) => ({ id: r.id, name: r.tradeName || r.company, city: r.city, uf: r.uf }));
}
