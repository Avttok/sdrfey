import { headers } from "next/headers";
import { isPhoneApp } from "@/modules/phone/enter";
import { getSettings, SETTING_DEFAULTS } from "@/modules/settings/get";

type Settings = Record<keyof typeof SETTING_DEFAULTS, number>;

/** 0 navegador, 1 app, 2 os dois, 3 desativado → pode rodar aqui? */
export function whereOk(w: number, inApp: boolean): boolean { return w === 2 || (inApp ? w === 1 : w === 0); }
export function dialerBurnerHere(s: Pick<Settings, "dialer_where" | "burner_where">, inApp: boolean) { return { dialer: whereOk(s.dialer_where, inApp), burner: whereOk(s.burner_where, inApp) }; }

/** O discador / o Dial Burner do SITE podem rodar aqui? (Admin → Parâmetros). */
export async function dialerAllowedHere(kind: "dialer" | "burner" = "burner"): Promise<{ ok: boolean; inApp: boolean; off: boolean }> {
  const inApp = isPhoneApp((await headers()).get("user-agent"));
  const s = await getSettings();
  const w = kind === "dialer" ? s.dialer_where : s.burner_where;
  return { inApp, ok: whereOk(w, inApp), off: w === 3 };
}
