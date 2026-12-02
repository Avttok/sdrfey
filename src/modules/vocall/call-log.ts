import { and, eq, sql } from "drizzle-orm";
import { callLog, db, leadChannels } from "@/db";

export type CallLogInput = { since: number; telefone: string; answered?: boolean; endedAt?: number | null; ringSec?: number | null; talkSec?: number | null; cause?: string | null; sourceuuid?: string | null };

/** Grava (ou completa) a linha da ligação de uma pessoa: única por pessoa + instante. Devolve o lead dono do número e se a linha é nova. NÃO é "use server". */
export async function upsertCallLog(userId: number, input: CallLogInput): Promise<{ leadId: number | null; inserted: boolean } | null> {
  const since = Math.floor(Number(input?.since));
  const digits = String(input?.telefone ?? "").replace(/\D/g, "");
  if (!Number.isFinite(since) || since < 1_600_000_000_000 || digits.length < 8) return null;
  const endedMs = input.endedAt ? Math.floor(Number(input.endedAt)) : null;
  const dur = endedMs && endedMs >= since ? Math.round((endedMs - since) / 1000) : null;
  const int = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(Math.round(Number(v)), 86_400) : null);
  const [ch] = await db.select({ leadId: leadChannels.leadId }).from(leadChannels).where(and(eq(leadChannels.kind, "phone"), sql`right(${leadChannels.value}, 8) = ${digits.slice(-8)}`)).limit(1);
  const sid = /^[\w-]{1,80}$/.test(String(input.sourceuuid ?? "").trim()) ? String(input.sourceuuid).trim() : null;
  // o site e o app do computador veem a MESMA chamada (mesmo ramal) e a registram com instantes um pouco diferentes: junta numa linha só
  const [near] = await db.select().from(callLog).where(and(eq(callLog.userId, userId), eq(callLog.target, digits), sql`${callLog.startedMs} <> ${since}`, sql`abs(${callLog.startedMs} - ${since}) <= 25000`)).limit(1);
  if (near) {
    await db.update(callLog).set({
      answered: near.answered || !!input.answered,
      ringSec: near.ringSec ?? int(input.ringSec),
      talkSec: Math.max(near.talkSec ?? 0, int(input.talkSec) ?? 0) || null,
      durationSec: near.durationSec ?? dur,
      endCause: near.endCause ?? (input.cause ? String(input.cause).slice(0, 60) : null),
      endedAt: near.endedAt ?? (endedMs ? new Date(endedMs) : null),
      sourceUuid: near.sourceUuid ?? sid,
    }).where(eq(callLog.id, near.id));
    return { leadId: ch?.leadId ?? null, inserted: false };
  }
  const rows = await db.insert(callLog).values({ userId, leadId: ch?.leadId ?? null, target: digits, startedMs: since, startedAt: new Date(since), answered: !!input.answered, ringSec: int(input.ringSec), talkSec: int(input.talkSec), durationSec: dur, endCause: input.cause ? String(input.cause).slice(0, 60) : null, endedAt: endedMs ? new Date(endedMs) : null, sourceUuid: sid })
    .onConflictDoUpdate({ target: [callLog.userId, callLog.startedMs], set: { answered: sql`${callLog.answered} or excluded.answered`, ringSec: sql`coalesce(excluded.ring_sec, ${callLog.ringSec})`, talkSec: sql`coalesce(excluded.talk_sec, ${callLog.talkSec})`, durationSec: sql`coalesce(excluded.duration_sec, ${callLog.durationSec})`, endCause: sql`coalesce(excluded.end_cause, ${callLog.endCause})`, endedAt: sql`coalesce(excluded.ended_at, ${callLog.endedAt})`, sourceUuid: sql`coalesce(excluded.source_uuid, ${callLog.sourceUuid})` } })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return { leadId: ch?.leadId ?? null, inserted: !!rows[0]?.inserted };
}

/** Marca a ligação como qualificada (pelo sourceuuid, ou pelo número: a mais recente ainda para fazer, de até 6 h). */
export async function markCallQualified(userId: number, sourceuuid: string | null | undefined, telefone: string | null | undefined): Promise<void> {
  try {
    const sid = String(sourceuuid ?? "").trim();
    const d = String(telefone ?? "").replace(/\D/g, "");
    if (/^[\w-]{1,80}$/.test(sid)) {
      const r = await db.update(callLog).set({ qualifiedAt: new Date() }).where(and(eq(callLog.userId, userId), eq(callLog.sourceUuid, sid))).returning({ id: callLog.id });
      if (r.length) return;
    }
    if (d.length >= 8) {
      const [c] = await db.select({ id: callLog.id }).from(callLog).where(and(eq(callLog.userId, userId), sql`right(${callLog.target}, 8) = ${d.slice(-8)}`, sql`${callLog.qualifiedAt} is null`, sql`${callLog.startedAt} > now() - interval '6 hours'`)).orderBy(sql`${callLog.startedMs} desc`).limit(1);
      if (c) await db.update(callLog).set({ qualifiedAt: new Date() }).where(eq(callLog.id, c.id));
    }
  } catch { /* só marca; nunca derruba a qualificação */ }
}
