import { PERMISSIONS, type PermissionMap, type RoleOverrides } from "@/config/permissions";
import type { Role } from "@/config/roles";

/** Camada global do Adm: o que está em teste ("admin") some para todos os outros, valendo acima de cargo e ajuste individual. */
export type GlobalPerms = Record<string, "admin">;

/**
 * Calcula o que a pessoa pode. Ordem de decisão:
 * Adm → tudo; recurso em teste (global) → só o Adm; ajuste individual → ajuste do cargo feito pelo Adm → padrão do sistema.
 * Quem tem vários cargos recebe o que qualquer um deles libera (a menos que haja ajuste individual).
 */
export function resolvePermissions(roles: readonly Role[], personal: PermissionMap = {}, byRole: RoleOverrides = {}, global: GlobalPerms = {}): PermissionMap {
  const out: PermissionMap = {};
  const isAdmin = roles.includes("admin");
  for (const p of PERMISSIONS) {
    if (isAdmin) { out[p.key] = true; continue; }
    if (global[p.key] === "admin") { out[p.key] = false; continue; }
    if (p.key in personal) { out[p.key] = !!personal[p.key]; continue; }
    out[p.key] = roles.some((r) => (byRole[r] && p.key in byRole[r]! ? !!byRole[r]![p.key] : p.defaults.includes(r)));
  }
  return out;
}
