import "server-only";
import { and, desc, eq, gte } from "drizzle-orm";
import { contactEvents, db, phoneQualifications } from "@/db";
import { touchOutcomeFor } from "@/config/eox-atendimento";
import { logAudit } from "@/modules/audit/log";
import { saveAtendimentoFor, eoxSessionFor, type EoxUserCtx, type SaveAtendimentoInput } from "@/modules/eox/qualify-core";
import { leadByNumber } from "@/modules/phone/app";

type Result = { ok: boolean; message?: string; id?: string; qualId: number };

/** Roda (ou repete) uma tentativa: grava o pedido, fala com a EOX, guarda a resposta e anota no Registro. Nada some em silêncio. */
async function run(qualId: number, userId: number, me: EoxUserCtx | null, input: SaveAtendimentoInput, touchId: number | null, resultadoRaw: string): Promise<Result> {
  await db.update(phoneQualifications).set({ status: "enviando", error: null, updatedAt: new Date() }).where(eq(phoneQualifications.id, qualId));
  let r: { ok: boolean; message?: string; id?: string };
  const t0 = Date.now();
  try { r = await saveAtendimentoFor(input, eoxSessionFor, me); } catch (e) { r = { ok: false, message: `Erro inesperado: ${e instanceof Error ? e.message : String(e)}` }; }
  const [row] = await db.select({ attempts: phoneQualifications.attempts }).from(phoneQualifications).where(eq(phoneQualifications.id, qualId));
  await db.update(phoneQualifications).set({ status: r.ok ? "ok" : "falhou", error: r.ok ? null : (r.message ?? "A EOX não salvou.").slice(0, 1000), attempts: (row?.attempts ?? 0) + 1, updatedAt: new Date() }).where(eq(phoneQualifications.id, qualId));
  if (r.ok && touchId) {
    const out = touchOutcomeFor(resultadoRaw);
    if (out) await db.update(contactEvents).set({ outcome: out as never, resolvedAt: new Date() }).where(and(eq(contactEvents.id, touchId), eq(contactEvents.userId, userId)));
  }
  await logAudit(db, { userId, entity: "setting", action: `VocallPhone: qualificação ${r.ok ? "salva na EOX" : "FALHOU"}`, field: `#${qualId} ${input.record}`, newValue: JSON.stringify({ via: input.via, resultado: input.resultado, motivo: input.motivo, origem: input.origem, summary: input.summary, telefone: input.telefone, sourceuuid: input.sourceuuid || null, ms: Date.now() - t0, resposta: r }).slice(0, 4000) });
  return { ...r, qualId };
}

/** Nova qualificação (vinda do app ou do site). */
export async function qualify(userId: number, me: EoxUserCtx | null, via: "app" | "site", body: { record?: string; telefone?: string; sourceuuid?: string; resultado: string; motivo?: string; origem?: string; summary: string; description?: string; touchId?: number | null }): Promise<Result> {
  let record = String(body.record ?? "").replace(/\D/g, "");
  const lead = body.telefone ? await leadByNumber(body.telefone) : null;
  if (!record && lead?.eoxId) record = String(lead.eoxId);
  const input: SaveAtendimentoInput = { via, record, sourceuuid: body.sourceuuid ?? "", telefone: body.telefone || undefined, resultado: body.resultado, motivo: body.motivo || undefined, summary: body.summary, description: body.description || undefined, origem: body.origem || undefined };
  const [q] = await db.insert(phoneQualifications).values({ userId, leadId: lead?.id ?? null, touchId: body.touchId ?? null, target: body.telefone ?? null, record, payload: input as unknown as Record<string, unknown>, via }).returning({ id: phoneQualifications.id });
  return run(q.id, userId, me, input, body.touchId ?? null, body.resultado);
}

/** Tenta de novo uma qualificação que falhou (só a própria pessoa). */
export async function retryQualification(userId: number, me: EoxUserCtx | null, qualId: number): Promise<Result> {
  const [q] = await db.select().from(phoneQualifications).where(and(eq(phoneQualifications.id, qualId), eq(phoneQualifications.userId, userId)));
  if (!q) return { ok: false, message: "Tentativa não encontrada.", qualId };
  if (q.status === "ok") return { ok: true, message: "Já estava salva.", qualId };
  const input = q.payload as unknown as SaveAtendimentoInput;
  return run(q.id, userId, me, input, q.touchId, input.resultado);
}

export async function recentQualifications(userId: number, minutes = 120) {
  return db.select({ id: phoneQualifications.id, target: phoneQualifications.target, status: phoneQualifications.status, error: phoneQualifications.error, attempts: phoneQualifications.attempts, at: phoneQualifications.createdAt, payload: phoneQualifications.payload })
    .from(phoneQualifications).where(and(eq(phoneQualifications.userId, userId), gte(phoneQualifications.createdAt, new Date(Date.now() - minutes * 60_000)))).orderBy(desc(phoneQualifications.createdAt)).limit(10);
}
