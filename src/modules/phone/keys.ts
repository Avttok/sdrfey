import "server-only";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db, phoneKeys, settings, users } from "@/db";
import { settingValue } from "@/modules/settings/get";
import { logAudit } from "@/modules/audit/log";

export const PIN_KEY = "phone_debug_pin";
const hashKey = (k: string) => createHash("sha256").update(`phone-key:${k}`).digest("hex");

/** Cria uma chave nova do VocallPhone. A chave só existe em texto aqui: no banco fica o hash. */
export async function createPhoneKey(userId: number, label?: string): Promise<string> {
  const key = `vp_${randomBytes(24).toString("hex")}`;
  await db.insert(phoneKeys).values({ userId, keyHash: hashKey(key), label: label?.trim().slice(0, 60) || null });
  return key;
}

export type PhoneAuth = { userId: number; name: string; isAdmin: boolean; keyId: number };

/** Confere o "Authorization: Bearer vp_…" do app. Chave revogada, de usuário inativo ou desconhecida = null. */
export async function authPhone(req: Request): Promise<PhoneAuth | null> {
  const m = /^Bearer\s+(vp_[0-9a-f]{48})$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  const [row] = await db
    .select({ id: phoneKeys.id, userId: phoneKeys.userId, last: phoneKeys.lastUsedAt, name: users.name, roles: users.roles, active: users.active })
    .from(phoneKeys).innerJoin(users, eq(users.id, phoneKeys.userId))
    .where(and(eq(phoneKeys.keyHash, hashKey(m[1].toLowerCase())), isNull(phoneKeys.revokedAt)));
  if (!row || !row.active) return null;
  if (!row.last || Date.now() - row.last.getTime() > 60_000) await db.update(phoneKeys).set({ lastUsedAt: new Date() }).where(eq(phoneKeys.id, row.id));
  return { userId: row.userId, name: row.name, isAdmin: row.roles.includes("admin"), keyId: row.id };
}

/** PIN do Debug: guardado com scrypt (sal próprio). */
export async function setDebugPin(pin: string, by: number): Promise<void> {
  const salt = randomUUID();
  const value = `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
  await db.insert(settings).values({ key: PIN_KEY, value, updatedBy: by }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date(), updatedBy: by } });
  await logAudit(db, { userId: by, entity: "setting", action: "mudou o PIN do Debug do VocallPhone" });
}

export async function checkDebugPin(pin: string): Promise<boolean> {
  const v = await settingValue<string>(PIN_KEY);
  if (typeof v !== "string" || !v.includes(":")) return false;
  const [salt, hash] = v.split(":");
  const a = Buffer.from(hash, "hex"), b = scryptSync(pin, salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

const tries = new Map<number, { n: number; until: number }>();
/** Sem segundo argumento: está travada? Com ok: registra o resultado (5 erros seguidos travam a chave por 5 minutos). */
export function pinThrottle(keyId: number, ok?: boolean): boolean {
  const t = tries.get(keyId);
  if (ok === undefined) return !!t && t.until > Date.now();
  if (ok) { tries.delete(keyId); return false; }
  const n = (t?.n ?? 0) + 1;
  tries.set(keyId, n >= 5 ? { n: 0, until: Date.now() + 300_000 } : { n, until: 0 });
  return n >= 5;
}
