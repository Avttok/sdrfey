import { and, desc, eq, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { callLog, contactEvents, db, leads } from "@/db";
import { touchOutcomeFor } from "@/config/eox-atendimento";
import { getCurrentUser } from "@/modules/auth/guard";

export const dynamic = "force-dynamic";

/** Ligações recentes feitas pelo app VocallPhone desta pessoa (para o site mostrar "ligação no app" com Abrir lead / Qualificar). */
export async function GET() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ ok: false }, { status: 401 });
  const since = new Date(Date.now() - 30 * 60_000);
  const rows = await db
    .select({ id: callLog.id, startedMs: callLog.startedMs, target: callLog.target, answered: callLog.answered, talkSec: callLog.talkSec, ringSec: callLog.ringSec, endedAt: callLog.endedAt, leadId: callLog.leadId, company: leads.company, tradeName: leads.tradeName, eoxId: leads.eoxId })
    .from(callLog)
    .leftJoin(leads, eq(leads.id, callLog.leadId))
    .where(and(eq(callLog.userId, me.id), gte(callLog.startedAt, since)))
    .orderBy(desc(callLog.startedMs))
    .limit(5);
  const calls = [];
  for (const r of rows) {
    let outcome: string | null = null;
    if (r.leadId) {
      const [t] = await db.select({ o: contactEvents.outcome }).from(contactEvents).where(and(eq(contactEvents.leadId, r.leadId), eq(contactEvents.userId, me.id), eq(contactEvents.channel, "call"))).orderBy(desc(contactEvents.id)).limit(1);
      outcome = t?.o ?? null;
    }
    calls.push({ id: r.id, at: r.startedMs, telefone: r.target, answered: r.answered, talkSec: r.talkSec, ended: !!r.endedAt, leadId: r.leadId, name: r.tradeName || r.company || null, record: r.eoxId, outcome });
  }
  return NextResponse.json({ ok: true, calls }, { headers: { "Cache-Control": "no-store" } });
}

/** O Atendimento foi salvo na EOX pelo site: acerta o resultado do contato provisório da ligação do app. */
export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ ok: false }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { callId?: unknown; resultado?: unknown };
  const out = typeof b.resultado === "string" ? touchOutcomeFor(b.resultado) : null;
  const [c] = await db.select({ leadId: callLog.leadId }).from(callLog).where(and(eq(callLog.id, Number(b.callId)), eq(callLog.userId, me.id)));
  if (!c?.leadId || !out) return NextResponse.json({ ok: false });
  const [t] = await db.select({ id: contactEvents.id }).from(contactEvents).where(and(eq(contactEvents.leadId, c.leadId), eq(contactEvents.userId, me.id), eq(contactEvents.channel, "call"))).orderBy(desc(contactEvents.id)).limit(1);
  if (t) await db.update(contactEvents).set({ outcome: out as never, resolvedAt: new Date() }).where(eq(contactEvents.id, t.id));
  return NextResponse.json({ ok: true });
}
