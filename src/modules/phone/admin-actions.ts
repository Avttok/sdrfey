"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, phoneReleases } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { requireAdmin } from "@/modules/auth/guard";
import type { ActionResult } from "@/modules/leads/actions";

/** Liga/desliga uma versão: desligada, os apps deixam de baixá-la (volta para a anterior ativa). */
export async function setReleaseActiveAction(id: number, active: boolean): Promise<ActionResult> {
  const me = await requireAdmin();
  const [r] = await db.update(phoneReleases).set({ active }).where(eq(phoneReleases.id, id)).returning({ build: phoneReleases.build });
  if (!r) return { ok: false, message: "Versão não encontrada." };
  await logAudit(db, { userId: me.id, entity: "setting", action: active ? "ativou versão do app VocallPhone" : "desativou versão do app VocallPhone", field: `build ${r.build}` });
  revalidatePath("/admin/ligacoes");
  return { ok: true, message: active ? "Versão ativa." : "Versão desativada." };
}

export async function deleteReleaseAction(id: number): Promise<ActionResult> {
  const me = await requireAdmin();
  const [r] = await db.delete(phoneReleases).where(eq(phoneReleases.id, id)).returning({ build: phoneReleases.build });
  if (!r) return { ok: false, message: "Versão não encontrada." };
  await logAudit(db, { userId: me.id, entity: "setting", action: "apagou versão do app VocallPhone", field: `build ${r.build}` });
  revalidatePath("/admin/ligacoes");
  return { ok: true, message: "Versão apagada." };
}
