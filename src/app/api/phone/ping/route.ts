import { NextResponse } from "next/server";
import { savePing } from "@/modules/phone/app";
import { authPhone } from "@/modules/phone/keys";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { resolveAccent } from "@/config/theme";
import { getSettings } from "@/modules/settings/get";

export const dynamic = "force-dynamic";

/** O app avisa que está aberto (a cada poucos minutos): versão, build e dados do computador. */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { build?: unknown; version?: unknown; info?: unknown };
  await savePing(a.keyId, b);
  // cor escolhida pela pessoa no site (o modo claro/noturno fica só no navegador, o servidor não sabe)
  const [u] = await db.select({ accent: users.accent, roles: users.roles }).from(users).where(eq(users.id, a.userId));
  const t = u ? resolveAccent(u.accent, u.roles) : null;
  const cfg = await getSettings();
  return NextResponse.json({ ok: true, user: a.name, admin: a.isAdmin, audio: { echo: cfg.audio_echo, noise: cfg.audio_noise, agc: cfg.audio_agc, userVolume: cfg.audio_user_volume, userFilters: cfg.audio_user_filters, userRing: cfg.phone_user_ring, userAuto: cfg.phone_user_auto }, dialerWhere: cfg.dialer_where, theme: t ? { key: t.key, hex: t.hex, hex2: t.hex2, onAccent: t.onAccent } : null }, { headers: { "Cache-Control": "no-store" } });
}
