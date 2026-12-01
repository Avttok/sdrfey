import { NextResponse } from "next/server";
import { savePing } from "@/modules/phone/app";
import { authPhone } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";

/** O app avisa que está aberto (a cada poucos minutos): versão, build e dados do computador. */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { build?: unknown; version?: unknown; info?: unknown };
  await savePing(a.keyId, b);
  return NextResponse.json({ ok: true, user: a.name, admin: a.isAdmin }, { headers: { "Cache-Control": "no-store" } });
}
