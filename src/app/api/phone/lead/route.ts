import { and, desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { contactEvents, db, deals, leadChannels, leadPeople, leads, visits } from "@/db";
import { authPhone } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";

/** O app pergunta de quem é o número que está ligando. Devolve o essencial para a tela em ligação. */
export async function GET(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const raw = new URL(req.url).searchParams.get("number")?.replace(/\D/g, "") ?? "";
  const n = raw.length > 11 && raw.startsWith("55") ? raw.slice(2) : raw;
  if (n.length < 8) return NextResponse.json({ ok: true, lead: null });
  const [ch] = await db.select({ leadId: leadChannels.leadId }).from(leadChannels).where(inArray(leadChannels.value, [n, `55${n}`])).limit(1);
  if (!ch) return NextResponse.json({ ok: true, lead: null });
  const [l] = await db.select({ id: leads.id, company: leads.company, tradeName: leads.tradeName, contactName: leads.contactName, city: leads.city, uf: leads.uf, eoxId: leads.eoxId }).from(leads).where(eq(leads.id, ch.leadId));
  if (!l) return NextResponse.json({ ok: true, lead: null });
  const [last] = await db.select({ at: contactEvents.at, outcome: contactEvents.outcome, channel: contactEvents.channel }).from(contactEvents).where(eq(contactEvents.leadId, l.id)).orderBy(desc(contactEvents.at)).limit(1);
  // ?full=1: a ficha completa para a tela do app (contatos, endereço, observações e últimos contatos)
  let full: Record<string, unknown> | undefined;
  if (new URL(req.url).searchParams.get("full")) {
    const [d] = await db.select({ cnpj: leads.cnpj, roleTitle: leads.roleTitle, email: leads.email, address: leads.address, neighborhood: leads.neighborhood, zip: leads.zip, notes: leads.notes, site: leads.site, instagram: leads.instagram, status: leads.registrationStatus, eoxCode: leads.eoxCode }).from(leads).where(eq(leads.id, l.id));
    const chs = await db.select({ kind: leadChannels.kind, value: leadChannels.value, label: leadChannels.label, wrong: leadChannels.wrong }).from(leadChannels).where(eq(leadChannels.leadId, l.id)).limit(30);
    const evs = await db.select({ at: contactEvents.at, outcome: contactEvents.outcome, channel: contactEvents.channel }).from(contactEvents).where(eq(contactEvents.leadId, l.id)).orderBy(desc(contactEvents.at)).limit(6);
    // perfil completo: pessoas, visitas e negociações abertas/recentes (sem as de teste)
    const people = await db.select({ name: leadPeople.name, roleTitle: leadPeople.roleTitle, roleKind: leadPeople.roleKind, extension: leadPeople.extension }).from(leadPeople).where(eq(leadPeople.leadId, l.id)).limit(12);
    const vis = await db.select({ code: visits.code, date: visits.visitDate, rep: visits.repName, canceledAt: visits.canceledAt }).from(visits).where(eq(visits.leadId, l.id)).orderBy(desc(visits.id)).limit(5);
    const dls = await db.select({ stage: deals.stage, valueCents: deals.valueCents, nextActionAt: deals.nextActionAt, nextActionNote: deals.nextActionNote, quoteNumber: deals.quoteNumber }).from(deals).where(and(eq(deals.leadId, l.id), eq(deals.isTest, false))).orderBy(desc(deals.id)).limit(5);
    full = { ...d, channels: chs, events: evs, people, visits: vis, deals: dls };
  }
  return NextResponse.json({ ok: true, lead: { ...(full ? { full } : {}), id: l.id, company: l.company, tradeName: l.tradeName, contactName: l.contactName, city: l.city, uf: l.uf, record: l.eoxId, path: `/leads/${l.id}`, last: last ? { at: last.at, outcome: last.outcome, channel: last.channel } : null } }, { headers: { "Cache-Control": "no-store" } });
}
