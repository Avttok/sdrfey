"use client";

import { useState } from "react";
import { btnPrimary, panelCls } from "@/components/ui";
import { useRun } from "@/components/use-run";
import { QUAL_DEFAULT, QUAL_FIELDS, resolveQualFields, type QualRules } from "@/config/eox-qualify-fields";
import { ROLES, ROLE_META } from "@/config/roles";
import { saveQualFieldsAction } from "@/modules/eox/actions";

type Scope = "global" | "roles" | "users";

/** Admin → EOX → Conexão: quais campos seguem para a EOX ao qualificar. Pessoa > cargo > global > padrão. */
export function QualFieldsAdmin({ initial, people }: { initial: QualRules; people: { id: number; name: string }[] }) {
  const [rules, setRules] = useState<QualRules>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const { run, pending } = useRun();
  const dirty = JSON.stringify(rules) !== saved;
  const optional = QUAL_FIELDS.filter((f) => !f.locked);

  /** Lista atual de um alvo (ou a que ele herda, só para mostrar). */
  const own = (scope: Scope, key?: string) => (scope === "global" ? rules.global : rules[scope]?.[key!]);
  const inherited = (scope: Scope, key?: string) =>
    scope === "global" ? QUAL_DEFAULT
    : scope === "roles" ? resolveQualFields({ global: rules.global }, [], 0)
    : resolveQualFields({ global: rules.global, roles: rules.roles }, [], Number(key));

  const toggle = (scope: Scope, key: string | undefined, field: string) => {
    const base = own(scope, key) ?? inherited(scope, key);
    const next = base.includes(field) ? base.filter((f) => f !== field) : [...base, field];
    setRules((r) => scope === "global" ? { ...r, global: next } : { ...r, [scope]: { ...(r[scope] ?? {}), [key!]: next } });
  };
  const reset = (scope: Scope, key?: string) => setRules((r) => {
    if (scope === "global") { const { global: _g, ...rest } = r; void _g; return rest; }
    const m = { ...(r[scope] ?? {}) }; delete m[key!]; return { ...r, [scope]: m };
  });

  const row = (scope: Scope, key: string | undefined, label: string) => {
    const mine = own(scope, key), shown = mine ?? inherited(scope, key);
    return (
      <div key={`${scope}${key ?? ""}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-line bg-panel/60 px-3 py-2">
        <span className="min-w-36 flex-1 text-sm font-medium">{label}</span>
        {optional.map((f) => (
          <label key={f.key} className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={shown.includes(f.key)} onChange={() => toggle(scope, key, f.key)} /> {f.label}
          </label>
        ))}
        {mine ? <button type="button" className="text-xs text-accent underline" onClick={() => reset(scope, key)}>Voltar ao padrão</button> : <span className="text-xs text-muted">{scope === "global" ? "padrão" : "herdado"}</span>}
      </div>
    );
  };
  const [pick, setPick] = useState("");
  const withUser = Object.keys(rules.users ?? {});
  return (
    <div className={`${panelCls} mt-5 space-y-3 p-4`}>
      <div>
        <h3 className="text-sm font-semibold">Campos enviados na qualificação</h3>
        <p className="text-xs text-muted">Descrição, Resultado e Origem seguem sempre (a EOX exige). Aqui você liga ou desliga os opcionais. Vale para o formulário e para o “Não atendeu”. Ordem de prioridade: pessoa, depois cargo, depois global.</p>
      </div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Global</h4>
      {row("global", undefined, "Todos")}
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Por cargo</h4>
      {ROLES.map((r) => row("roles", r, ROLE_META[r].label))}
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Por pessoa</h4>
      {withUser.map((id) => row("users", id, people.find((p) => String(p.id) === id)?.name ?? `Pessoa ${id}`))}
      <select className="rounded-lg border border-line bg-panel px-2 py-1.5 text-sm" value={pick} onChange={(e) => { const v = e.target.value; setPick(""); if (v) setRules((r) => ({ ...r, users: { ...(r.users ?? {}), [v]: inherited("users", v) } })); }}>
        <option value="">+ Ajustar uma pessoa…</option>
        {people.filter((p) => !withUser.includes(String(p.id))).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <div><button type="button" className={btnPrimary} disabled={pending || !dirty} onClick={() => run(() => saveQualFieldsAction(rules), undefined, () => setSaved(JSON.stringify(rules)))}>Salvar campos</button></div>
    </div>
  );
}
