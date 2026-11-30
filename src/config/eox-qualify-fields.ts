/**
 * Quais campos do Atendimento o sistema ENVIA à EOX ao qualificar (Descrição, Resultado, Origem são obrigatórios na EOX e não saem;
 * os demais o Adm liga/desliga). Regra: ajuste da pessoa > ajuste do cargo > global > padrão. Puro (sem banco): usado no servidor e no navegador.
 */
export const QUAL_FIELDS = [
  { key: "summary", label: "Descrição do atendimento", locked: true },
  { key: "resultado", label: "Resultado", locked: true },
  { key: "origem_atendimento", label: "Origem do atendimento", locked: true },
  { key: "motivo", label: "Motivo do contato", locked: false },
  { key: "telefone", label: "Telefone da ligação", locked: false },
] as const;
export type QualFieldKey = (typeof QUAL_FIELDS)[number]["key"];

const LOCKED = QUAL_FIELDS.filter((f) => f.locked).map((f) => f.key as string);
const ALL = QUAL_FIELDS.map((f) => f.key as string);
/** O que já era enviado antes do controle existir: os 3 obrigatórios + Motivo. */
export const QUAL_DEFAULT: string[] = [...LOCKED, "motivo"];

export type QualRules = { global?: string[]; roles?: Record<string, string[]>; users?: Record<string, string[]> };
export const QUAL_RULES_KEY = "eox_qual_fields";

const clean = (v: unknown): string[] | undefined => (Array.isArray(v) ? ALL.filter((k) => v.includes(k)) : undefined);

/** Aceita só o que existe (o Adm pode ter mexido no JSON). Os obrigatórios entram sempre. */
export function parseQualRules(v: unknown): QualRules {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out: QualRules = {};
  const g = clean(o.global); if (g) out.global = withLocked(g);
  for (const [name, bucket] of [["roles", o.roles], ["users", o.users]] as const) {
    if (!bucket || typeof bucket !== "object") continue;
    const m: Record<string, string[]> = {};
    for (const [k, val] of Object.entries(bucket as Record<string, unknown>)) { const c = clean(val); if (c && /^[\w-]{1,40}$/.test(k)) m[k] = withLocked(c); }
    if (Object.keys(m).length) out[name] = m;
  }
  return out;
}
const withLocked = (l: string[]) => ALL.filter((k) => LOCKED.includes(k) || l.includes(k));

/** Campos enviados para esta pessoa. Vários cargos: vale a união dos cargos que têm ajuste. */
export function resolveQualFields(rules: QualRules, roles: readonly string[], userId: number): string[] {
  const mine = rules.users?.[String(userId)];
  if (mine) return mine;
  const byRole = roles.map((r) => rules.roles?.[r]).filter((x): x is string[] => !!x);
  if (byRole.length) return withLocked(byRole.flat());
  return rules.global ?? QUAL_DEFAULT;
}
