"use server";

import { and, eq, sql } from "drizzle-orm";
import { attendanceSessions, db, leads } from "@/db";
import { hasRole } from "@/config/roles";
import { logAudit } from "@/modules/audit/log";
import { requirePerm } from "@/modules/auth/guard";
import { eoxBaseUrl, eoxProfileUrl } from "@/modules/eox/sync";
import { claimNext, releaseExpiredLocks, skipLead } from "@/modules/leads/sorter";
import { claimInactive } from "@/modules/sales/shuffler";
import { getSettings } from "@/modules/settings/get";
import { burnPhones, type BurnPhone } from "./phones";

export type BurnArea = "sdr" | "vendas";
export type BurnLead = { id: number; area: BurnArea; company: string; tradeName: string | null; city: string | null; uf: string | null; contactName: string | null; roleTitle: string | null; eoxUrl: string | null; phones: BurnPhone[]; shuffleId: number | null };
export type BurnNext = { ok: true; lead: BurnLead } | { ok: false; message: string; empty?: boolean; busy?: boolean };

const asArea = (a: unknown): BurnArea => (a === "vendas" ? "vendas" : "sdr");

async function requireBurner(area: BurnArea) {
  if (area === "vendas") {
    const me = await requirePerm("tab.dial_burner_vendas");
    await requirePerm("tab.shuffler_vendas");
    if (!hasRole(me.roles, "seller")) throw new Error("Só vendedores trabalham os leads inativos.");
    return me;
  }
  const me = await requirePerm("tab.dial_burner");
  await requirePerm("tab.comecar");
  return me;
}

/**
 * Próximo lead do Dial Burner: o mesmo sorteio do Shuffler (respeita lista ativa, bloqueios, descanso e "já vi hoje"),
 * só que sem abrir o atendimento: a pessoa só entra no atendimento de verdade quando um contato atende.
 * Leads sem nenhum número válido são pulados na hora.
 */
export async function burnNextAction(areaIn: BurnArea): Promise<BurnNext> {
  const area = asArea(areaIn);
  let me;
  try { me = await requireBurner(area); } catch (e) { return { ok: false, message: e instanceof Error ? e.message : "Sem permissão." }; }
  try {
    for (let tries = 0; tries < 8; tries++) {
      let id: number | null = null; let shuffleId: number | null = null;
      if (area === "sdr") {
        await releaseExpiredLocks();
        // um lead que a pessoa já abriu para atender (passo do atendimento já começou) não é do Dial Burner
        const [mine] = await db.execute<{ id: number; started: boolean }>(sql`
          select l.id, exists (select 1 from attendance_sessions s where s.lead_id = l.id and s.user_id = ${me.id} and s.outcome is null and s.started_at is not null) as started
          from leads l where l.locked_by = ${me.id} limit 1`);
        if (mine?.started) return { ok: false, busy: true, message: "Você já tem um lead em atendimento. Termine o atendimento antes de começar o Dial Burner." };
        id = await claimNext(me.id);
      } else {
        const s = await claimInactive(me.id);
        if (s) { id = s.leadId; shuffleId = s.id; }
      }
      if (id == null) return { ok: false, empty: true, message: "Acabaram os leads disponíveis para você agora." };
      const [l] = await db.select().from(leads).where(eq(leads.id, id));
      if (!l) continue;
      const chans = await db.execute<{ value: string; label: string | null; person: string | null; wrong: boolean; check: boolean }>(sql`
        select c.value, c.label, p.name as person, c.wrong, c.check_number as "check" from lead_channels c left join lead_people p on p.id = c.person_id
        where c.lead_id = ${id} and c.kind = 'phone' order by c.id`);
      const phones = burnPhones(chans.map((c) => ({ value: c.value, label: c.label, person: c.person, wrong: !!c.wrong, check: !!c.check })), l.phones ?? []);
      if (!phones.length) {
        // sem número para ligar: sai do caminho (some só para esta pessoa) e tenta o próximo
        if (area === "sdr") await skipLead(me.id, id);
        else if (shuffleId != null) {
          await db.execute(sql`update seller_shuffles set outcome = 'skipped', done_at = now() where id = ${shuffleId} and user_id = ${me.id} and outcome is null`);
          await db.execute(sql`update leads set locked_by = null, locked_at = null where id = ${id} and locked_by = ${me.id}`);
        }
        continue;
      }
      const base = await eoxBaseUrl().catch(() => "");
      return { ok: true, lead: { id, area, company: l.company, tradeName: l.tradeName, city: l.city, uf: l.uf, contactName: l.contactName, roleTitle: l.roleTitle, eoxUrl: base ? eoxProfileUrl(base, l.eoxId, l.eoxCode) : null, phones, shuffleId } };
    }
    return { ok: false, empty: true, message: "Os próximos leads não têm telefone válido. Tente de novo em instantes." };
  } catch (e) {
    console.error(e);
    return { ok: false, message: "Não consegui sortear o próximo lead. Tente de novo." };
  }
}

/**
 * Nenhum número do lead atendeu: devolve o lead ao sorteio com o descanso de "sem contato" (o mesmo do Shuffler) e fecha a passagem.
 * No Vendas quem faz isso é `finishSalesShuffleAction` (sem contato), chamado direto pela tela.
 */
export async function burnMissAction(leadId: number): Promise<{ ok: boolean; message?: string }> {
  const me = await requireBurner("sdr").catch(() => null);
  if (!me || !Number.isInteger(leadId)) return { ok: false, message: "Pedido inválido." };
  const { sem_contato_days } = await getSettings();
  const r = await db.execute<{ id: number }>(sql`
    update leads set locked_by = null, locked_at = null, next_eligible_at = now() + make_interval(days => ${sem_contato_days}), updated_at = now()
    where id = ${leadId} and locked_by = ${me.id} returning id`);
  if (!r.length) return { ok: false, message: "Este lead não está mais com você." };
  await db.update(attendanceSessions).set({ outcome: "released" }).where(and(eq(attendanceSessions.userId, me.id), eq(attendanceSessions.leadId, leadId), sql`${attendanceSessions.outcome} is null`));
  await logAudit(db, { userId: me.id, leadId, entity: "session", action: "sem contato no Dial Burner", meta: { volta_em_dias: sem_contato_days } });
  return { ok: true };
}

/** Sair do Dial Burner (ou trocar de lead) sem penalidade: só solta o lead e fecha a passagem. */
export async function burnReleaseAction(leadId: number): Promise<{ ok: boolean }> {
  const me = await requireBurner("sdr").catch(() => null);
  if (!me || !Number.isInteger(leadId)) return { ok: false };
  await db.execute(sql`update leads set locked_by = null, locked_at = null where id = ${leadId} and locked_by = ${me.id}`);
  await db.update(attendanceSessions).set({ outcome: "released" }).where(and(eq(attendanceSessions.userId, me.id), eq(attendanceSessions.leadId, leadId), sql`${attendanceSessions.outcome} is null`));
  return { ok: true };
}

export type BurnEvent = "iniciou" | "atendeu" | "pulou" | "saiu" | "retomou";
const BURN_TEXT: Record<BurnEvent, string> = { iniciou: "começou o Dial Burner", atendeu: "contato atendeu no Dial Burner", pulou: "pulou o lead no Dial Burner", saiu: "saiu do Dial Burner", retomou: "retomou o Dial Burner depois do atendimento" };

/** Registra no histórico o que a pessoa faz no Dial Burner (começar, atendeu, pulou, saiu), com o resumo da rodada. */
export async function burnLogAction(areaIn: BurnArea, event: BurnEvent, leadId: number | null, meta?: Record<string, number | string>): Promise<void> {
  const area = asArea(areaIn);
  const me = await requireBurner(area).catch(() => null);
  if (!me || !(event in BURN_TEXT)) return;
  const clean: Record<string, number | string> = { area: area === "sdr" ? "Operador" : "Vendedor" };
  for (const [k, v] of Object.entries(meta ?? {}).slice(0, 12)) if (/^[\w]{1,24}$/.test(k) && (typeof v === "number" || typeof v === "string")) clean[k] = typeof v === "string" ? v.slice(0, 80) : v;
  await logAudit(db, { userId: me.id, leadId: Number.isInteger(leadId) ? leadId : null, entity: "session", action: BURN_TEXT[event], field: "Dial Burner", meta: clean });
}
