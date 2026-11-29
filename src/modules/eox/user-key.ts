import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** A chave de acesso da EOX de cada pessoa fica criptografada (AES-256-GCM) com uma chave derivada do SESSION_SECRET. */
const k = () => createHash("sha256").update(`eox-key:${process.env.SESSION_SECRET || "chave-somente-para-desenvolvimento"}`).digest();

export function encryptKey(plain: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", k(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decryptKey(blob: string | null | undefined): string | null {
  if (!blob) return null;
  try {
    const [iv, tag, enc] = blob.split(".").map((x) => Buffer.from(x, "base64"));
    const d = createDecipheriv("aes-256-gcm", k(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch { return null; }
}
