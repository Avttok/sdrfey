import { NextResponse } from "next/server";
import { leadByNumber, recordPhoneCall } from "@/modules/phone/app";
import { authPhone } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";

/** Uma ligação feita pelo app (ao encerrar): entra no total do painel e vira contato do lead, com resultado provisório. */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
  const r = await recordPhoneCall(a.userId, { since: Number(b.since), telefone: String(b.telefone ?? ""), answered: !!b.answered, endedAt: num(b.endedAt), ringSec: num(b.ringSec), sourceuuid: typeof b.sourceuuid === "string" ? b.sourceuuid : null, talkSec: num(b.talkSec), cause: typeof b.cause === "string" ? b.cause : null }, { skipTouch: !!b.skipTouch });
  const l = r.ok && r.leadId ? await leadByNumber(String(b.telefone ?? "")) : null;
  return NextResponse.json({ ok: r.ok, leadId: r.leadId, touchId: r.touchId, lead: l ? { id: l.id, name: l.tradeName || l.company, record: l.eoxId } : null }, { status: r.ok ? 200 : 400, headers: { "Cache-Control": "no-store" } });
}
