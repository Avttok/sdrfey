import { NextResponse } from "next/server";
import { atendimentoOptionsFor, eoxSessionFor } from "@/modules/eox/qualify-core";
import { qualify, recentQualifications, retryQualification } from "@/modules/phone/qualifications";
import { leadByNumber, phoneUserCtx } from "@/modules/phone/app";
import { authPhone } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const H = { "Cache-Control": "no-store" };

/** Listas (Resultado, Motivo, Origem) que a EOX oferece a esta pessoa, já sem o que o Adm bloqueou. */
export async function GET(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  // ?attempts=1: as tentativas de qualificação recentes desta pessoa (o app mostra o estado de cada uma)
  if (new URL(req.url).searchParams.get("attempts")) return NextResponse.json({ ok: true, items: await recentQualifications(a.userId) }, { headers: H });
  const me = await phoneUserCtx(a.userId);
  const o = await atendimentoOptionsFor(await eoxSessionFor(me));
  const number = new URL(req.url).searchParams.get("number");
  // ?warm=1: só confirma que a EOX está respondendo (antes de ligar/qualificar), sem listas
  if (new URL(req.url).searchParams.get("warm")) return NextResponse.json({ ok: o.ok, message: o.message, noKey: o.noKey, off: o.off }, { headers: H });
  const lead = number ? await leadByNumber(number) : null;
  return NextResponse.json({ ...o, lead: lead ? { id: lead.id, name: lead.tradeName || lead.company, record: lead.eoxId } : null }, { headers: H });
}

/** Qualifica a ligação na EOX em nome de quem ligou (acesso pessoal guardado em Minha conta). Toda tentativa fica guardada (phone_qualifications) e no Registro; {retryId} repete uma que falhou. */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (v: unknown, n = 200) => (typeof v === "string" ? v.slice(0, n) : "");
  const me = await phoneUserCtx(a.userId);
  if (Number.isInteger(b.retryId)) {
    const r = await retryQualification(a.userId, me, Number(b.retryId));
    return NextResponse.json(r, { status: r.ok ? 200 : 422, headers: H });
  }
  const r = await qualify(a.userId, me, "app", { record: s(b.record, 30), telefone: s(b.telefone, 20).replace(/\D/g, ""), sourceuuid: s(b.sourceuuid, 80), resultado: s(b.resultado), motivo: s(b.motivo), origem: s(b.origem, 80), summary: s(b.summary), description: s(b.description, 2000), touchId: Number.isInteger(b.touchId) ? Number(b.touchId) : null });
  return NextResponse.json(r, { status: r.ok ? 200 : 422, headers: H });
}
