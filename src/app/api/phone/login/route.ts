import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, phoneKeys, users } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { verifyPassword } from "@/modules/auth/password";
import { createPhoneKey } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 10;
// Hash falso para gastar o mesmo tempo quando o usuário não existe.
const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8.1p3m4ZxQ5eQy9o9ZfF0v2p0n8Q6u";

/**
 * Entrar no SDR Fey pelo app VocallPhone (opcional): usuário + senha do site viram uma chave `vp_…` deste computador.
 * A senha não é guardada; usa o mesmo bloqueio por tentativas do login do site. A chave anterior do mesmo computador é revogada.
 */
export async function POST(req: Request) {
  const p = z
    .object({ username: z.string().trim().toLowerCase().min(1).max(80), password: z.string().min(1).max(200), computer: z.string().trim().max(40).optional() })
    .safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ ok: false, message: "Informe usuário e senha do SDR Fey." }, { status: 400 });

  const [user] = await db.select().from(users).where(eq(users.username, p.data.username)).limit(1);
  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return NextResponse.json({ ok: false, message: `Muitas tentativas. Tente de novo em ${mins} min.` }, { status: 429 });
  }
  const valid = await verifyPassword(p.data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.active || !valid) {
    if (user) {
      const attempts = user.failedAttempts + 1;
      const lock = attempts >= MAX_ATTEMPTS;
      await db.update(users).set({ failedAttempts: lock ? 0 : attempts, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null }).where(eq(users.id, user.id));
    }
    return NextResponse.json({ ok: false, message: "Usuário ou senha incorretos." }, { status: 401 });
  }
  if (user.mustChangePassword) return NextResponse.json({ ok: false, message: "Entre uma vez no site para trocar a senha provisória e tente de novo." }, { status: 403 });

  await db.update(users).set({ failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, user.id));
  const label = `App · ${p.data.computer || "computador"}`.slice(0, 60);
  await db.update(phoneKeys).set({ revokedAt: new Date() }).where(and(eq(phoneKeys.userId, user.id), eq(phoneKeys.label, label), isNull(phoneKeys.revokedAt)));
  const key = await createPhoneKey(user.id, label);
  await logAudit(db, { userId: user.id, entity: "user", action: `entrou no app VocallPhone (${label})` });
  return NextResponse.json({ ok: true, key, user: user.name, admin: user.roles.includes("admin") }, { headers: { "Cache-Control": "no-store" } });
}
