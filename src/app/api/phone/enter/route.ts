import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { readEnterTicket } from "@/modules/auth/token";
import { setSessionCookie } from "@/modules/auth/guard";
import { safeTo } from "@/modules/phone/enter";

export const dynamic = "force-dynamic";

/** Troca o bilhete do app por cookie de sessão e vai para a página pedida. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const t = await readEnterTicket(u.searchParams.get("t") ?? "");
  const to = safeTo(u.searchParams.get("to"));
  if (!t) return NextResponse.redirect(new URL("/login", u.origin));
  const [row] = await db.select({ v: users.sessionVersion, active: users.active }).from(users).where(eq(users.id, t.uid)).limit(1);
  if (!row || !row.active || row.v !== t.v) return NextResponse.redirect(new URL("/login", u.origin));
  await setSessionCookie(t.uid, row.v, true);
  return NextResponse.redirect(new URL(to, u.origin), { headers: { "Cache-Control": "no-store" } });
}
