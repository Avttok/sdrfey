"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, phoneKeys } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { getCurrentUser, requireAdmin } from "@/modules/auth/guard";
import type { ActionResult } from "@/modules/leads/actions";
import { createPhoneKey, setDebugPin } from "./keys";

/** Gera uma chave nova do VocallPhone para quem está logado. Mostrada uma vez só. */
export async function createMyPhoneKeyAction(label: string): Promise<ActionResult & { key?: string }> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return { ok: false, message: "Entre de novo." };
  const n = (await db.select({ id: phoneKeys.id }).from(phoneKeys).where(and(eq(phoneKeys.userId, me.id), isNull(phoneKeys.revokedAt)))).length;
  if (n >= 5) return { ok: false, message: "Você já tem 5 chaves ativas. Revogue alguma antes." };
  const key = await createPhoneKey(me.id, label);
  await logAudit(db, { userId: me.id, entity: "user", action: "gerou uma chave do VocallPhone", field: label.trim().slice(0, 60) || undefined });
  revalidatePath("/conta");
  return { ok: true, message: "Chave gerada. Copie agora: ela não aparece de novo.", key };
}

export async function revokeMyPhoneKeyAction(id: number): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return { ok: false, message: "Entre de novo." };
  await db.update(phoneKeys).set({ revokedAt: new Date() }).where(and(eq(phoneKeys.id, id), eq(phoneKeys.userId, me.id)));
  await logAudit(db, { userId: me.id, entity: "user", action: "revogou uma chave do VocallPhone" });
  revalidatePath("/conta");
  return { ok: true, message: "Chave revogada." };
}

/** PIN do Debug do VocallPhone (só Adm). */
export async function saveDebugPinAction(pin: string): Promise<ActionResult> {
  const me = await requireAdmin();
  const p = pin.trim();
  if (!/^\d{4,12}$/.test(p)) return { ok: false, message: "O PIN tem de 4 a 12 números." };
  await setDebugPin(p, me.id);
  return { ok: true, message: "PIN salvo." };
}
