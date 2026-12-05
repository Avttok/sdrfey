import { NextResponse } from "next/server";

/** Redireciona por caminho relativo: o cookie vale para o endereço que o app usou, não para o que o servidor imagina ser o dele. */
const go = (to: string) => new NextResponse(null, { status: 307, headers: { Location: to, "Cache-Control": "no-store" } });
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
  if (!t) return go("/login");
  const [row] = await db.select({ v: users.sessionVersion, active: users.active }).from(users).where(eq(users.id, t.uid)).limit(1);
  if (!row || !row.active || row.v !== t.v) return go("/login");
  await setSessionCookie(t.uid, row.v, true);
  return go(to);
}
