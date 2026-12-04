import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, leads, tasks } from "@/db";
import { TASK_KEYS, TASK_KINDS, dueFromDays, type TaskKind } from "@/config/tasks";
import { logAudit } from "@/modules/audit/log";
import { authPhone } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";

/** Tarefas dentro do app VocallPhone: as abertas do lead (ou as de hoje/atrasadas, sem lead), criar e concluir. Só as da própria pessoa. */
export async function GET(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const leadId = Number(new URL(req.url).searchParams.get("leadId")) || null;
  const rows = await db.select({ id: tasks.id, kind: tasks.kind, title: tasks.title, note: tasks.note, dueAt: tasks.dueAt, leadId: tasks.leadId, company: leads.company, tradeName: leads.tradeName })
    .from(tasks).leftJoin(leads, eq(leads.id, tasks.leadId))
    .where(and(eq(tasks.userId, a.userId), isNull(tasks.doneAt), leadId ? eq(tasks.leadId, leadId) : sql`${tasks.dueAt} < now() + interval '1 day'`))
    .orderBy(sql`${tasks.dueAt} asc nulls last`, asc(tasks.id)).limit(60);
  return NextResponse.json({
    ok: true, kinds: TASK_KEYS.map((k) => ({ key: k, label: TASK_KINDS[k].label })),
    tasks: rows.map((r) => ({ id: r.id, kind: r.kind, kindLabel: TASK_KINDS[r.kind as TaskKind]?.short ?? r.kind, title: r.title, note: r.note, dueAt: r.dueAt?.toISOString() ?? null, overdue: !!r.dueAt && r.dueAt.getTime() < Date.now(), leadId: r.leadId, lead: r.leadId ? (r.tradeName || r.company) : null })),
  }, { headers: { "Cache-Control": "no-store" } });
}

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), leadId: z.number().int().nullable().optional(), kind: z.enum(TASK_KEYS as [string, ...string[]]), title: z.string().trim().min(2).max(120), days: z.number().int().min(0).max(365).default(1), note: z.string().trim().max(300).nullish() }),
  z.object({ action: z.literal("done"), id: z.number().int(), done: z.boolean().default(true) }),
]);

export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ ok: false, message: "Confira os campos." }, { status: 400 });
  const d = p.data;
  if (d.action === "done") {
    const r = await db.update(tasks).set({ doneAt: d.done ? new Date() : null }).where(and(eq(tasks.id, d.id), eq(tasks.userId, a.userId))).returning({ id: tasks.id });
    if (r.length) await logAudit(db, { userId: a.userId, entity: "task", action: d.done ? "concluiu tarefa" : "reabriu tarefa", field: null, newValue: null, meta: { tarefa: d.id, via: "app" } });
    return NextResponse.json({ ok: r.length > 0, message: r.length ? undefined : "Tarefa não encontrada." });
  }
  let leadId: number | null = d.leadId ?? null;
  if (leadId != null) { const [l] = await db.select({ id: leads.id }).from(leads).where(eq(leads.id, leadId)); if (!l) leadId = null; }
  await db.insert(tasks).values({ area: "sdr", userId: a.userId, leadId, kind: d.kind, title: d.title, note: d.note || null, dueAt: dueFromDays(d.days) });
  await logAudit(db, { userId: a.userId, leadId, entity: "task", action: "criou tarefa", field: d.kind, newValue: d.title, meta: { via: "app" } });
  return NextResponse.json({ ok: true });
}
