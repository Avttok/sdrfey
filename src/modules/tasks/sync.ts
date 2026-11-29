import { and, eq, isNull, notInArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, leads, tasks } from "@/db";
import { dueFromDays, type TaskArea } from "@/config/tasks";
import type { DbOrTx } from "@/modules/audit/log";

/** Usado pelo registro da ligação: cria as tarefas do caminho percorrido e tira as que deixaram de valer (voltou um passo). */
export async function syncRunTasks(input: { userId: number; leadId: number; area: TaskArea; runId: string; drafts: { key: string; kind: string; title: string; days: number }[] }): Promise<void> {
  const { userId, leadId, area, runId, drafts } = input;
  if (drafts.length) {
    await db.insert(tasks).values(drafts.map((t) => ({ area, userId, leadId, kind: t.kind, title: t.title, dueAt: dueFromDays(t.days), runId, runKey: t.key }))).onConflictDoNothing();
  }
  const keep = drafts.map((t) => t.key);
  await db.delete(tasks).where(and(eq(tasks.userId, userId), eq(tasks.runId, runId), isNull(tasks.doneAt), keep.length ? notInArray(tasks.runKey, keep) : sql`true`));
  try { revalidatePath("/tarefas"); revalidatePath("/tarefas-vendas"); } catch { /* fora de uma requisição */ }
}

/** O que a tarefa pedia foi feito (ex.: a visita foi agendada): conclui as tarefas abertas desse tipo, deste lead, da pessoa. */
export async function completeLeadTasks(tx: DbOrTx, userId: number, leadId: number, kind: string): Promise<void> {
  await tx.update(tasks).set({ doneAt: new Date() }).where(and(eq(tasks.userId, userId), eq(tasks.leadId, leadId), eq(tasks.kind, kind), isNull(tasks.doneAt)));
}

/** A cotação foi feita: conclui as tarefas de cotação abertas desta negociação e agenda a cobrança do retorno, ligada à negociação e à cotação. */
export async function onQuoteCreated(tx: DbOrTx, input: { userId: number; leadId: number; dealId: number; quoteId: number; days: number }): Promise<void> {
  await tx.update(tasks).set({ doneAt: new Date() }).where(and(eq(tasks.userId, input.userId), eq(tasks.dealId, input.dealId), eq(tasks.kind, "cotacao"), isNull(tasks.doneAt)));
  const [l] = await tx.select({ company: leads.company, tradeName: leads.tradeName }).from(leads).where(eq(leads.id, input.leadId));
  await tx.insert(tasks).values({ area: "vendas", userId: input.userId, leadId: input.leadId, dealId: input.dealId, quoteId: input.quoteId, kind: "negociacao", title: `Cobrar retorno da cotação: ${l?.tradeName || l?.company || "cliente"}`, dueAt: dueFromDays(input.days) });
}
