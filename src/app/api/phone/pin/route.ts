import { NextResponse } from "next/server";
import { db } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { authPhone, checkDebugPin, pinThrottle } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";
const no = (status: number, message: string) => NextResponse.json({ ok: false, message }, { status, headers: { "Cache-Control": "no-store" } });

/** O app pergunta se o PIN do Debug está certo. Só vale para a chave de um Adm. */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return no(401, "Chave inválida.");
  if (!a.isAdmin) return no(403, "O Debug é só do Adm.");
  if (pinThrottle(a.keyId)) return no(429, "Muitas tentativas. Espere 5 minutos.");
  const b = (await req.json().catch(() => ({}))) as { pin?: unknown };
  const pin = typeof b.pin === "string" ? b.pin.slice(0, 20) : "";
  const ok = pin.length >= 4 && (await checkDebugPin(pin));
  pinThrottle(a.keyId, ok);
  if (ok) await logAudit(db, { userId: a.userId, entity: "setting", action: "abriu o Debug do VocallPhone" });
  return ok ? NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }) : no(403, "PIN incorreto.");
}
