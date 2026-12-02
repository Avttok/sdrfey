import { NextResponse } from "next/server";
import { authPhone } from "@/modules/phone/keys";
import { saveLive } from "@/modules/phone/live";

export const dynamic = "force-dynamic";

/** O app avisa o estado da ligação (chamando / atendida / fim) para o site mostrar junto. */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const v = await saveLive(a.userId, b);
  return NextResponse.json({ ok: true, name: v.name ?? null }, { headers: { "Cache-Control": "no-store" } });
}
