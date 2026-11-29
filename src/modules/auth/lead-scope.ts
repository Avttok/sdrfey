import { and, eq } from "drizzle-orm";
import { db, deals } from "@/db";
import { isSellerOnly } from "@/config/roles";
import { requireUser, type CurrentUser } from "./guard";

/**
 * Quem é só Vendedor enxerga apenas os leads em que tem negociação (as telas já filtram assim).
 * As ações de contato/pessoa/dado do lead conferem a mesma regra no servidor: não basta esconder na tela.
 */
export async function assertLeadScope(me: Pick<CurrentUser, "id" | "roles">, leadId: number): Promise<void> {
  if (!Number.isInteger(leadId)) throw new Error("Lead inválido.");
  if (!isSellerOnly(me.roles)) return;
  const [ok] = await db.select({ id: deals.id }).from(deals).where(and(eq(deals.leadId, leadId), eq(deals.sellerId, me.id))).limit(1);
  if (!ok) throw new Error("Sem permissão para este lead.");
}

/** `requireUser()` + a regra acima, para ações que recebem o id do lead. */
export async function requireLeadScope(leadId: number): Promise<CurrentUser> {
  const me = await requireUser();
  await assertLeadScope(me, leadId);
  return me;
}
