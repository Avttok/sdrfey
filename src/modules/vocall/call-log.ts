import { and, eq, sql } from "drizzle-orm";
import { callLog, db, leadChannels } from "@/db";

export type CallLogInput = { since: number; telefone: string; answered?: boolean; endedAt?: number | null; ringSec?: number | null; talkSec?: number | null; cause?: string | null };

/** Grava (ou completa) a linha da ligação de uma pessoa: única por pessoa + instante. Devolve o lead dono do número e se a linha é nova. NÃO é "use server". */
export async function upsertCallLog(userId: number, input: CallLogInput): Promise<{ leadId: number | null; inserted: boolean } | null> {
  const since = Math.floor(Number(input?.since));
  const digits = String(input?.telefone ?? "").replace(/\D/g, "");
  if (!Number.isFinite(since) || since < 1_600_000_000_000 || digits.length < 8) return null;
  const endedMs = input.endedAt ? Math.floor(Number(input.endedAt)) : null;
  const dur = endedMs && endedMs >= since ? Math.round((endedMs - since) / 1000) : null;
  const int = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(Math.round(Number(v)), 86_400) : null);
  const [ch] = await db.select({ leadId: leadChannels.leadId }).from(leadChannels).where(and(eq(leadChannels.kind, "phone"), sql`right(${leadChannels.value}, 8) = ${digits.slice(-8)}`)).limit(1);
  const rows = await db.insert(callLog).values({ userId, leadId: ch?.leadId ?? null, target: digits, startedMs: since, startedAt: new Date(since), answered: !!input.answered, ringSec: int(input.ringSec), talkSec: int(input.talkSec), durationSec: dur, endCause: input.cause ? String(input.cause).slice(0, 60) : null, endedAt: endedMs ? new Date(endedMs) : null })
    .onConflictDoUpdate({ target: [callLog.userId, callLog.startedMs], set: { answered: sql`${callLog.answered} or excluded.answered`, ringSec: sql`coalesce(excluded.ring_sec, ${callLog.ringSec})`, talkSec: sql`coalesce(excluded.talk_sec, ${callLog.talkSec})`, durationSec: sql`coalesce(excluded.duration_sec, ${callLog.durationSec})`, endCause: sql`coalesce(excluded.end_cause, ${callLog.endCause})`, endedAt: sql`coalesce(excluded.ended_at, ${callLog.endedAt})` } })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return { leadId: ch?.leadId ?? null, inserted: !!rows[0]?.inserted };
}
