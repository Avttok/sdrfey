import { headers } from "next/headers";
import { isPhoneApp } from "@/modules/phone/enter";
import { getSettings } from "@/modules/settings/get";

/** O discador/Dial Burner do SITE podem rodar aqui? (Admin → Parâmetros → dialer_where: 0 navegador, 1 app, 2 os dois). */
export async function dialerAllowedHere(): Promise<{ ok: boolean; inApp: boolean }> {
  const inApp = isPhoneApp((await headers()).get("user-agent"));
  const w = (await getSettings()).dialer_where;
  return { inApp, ok: inApp ? w !== 0 : w !== 1 };
}
