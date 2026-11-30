import "server-only";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { missingSetup, type SetupItem } from "@/config/dialer-setup";
import { eoxBaseUrl } from "@/modules/eox/sync";
import { settingValue } from "@/modules/settings/get";
import { parseVocall, VOCALL_KEY } from "./config";

/** O que falta para a pessoa usar o discador/Dial Burner. [] = pronto; null = discador desligado ou sem permissão (nada a configurar). */
export async function dialerMissing(userId: number, canDial: boolean): Promise<SetupItem[] | null> {
  if (!canDial) return null;
  const vocall = parseVocall(await settingValue(VOCALL_KEY));
  if (!vocall.on || !vocall.host) return null;
  const [[me], base] = await Promise.all([
    db.select({ a: users.vocallAgentId, r: users.vocallRamal, eu: users.eoxUsername, ek: users.eoxKeyEnc }).from(users).where(eq(users.id, userId)),
    eoxBaseUrl().catch(() => ""),
  ]);
  return missingSetup({ agent: !!me?.a, ramal: !!me?.r, eox: !!me?.eu && !!me?.ek, eoxNeeded: !!base });
}
