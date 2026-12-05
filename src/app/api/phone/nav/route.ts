import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { NAV } from "@/config/nav";
import { authPhone } from "@/modules/phone/keys";
import { phoneUserCtx } from "@/modules/phone/app";

export const dynamic = "force-dynamic";

/** Menu do site para a barra lateral do app: só o que a pessoa pode ver (mesmas permissões do site). Dial Burner fica de fora: o app tem o telefone próprio. */
export async function GET(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false }, { status: 401 });
  const ctx = await phoneUserCtx(a.userId);
  if (!ctx) return NextResponse.json({ ok: false }, { status: 401 });
  const [u] = await db.select({ name: users.name }).from(users).where(eq(users.id, a.userId));
  const items = NAV.filter((i) => (i.adminOnly ? ctx.isAdmin : !i.perm || ctx.permissions[i.perm]) && !i.href.startsWith("/dial-burner")).map((i) => ({ href: i.href, label: i.label, group: i.group ?? null }));
  return NextResponse.json({ ok: true, name: u?.name ?? a.name, admin: ctx.isAdmin, items }, { headers: { "Cache-Control": "no-store" } });
}
