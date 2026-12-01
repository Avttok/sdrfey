import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { contactEvents, db, leadChannels, leads, phoneKeys, users } from "@/db";
import type { RoleOverrides } from "@/config/permissions";
import { resolvePermissions, type GlobalPerms } from "@/modules/permissions/resolve";
import { settingValue } from "@/modules/settings/get";
import type { EoxUserCtx } from "@/modules/eox/qualify-core";
import { upsertCallLog, type CallLogInput } from "@/modules/vocall/call-log";

/** Monta "quem está qualificando" a partir da chave do app (não há cookie aqui). */
export async function phoneUserCtx(userId: number): Promise<EoxUserCtx | null> {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u || !u.active) return null;
  const isAdmin = u.roles.includes("admin");
  const permissions = resolvePermissions(u.roles, u.permissions, ((await settingValue("role_permissions")) ?? {}) as RoleOverrides, ((await settingValue("permission_global")) ?? {}) as GlobalPerms);
  const real = u.roles.filter((r) => r !== "admin");
  return { id: u.id, shownRoles: real.length ? real : u.roles, isAdmin, permissions: permissions as Record<string, boolean>, mustChangePassword: u.mustChangePassword };
}

/** Lead dono de um telefone (últimos 8 dígitos). */
export async function leadByNumber(raw: string) {
  const n = String(raw ?? "").replace(/\D/g, "");
  const d = n.length > 11 && n.startsWith("55") ? n.slice(2) : n;
  if (d.length < 8) return null;
  const [ch] = await db.select({ leadId: leadChannels.leadId }).from(leadChannels).where(and(eq(leadChannels.kind, "phone"), sql`right(${leadChannels.value}, 8) = ${d.slice(-8)}`)).limit(1);
  if (!ch) return null;
  const [l] = await db.select({ id: leads.id, company: leads.company, tradeName: leads.tradeName, contactName: leads.contactName, city: leads.city, uf: leads.uf, eoxId: leads.eoxId, isTest: leads.isTest }).from(leads).where(eq(leads.id, ch.leadId));
  return l ?? null;
}

/** Resultado provisório de uma ligação encerrada (igual ao do discador do site: nada se perde nas métricas até alguém qualificar). */
export function provisionalOutcome(answered: boolean, talkSec: number | null): "atendeu" | "caixa_postal" | "nao_atendeu" {
  if (!answered) return "nao_atendeu";
  return (talkSec ?? 0) >= 20 ? "atendeu" : "caixa_postal";
}

/** Uma ligação feita pelo app do computador: entra no total de ligações e, havendo lead, vira um contato com resultado provisório (a qualificação corrige o MESMO contato). */
export async function recordPhoneCall(userId: number, input: CallLogInput, opts: { skipTouch?: boolean } = {}): Promise<{ ok: boolean; leadId: number | null; touchId: number | null }> {
  const r = await upsertCallLog(userId, input);
  if (!r) return { ok: false, leadId: null, touchId: null };
  let touchId: number | null = null;
  if (r.leadId && r.inserted && input.endedAt && !opts.skipTouch) {
    const [lead] = await db.select({ isTest: leads.isTest }).from(leads).where(eq(leads.id, r.leadId));
    const target = String(input.telefone).replace(/\D/g, "");
    const [row] = await db.insert(contactEvents).values({ leadId: r.leadId, userId, channel: "call", target, outcome: provisionalOutcome(!!input.answered, input.talkSec ?? null), durationSec: input.talkSec ?? null, ringSec: input.ringSec ?? null, note: "App VocallPhone", isTest: lead?.isTest ?? false, at: new Date(Math.floor(Number(input.since))), resolvedAt: new Date() }).returning({ id: contactEvents.id });
    touchId = row.id;
  }
  return { ok: true, leadId: r.leadId, touchId };
}

/** O app se apresenta (versão, sistema…): o Adm vê quem está com qual build. */
export async function savePing(keyId: number, p: { build?: unknown; version?: unknown; info?: unknown }): Promise<void> {
  const build = Number.isInteger(p.build) ? Number(p.build) : null;
  const version = typeof p.version === "string" ? p.version.slice(0, 40) : null;
  const info = p.info && typeof p.info === "object" ? Object.fromEntries(Object.entries(p.info as Record<string, unknown>).slice(0, 20).map(([k, v]) => [k.slice(0, 30), String(v ?? "").slice(0, 120)])) : null;
  await db.update(phoneKeys).set({ lastBuild: build, lastVersion: version, lastInfo: info, lastUsedAt: new Date() }).where(eq(phoneKeys.id, keyId));
}
