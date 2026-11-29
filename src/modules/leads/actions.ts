"use server";

import { syncContactTags } from "@/modules/tags/contact-tags";
import { and, eq, sql } from "drizzle-orm";
import { getSettings } from "@/modules/settings/get";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, leadChannels, leads, presence } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { requirePerm, requireUser } from "@/modules/auth/guard";
import { requireLeadScope } from "@/modules/auth/lead-scope";
import { refreshInfo } from "@/modules/enrich/refresh";
import { addChannel, discardLead, markStarted, resetLead, saveAttendance, type SaveInput } from "./attend";
import { attendLead, claimNext, releaseExpiredLocks, releaseLead, skipLead, touchLock, UserError } from "./sorter";

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };

/** Transforma erros de regra em mensagem amigável; erros inesperados viram mensagem genérica (e vão para o log do servidor). */
async function guard(fn: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await fn()) ?? { ok: true };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, message: e.message };
    // redirect() do Next lança um erro especial que precisa seguir adiante
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    console.error(e);
    return { ok: false, message: "Algo deu errado. Tente de novo; se repetir, avise o Adm." };
  }
}

/** "Shuffler": sorteia o próximo lead (ou volta ao que já está em mãos). */
export async function startAction() {
  const me = await requirePerm("tab.comecar");
  await claimNext(me.id);
  revalidatePath("/atender"); // limpa a tela "Bora?" guardada no navegador, senão o redirect para a mesma página não troca de etapa
  redirect("/atender");
}

/** "ATENDER" em um lead específico (aba Leads ou Histórico): mesmo fluxo do sorteio. */
export async function attendAction(leadId: number): Promise<ActionResult> {
  const me = await requirePerm("tab.comecar");
  return guard(async () => {
    await attendLead(me.id, leadId);
    revalidatePath("/atender");
    redirect("/atender");
  });
}

export async function skipAction(leadId: number): Promise<ActionResult> {
  const me = await requirePerm("tab.comecar");
  return guard(async () => {
    await skipLead(me.id, leadId);
    revalidatePath("/atender");
  });
}

export async function releaseAction(leadId: number): Promise<ActionResult> {
  const me = await requirePerm("tab.comecar");
  return guard(async () => {
    await releaseLead(me.id, leadId);
    revalidatePath("/atender"); // sem isto o redirect para a mesma página não troca a tela: o lead largado continuava aparecendo
    redirect("/atender");
  });
}

export async function saveAction(input: SaveInput): Promise<ActionResult> {
  const me = await requirePerm("tab.comecar");
  return guard(async () => {
    await saveAttendance(me.id, input);
    revalidatePath("/atender");
    return { ok: true, message: "Atendimento salvo." };
  });
}

export async function discardAction(leadId: number, reason: string): Promise<ActionResult> {
  const me = await requirePerm("tab.comecar");
  return guard(async () => {
    await discardLead(me.id, leadId, reason);
    revalidatePath("/atender");
    return { ok: true, message: "Lead descartado." };
  });
}

export async function resetLeadAction(leadId: number): Promise<ActionResult> {
  const me = await requireUser();
  return guard(async () => {
    await resetLead(me.id, leadId);
    revalidatePath("/atender");
    revalidatePath("/leads");
    return { ok: true, message: "Lead resetado: tags, observação e interações apagadas." };
  });
}

export async function startedAction(leadId: number): Promise<void> {
  const me = await requireUser();
  await markStarted(me.id, leadId);
}

export async function addChannelAction(leadId: number, kind: "phone" | "email", value: string): Promise<ActionResult> {
  const me = await requireLeadScope(leadId);
  return guard(async () => {
    const added = await addChannel(me.id, leadId, kind, value);
    revalidatePath("/atender");
    return { ok: true, message: added ? "Adicionado ao lead." : "Esse contato já existe neste lead." };
  });
}

export async function markWrongAction(leadId: number, channelId: number, wrong: boolean): Promise<ActionResult> {
  const me = await requireLeadScope(leadId);
  return guard(async () => {
    const [c] = await db.select().from(leadChannels).where(and(eq(leadChannels.id, channelId), eq(leadChannels.leadId, leadId)));
    if (!c) throw new UserError("Contato não encontrado.");
    await db.update(leadChannels).set(wrong ? { wrong } : { wrong, accountant: false }).where(eq(leadChannels.id, channelId));
    await syncContactTags(db, leadId, me.id);
    await logAudit(db, { userId: me.id, leadId, entity: "lead", action: wrong ? "marcou contato como errado" : "desmarcou contato errado", field: c.kind === "phone" ? "Telefones" : "E-mails", oldValue: wrong ? "ok" : "errado", newValue: wrong ? "errado" : "ok", meta: { contato: c.value } });
    revalidatePath("/atender");
  });
}

/** "Conferir número": marca (ou desmarca) um número para revisar, sem invalidar. */
export async function markCheckAction(leadId: number, channelId: number, check: boolean): Promise<ActionResult> {
  const me = await requireLeadScope(leadId);
  return guard(async () => {
    const [c] = await db.select().from(leadChannels).where(and(eq(leadChannels.id, channelId), eq(leadChannels.leadId, leadId)));
    if (!c) throw new UserError("Contato não encontrado.");
    await db.update(leadChannels).set({ check }).where(eq(leadChannels.id, channelId));
    await logAudit(db, { userId: me.id, leadId, entity: "lead", action: check ? "marcou número para conferir" : "desmarcou número para conferir", field: "Telefones", oldValue: check ? "ok" : "conferir", newValue: check ? "conferir" : "ok" });
    revalidatePath("/atender");
  });
}

/** Corrige o valor de um telefone/e-mail já salvo (ex.: digitou errado). */
export async function editChannelAction(leadId: number, channelId: number, raw: string): Promise<ActionResult> {
  const me = await requireLeadScope(leadId);
  return guard(async () => {
    const [c] = await db.select().from(leadChannels).where(and(eq(leadChannels.id, channelId), eq(leadChannels.leadId, leadId)));
    if (!c) throw new UserError("Contato não encontrado.");
    const value = c.kind === "phone" ? raw.replace(/\D/g, "") : raw.trim().toLowerCase();
    if (c.kind === "phone" && (value.length < 10 || value.length > 13)) throw new UserError("Telefone inválido: use DDD + número.");
    if (c.kind === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) throw new UserError("E-mail inválido.");
    if (value === c.value) return;
    const [dup] = await db.select({ id: leadChannels.id }).from(leadChannels).where(and(eq(leadChannels.leadId, leadId), eq(leadChannels.kind, c.kind), eq(leadChannels.value, value)));
    if (dup) throw new UserError("Este contato já existe neste lead.");
    await db.update(leadChannels).set({ value, wrong: false, noWhatsapp: false, check: false }).where(eq(leadChannels.id, channelId));
    await logAudit(db, { userId: me.id, leadId, entity: "lead", action: "corrigiu contato", field: c.kind === "phone" ? "Telefones" : "E-mails", oldValue: c.value, newValue: value });
    revalidatePath("/atender");
  });
}

/** Link da conversa no ChatPro para um número (vazio apaga). */
export async function setChatLinkAction(leadId: number, channelId: number, link: string): Promise<ActionResult> {
  const me = await requireLeadScope(leadId);
  return guard(async () => {
    const v = link.trim();
    if (v && !/^https:\/\/app\.chatpro\.com\.br\/chat\/[0-9a-f-]{8,}$/i.test(v)) throw new UserError("Link do ChatPro inválido. Ex.: https://app.chatpro.com.br/chat/df4b86a6-459e-48ff-9388-728cdfc846cf");
    const [c] = await db.select().from(leadChannels).where(and(eq(leadChannels.id, channelId), eq(leadChannels.leadId, leadId)));
    if (!c) throw new UserError("Contato não encontrado.");
    if ((c.chatLink ?? "") === v) return;
    await db.update(leadChannels).set({ chatLink: v || null }).where(eq(leadChannels.id, channelId));
    await logAudit(db, { userId: me.id, leadId, entity: "lead", action: v ? "salvou link do ChatPro" : "apagou link do ChatPro", field: "WhatsApp", oldValue: c.chatLink, newValue: v || null });
  });
}

export async function removeChannelAction(leadId: number, channelId: number): Promise<ActionResult> {
  const me = await requireLeadScope(leadId);
  return guard(async () => {
    const [c] = await db.select().from(leadChannels).where(and(eq(leadChannels.id, channelId), eq(leadChannels.leadId, leadId)));
    if (!c) throw new UserError("Contato não encontrado.");
    await db.delete(leadChannels).where(eq(leadChannels.id, channelId));
    await logAudit(db, { userId: me.id, leadId, entity: "lead", action: "removeu contato", field: c.kind === "phone" ? "Telefones" : "E-mails", oldValue: c.value, newValue: null });
    revalidatePath("/atender");
  });
}

export async function refreshInfoAction(leadId: number): Promise<ActionResult> {
  const me = await requireLeadScope(leadId);
  if (!me.permissions["tab.comecar"] && !me.permissions["tab.leads"]) return { ok: false, message: "Sem permissão." };
  return guard(async () => {
    const r = await refreshInfo(leadId, me.id);
    revalidatePath("/atender");
    revalidatePath(`/leads/${leadId}`);
    return r.ok ? { ok: true, message: r.message } : { ok: false, message: r.message };
  });
}

/** Batimento: mantém o lead preso a quem está atendendo e mostra a pessoa como online. */
/** `active` = a pessoa mexeu na tela desde o último batimento. Só atividade real renova o prazo do lead
 *  (aba aberta e parada não segura o lead). Devolve false quando o lead não está mais com você. */
export async function heartbeatAction(leadId: number | null, activity: string, active = true): Promise<boolean> {
  const me = await requireUser();
  let held = true;
  if (leadId) {
    const [l] = await db.execute<{ mine: boolean; fresh: boolean }>(sql`select (locked_by = ${me.id}) as mine, (locked_at >= now() - make_interval(mins => ${(await getSettings()).lock_minutes})) as fresh from leads where id = ${leadId}`);
    if (!l?.mine) held = false;
    else if (!l.fresh) { await releaseExpiredLocks(); held = false; }
    else if (active) await touchLock(me.id, leadId);
  }
  await db
    .insert(presence)
    .values({ userId: me.id, activity, leadId, lastSeenAt: new Date() })
    .onConflictDoUpdate({ target: presence.userId, set: { activity, leadId, lastSeenAt: new Date() } });
  return held;
}

/** Modo teste: o Adm atende leads falsos, sem tocar nas métricas reais. */
export async function startTestAction() {
  const me = await requireUser();
  if (!me.isAdmin) redirect("/painel");
  await claimNext(me.id, { test: true });
  redirect("/atender");
}

/** Grava (ou limpa) o endereço usado na busca do mapa deste lead. Não mexe no endereço oficial do cadastro. */
export async function setMapQueryAction(leadId: number, query: string | null): Promise<ActionResult> {
  const me = await requireLeadScope(leadId);
  return guard(async () => {
    const q = (query ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || null;
    const [b] = await db.select({ q: leads.mapQuery }).from(leads).where(eq(leads.id, leadId));
    if (!b) return { ok: false, message: "Lead não encontrado." };
    await db.update(leads).set({ mapQuery: q, updatedAt: new Date() }).where(eq(leads.id, leadId));
    await logAudit(db, { userId: me.id, leadId, entity: "lead", action: q ? "definiu endereço do mapa" : "voltou ao endereço do cadastro no mapa", field: "Endereço do mapa", oldValue: b.q, newValue: q });
    revalidatePath(`/leads/${leadId}`);
    revalidatePath("/atender");
    return { ok: true, message: q ? "Endereço do mapa salvo neste lead." : "Voltou ao endereço do cadastro." };
  });
}
