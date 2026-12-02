import { and, desc, eq, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { callLog, contactEvents, db, leads } from "@/db";
import { getCurrentUser } from "@/modules/auth/guard";
import { readLive } from "@/modules/phone/live";
import { qualify, recentQualifications, retryQualification } from "@/modules/phone/qualifications";

export const dynamic = "force-dynamic";

/** Ligações recentes feitas pelo app VocallPhone desta pessoa (para o site mostrar "ligação no app" com Abrir lead / Qualificar). */
export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ ok: false }, { status: 401 });
  if (new URL(req.url).searchParams.get("live")) return NextResponse.json({ ok: true, live: await readLive(me.id) }, { headers: { "Cache-Control": "no-store" } });
  const since = new Date(Date.now() - 6 * 3_600_000);
  const rows = await db
    .select({ sid: callLog.sourceUuid, qAt: callLog.qualifiedAt, id: callLog.id, startedMs: callLog.startedMs, target: callLog.target, answered: callLog.answered, talkSec: callLog.talkSec, ringSec: callLog.ringSec, endedAt: callLog.endedAt, leadId: callLog.leadId, company: leads.company, tradeName: leads.tradeName, eoxId: leads.eoxId })
    .from(callLog)
    .leftJoin(leads, eq(leads.id, callLog.leadId))
    .where(and(eq(callLog.userId, me.id), gte(callLog.startedAt, since)))
    .orderBy(desc(callLog.startedMs))
    .limit(12);
  const calls = [];
  for (const r of rows) {
    let outcome: string | null = null;
    if (r.leadId) {
      const [t] = await db.select({ o: contactEvents.outcome }).from(contactEvents).where(and(eq(contactEvents.leadId, r.leadId), eq(contactEvents.userId, me.id), eq(contactEvents.channel, "call"))).orderBy(desc(contactEvents.id)).limit(1);
      outcome = t?.o ?? null;
    }
    calls.push({ sourceuuid: r.sid, qualified: !!r.qAt, id: r.id, at: r.startedMs, telefone: r.target, answered: r.answered, talkSec: r.talkSec, ended: !!r.endedAt, leadId: r.leadId, name: r.tradeName || r.company || null, record: r.eoxId, outcome });
  }
  const quals = (await recentQualifications(me.id, 120)).map((q) => ({ id: q.id, target: q.target, status: q.status, error: q.error, attempts: q.attempts, at: q.at, resultado: String((q.payload as Record<string, unknown>).resultado ?? "") }));
  return NextResponse.json({ ok: true, calls, quals }, { headers: { "Cache-Control": "no-store" } });
}

/** {retryId}: repete uma qualificação que falhou. {callId, resultado, motivo, origem, summary}: qualifica uma ligação do app pelo site (o servidor guarda e tenta). */
export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ ok: false }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (v: unknown, n = 200) => (typeof v === "string" ? v.slice(0, n) : "");
  const ctx = { id: me.id, shownRoles: (me.roles.filter((r) => r !== "admin").length ? me.roles.filter((r) => r !== "admin") : me.roles) as readonly string[], isAdmin: me.isAdmin, permissions: me.permissions as Record<string, boolean>, mustChangePassword: me.mustChangePassword };
  if (Number.isInteger(b.retryId)) return NextResponse.json(await retryQualification(me.id, ctx, Number(b.retryId)));
  const [c] = await db.select({ sid: callLog.sourceUuid, target: callLog.target, leadId: callLog.leadId, eoxId: leads.eoxId }).from(callLog).leftJoin(leads, eq(leads.id, callLog.leadId)).where(and(eq(callLog.id, Number(b.callId)), eq(callLog.userId, me.id)));
  if (!c) return NextResponse.json({ ok: false, message: "Ligação não encontrada." }, { status: 404 });
  const [t] = c.leadId ? await db.select({ id: contactEvents.id }).from(contactEvents).where(and(eq(contactEvents.leadId, c.leadId), eq(contactEvents.userId, me.id), eq(contactEvents.channel, "call"))).orderBy(desc(contactEvents.id)).limit(1) : [];
  const r = await qualify(me.id, ctx, "site", { sourceuuid: s(b.sourceuuid, 80) || c.sid || "", record: c.eoxId ?? "", telefone: c.target, resultado: s(b.resultado), motivo: s(b.motivo), origem: s(b.origem, 80), summary: s(b.summary), description: s(b.description, 2000), touchId: t?.id ?? null });
  return NextResponse.json(r);
}
