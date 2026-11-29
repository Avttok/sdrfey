import { eq, or, type SQL } from "drizzle-orm";
import { users } from "@/db";

/** Contas com "Aparece nas métricas" desligado só aparecem para o admin (e para a própria pessoa). Use em listas de usuários. */
export function visibleUsers(me: { id: number; roles: string[] }): SQL | undefined {
  return me.roles.includes("admin") ? undefined : or(eq(users.inMetrics, true), eq(users.id, me.id));
}

/**
 * Telas de métricas (Metas, Painel, Vendas): quem está com "Não aparecer nas métricas" some para os demais.
 * O Adm com a visão "tudo" ligada vê absolutamente todos; com a visão "como usuário" (sem o cargo admin ativo), vale a regra comum.
 */
export function metricUsers(me: { id: number; roles?: string[] }): SQL | undefined {
  if (me.roles?.includes("admin")) return undefined;
  return or(eq(users.inMetrics, true), eq(users.id, me.id));
}
