import { eq, and } from "drizzle-orm";
import { NextResponse } from "next/server";
import { contactEvents, db } from "@/db";
import { touchOutcomeFor } from "@/config/eox-atendimento";
import { atendimentoOptionsFor, eoxSessionFor, saveAtendimentoFor } from "@/modules/eox/qualify-core";
import { leadByNumber, phoneUserCtx } from "@/modules/phone/app";
import { authPhone } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const H = { "Cache-Control": "no-store" };

/** Listas (Resultado, Motivo, Origem) que a EOX oferece a esta pessoa, já sem o que o Adm bloqueou. */
export async function GET(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const me = await phoneUserCtx(a.userId);
  const o = await atendimentoOptionsFor(await eoxSessionFor(me));
  const number = new URL(req.url).searchParams.get("number");
  // ?warm=1: só confirma que a EOX está respondendo (antes de ligar/qualificar), sem listas
  if (new URL(req.url).searchParams.get("warm")) return NextResponse.json({ ok: o.ok, message: o.message, noKey: o.noKey, off: o.off }, { headers: H });
  const lead = number ? await leadByNumber(number) : null;
  return NextResponse.json({ ...o, lead: lead ? { id: lead.id, name: lead.tradeName || lead.company, record: lead.eoxId } : null }, { headers: H });
}

/** Qualifica a ligação na EOX em nome de quem ligou (acesso pessoal guardado em Minha conta) e acerta o resultado do contato. */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (v: unknown, n = 200) => (typeof v === "string" ? v.slice(0, n) : "");
  const me = await phoneUserCtx(a.userId);
  let record = s(b.record, 30).replace(/\D/g, "");
  if (!record && b.telefone) record = String((await leadByNumber(s(b.telefone, 30)))?.eoxId ?? "");
  const r = await saveAtendimentoFor({ via: "app", record, sourceuuid: s(b.sourceuuid, 80), telefone: s(b.telefone, 20).replace(/\D/g, "") || undefined, resultado: s(b.resultado), motivo: s(b.motivo) || undefined, summary: s(b.summary), description: s(b.description, 2000) || undefined, origem: s(b.origem, 80) || undefined }, eoxSessionFor, me);
  if (r.ok && Number.isInteger(b.touchId)) {
    const out = touchOutcomeFor(s(b.resultado));
    if (out) await db.update(contactEvents).set({ outcome: out, resolvedAt: new Date() }).where(and(eq(contactEvents.id, Number(b.touchId)), eq(contactEvents.userId, a.userId)));
  }
  return NextResponse.json(r, { status: r.ok ? 200 : 422, headers: H });
}
