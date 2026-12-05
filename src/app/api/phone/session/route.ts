import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { authPhone } from "@/modules/phone/keys";
import { signEnterTicket } from "@/modules/auth/token";

export const dynamic = "force-dynamic";

/** App VocallPhone (chave Bearer) → bilhete de 60 s para abrir o site já logado dentro do app. */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false }, { status: 401 });
  const [u] = await db.select({ v: users.sessionVersion, mustChange: users.mustChangePassword }).from(users).where(eq(users.id, a.userId)).limit(1);
  if (!u) return NextResponse.json({ ok: false }, { status: 401 });
  if (u.mustChange) return NextResponse.json({ ok: false, message: "Entre uma vez no site para trocar a senha provisória." }, { status: 403 });
  return NextResponse.json({ ok: true, ticket: await signEnterTicket(a.userId, u.v) }, { headers: { "Cache-Control": "no-store" } });
}
