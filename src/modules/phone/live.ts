import "server-only";
import { eq } from "drizzle-orm";
import { db, settings } from "@/db";
import { leadByNumber } from "@/modules/phone/app";

export type LiveState = { state: "chamando" | "ativa" | "fim"; telefone: string; since: number; answeredAt: number | null; at: number; leadId?: number | null; name?: string | null; record?: string | null };
const key = (userId: number) => `phone_live_${userId}`;

/** O app avisa o estado da ligação em andamento (chamando, atendida, fim). Fica numa linha por pessoa. */
export async function saveLive(userId: number, b: { state?: unknown; telefone?: unknown; since?: unknown; answeredAt?: unknown }) {
  const state = b.state === "ativa" || b.state === "fim" ? b.state : "chamando";
  const telefone = String(b.telefone ?? "").replace(/\D/g, "").slice(0, 20);
  const since = Number(b.since) || Date.now();
  const answeredAt = Number(b.answeredAt) || null;
  const lead = telefone.length >= 8 ? await leadByNumber(telefone).catch(() => null) : null;
  const v: LiveState = { state, telefone, since, answeredAt, at: Date.now(), leadId: lead?.id ?? null, name: lead ? lead.tradeName || lead.company : null, record: lead?.eoxId ?? null };
  await db.insert(settings).values({ key: key(userId), value: v }).onConflictDoUpdate({ target: settings.key, set: { value: v, updatedAt: new Date() } });
  return v;
}

/** Ligação em andamento no app (some sozinha 3 min depois do último aviso). */
export async function readLive(userId: number): Promise<LiveState | null> {
  const [r] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, key(userId)));
  const v = r?.value as LiveState | undefined;
  if (!v || v.state === "fim" || Date.now() - v.at > 180_000) return null;
  return v;
}
