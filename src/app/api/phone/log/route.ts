import { NextResponse } from "next/server";
import { db } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { authPhone } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";

/** Esconde o que parece senha/chave antes de guardar (o app já mascara; isto é a segunda barreira). */
const mask = (s: string) => s.replace(/("?(?:senha|password|pass|key|chave|token|accessKey|authorization)"?\s*[:=]\s*)("[^"]*"|[^\s,}&]+)/gi, "$1***").replace(/vp_[0-9a-f]{48}/gi, "vp_***");

/** O app manda o registro de eventos (do Debug ou de erros). Vai para o Registro do Adm como "VocallPhone: …". */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { events?: unknown; note?: unknown };
  const events = (Array.isArray(b.events) ? b.events : []).slice(0, 200)
    .map((e) => (e && typeof e === "object" ? e as Record<string, unknown> : {}))
    .map((e) => ({ t: String(e.t ?? "").slice(0, 30), k: String(e.k ?? "").slice(0, 24), m: mask(String(e.m ?? "")).slice(0, 400) }))
    .filter((e) => e.k || e.m);
  if (!events.length) return NextResponse.json({ ok: false, message: "Nada para guardar." }, { status: 400 });
  const text = events.map((e) => `${e.t} ${e.k} ${e.m}`.trim()).join("\n").slice(0, 8000);
  await logAudit(db, { userId: a.userId, entity: "setting", action: `VocallPhone: ${events.length} evento(s)`, field: typeof b.note === "string" ? b.note.slice(0, 80) : undefined, newValue: text });
  return NextResponse.json({ ok: true, saved: events.length });
}
