"use client";

import { useState } from "react";
import { btnGhost, btnPrimary, panelCls } from "@/components/ui";
import { useRun } from "@/components/use-run";
import { BLOCK_KINDS, type BlockRules, type Blocked } from "@/config/eox-qualify-fields";
import { ROLES, ROLE_META } from "@/config/roles";
import { qualOptionsAction, saveQualBlocksAction } from "@/modules/eox/actions";

type Lists = Record<"resultado" | "motivo" | "origem", { value: string; label: string }[]>;

/** Admin → EOX → Conexão: bloqueia valores de Resultado/Motivo/Origem (ex.: bloquear “Caixa postal” e deixar “Ocupado”). Pessoa > cargo > global. */
export function QualBlocksAdmin({ initial, people }: { initial: BlockRules; people: { id: number; name: string }[] }) {
  const [rules, setRules] = useState<BlockRules>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [lists, setLists] = useState<Lists | null>(null);
  const [err, setErr] = useState("");
  const [scope, setScope] = useState("global"); // global | roles:<cargo> | users:<id>
  const { run, pending } = useRun();
  const dirty = JSON.stringify(rules) !== saved;
  const [kind, id] = scope.split(":");
  const get = (): Blocked => (kind === "global" ? rules.global : kind === "roles" ? rules.roles?.[id] : rules.users?.[id]) ?? {};
  const set = (b: Blocked) => setRules((r) => kind === "global" ? { ...r, global: b } : { ...r, [kind]: { ...((r as Record<string, Record<string, Blocked>>)[kind] ?? {}), [id]: b } });
  const toggle = (k: "resultado" | "motivo" | "origem", v: string) => { const cur = get()[k] ?? []; set({ ...get(), [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }); };
  const load = async () => { setErr(""); const r = await qualOptionsAction(); if (r.ok && r.lists) setLists(r.lists); else setErr(r.message ?? "Não consegui ler as listas da EOX."); };
  const blockedNow = get();
  return (
    <div className={`${panelCls} mt-5 space-y-3 p-4`}>
      <div>
        <h3 className="text-sm font-semibold">Valores bloqueados na qualificação</h3>
        <p className="text-xs text-muted">Marque o que NÃO pode ser enviado. O item bloqueado some do formulário e o servidor recusa. O “Não atendeu” usa “Caixa postal”: se bloquear, ele para de funcionar para quem estiver nessa regra. Prioridade: pessoa, cargo, global.</p>
      </div>
      {!lists ? <div><button type="button" className={btnGhost} onClick={() => void load()}>Carregar opções da EOX</button>{err && <p role="alert" className="mt-2 text-xs text-danger">{err}</p>}</div> : (
        <>
          <select className="rounded-lg border border-line bg-panel px-2 py-1.5 text-sm" value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="global">Todos (global)</option>
            {ROLES.map((r) => <option key={r} value={`roles:${r}`}>Cargo: {ROLE_META[r].label}</option>)}
            {people.map((p) => <option key={p.id} value={`users:${p.id}`}>Pessoa: {p.name}</option>)}
          </select>
          {BLOCK_KINDS.map((k) => (
            <div key={k.key}>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{k.label}</h4>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {lists[k.key].map((p) => <label key={p.value} className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={(blockedNow[k.key] ?? []).includes(p.value)} onChange={() => toggle(k.key, p.value)} /> {p.label}</label>)}
              </div>
            </div>
          ))}
          <p className="text-xs text-muted">Marcado = bloqueado. Ajustar uma pessoa ou cargo substitui o que vem de cima para ela.</p>
        </>
      )}
      <div><button type="button" className={btnPrimary} disabled={pending || !dirty} onClick={() => run(() => saveQualBlocksAction(rules), undefined, () => setSaved(JSON.stringify(rules)))}>Salvar bloqueios</button></div>
    </div>
  );
}
