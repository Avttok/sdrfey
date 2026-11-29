import { eq } from "drizzle-orm";
import { leadChannels } from "@/db";
import type { DbOrTx } from "@/modules/audit/log";
import { TAG } from "@/config/tags";
import { setLeadTags } from "./apply";

/** Tags de situação que nascem dos contatos marcados como inválidos (ninguém marca na mão). */
export const CONTACT_TAGS = ["telefone_errado", "email_errado", "dados_errados", TAG.contabilidade] as const;

/** Quais dessas tags o lead deve ter, olhando só os contatos (puro, testável). */
export function deriveContactTags(channels: { kind: string; wrong: boolean; accountant: boolean }[]): string[] {
  const out: string[] = [];
  if (channels.some((c) => c.kind === "phone" && c.wrong && !c.accountant)) out.push("telefone_errado");
  if (channels.some((c) => c.kind === "email" && c.wrong && !c.accountant)) out.push("email_errado");
  if (channels.length > 0 && channels.every((c) => c.wrong)) out.push("dados_errados");
  if (channels.some((c) => c.accountant)) out.push(TAG.contabilidade);
  return out;
}

/** Acerta as tags automáticas de contato do lead conforme o estado atual dos contatos. */
export async function syncContactTags(db: DbOrTx, leadId: number, userId: number | null): Promise<void> {
  const rows = await db.select({ kind: leadChannels.kind, wrong: leadChannels.wrong, accountant: leadChannels.accountant }).from(leadChannels).where(eq(leadChannels.leadId, leadId));
  const want = new Set(deriveContactTags(rows));
  const g = TAG.group.situacao;
  await setLeadTags(db, {
    leadId,
    userId,
    source: "auto",
    countHits: false,
    reason: "Contatos do lead",
    add: CONTACT_TAGS.filter((k) => want.has(k)).map((key) => ({ group: g, key })),
    remove: CONTACT_TAGS.filter((k) => !want.has(k)).map((key) => ({ group: g, key })),
  });
}
