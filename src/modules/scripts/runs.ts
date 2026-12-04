"use server";

import { requireUser } from "@/modules/auth/guard";
import { saveScriptRunFor, type ScriptRunInput } from "./run-core";

export type { ScriptRunInput };

/** Guarda (ou atualiza) o andamento do roteiro de uma ligação. Chamado enquanto a conversa acontece e ao terminar. */
export async function saveScriptRunAction(leadId: number, input: ScriptRunInput, areaRaw?: string): Promise<{ ok: boolean }> {
  const me = await requireUser();
  return saveScriptRunFor(me.id, leadId, input, areaRaw);
}
