"use client";

import { FlaskConical, Search } from "lucide-react";
import { useState } from "react";
import { Portal } from "@/components/portal";
import { useRun } from "@/components/use-run";
import { btnGhost, btnPrimary, inputCls, panelCls } from "@/components/ui";
import { DOMAINS, domainOf, PERMISSIONS, type PermissionDomain } from "@/config/permissions";
import { saveGlobalPermissionsAction } from "@/modules/admin/config";

type Glob = Record<string, "admin">;
const GROUPS = [
  { group: "Abas", title: "Abas e telas", hint: "Quando está em teste, a aba some do menu e a tela fica bloqueada para todos, menos para o Adm." },
  { group: "Funções", title: "Funções", hint: "Quando está em teste, a função deixa de funcionar para todos, menos para o Adm." },
] as const;

/**
 * Chave geral por recurso: Liberado (segue cargo e pessoa, em Permissões) ou Em teste (só o Adm).
 * Vale acima de cargo e de ajuste individual; é o jeito de esconder algo novo até conferir.
 */
export function FeatureSwitches({ initial }: { initial: Glob }) {
  const [g, setG] = useState<Glob>(initial);
  const [q, setQ] = useState("");
  const [dom, setDom] = useState<PermissionDomain | "all">("all");
  const { run, pending } = useRun();
  const dirty = JSON.stringify(Object.keys(g).sort()) !== JSON.stringify(Object.keys(initial).sort());
  const testing = Object.keys(g).length;
  const match = (p: { key: string; label: string }) => (!q.trim() || p.label.toLowerCase().includes(q.trim().toLowerCase())) && (dom === "all" || domainOf(p.key) === dom);
  const toggle = (key: string) => { const n = { ...g }; if (n[key]) delete n[key]; else n[key] = "admin"; setG(n); };
  const bulk = (keys: string[], test: boolean) => { const n = { ...g }; for (const k of keys) { if (test) n[k] = "admin"; else delete n[k]; } setG(n); };
  return (
    <div className="space-y-4 pb-20">
      <div className={`${panelCls} flex flex-wrap items-center gap-3 p-3`}>
        <label className="relative min-w-52 flex-1"><Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input className={`${inputCls} !pl-9`} placeholder="Buscar aba ou função…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" /></label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por área">
          {([{ key: "all", label: "Tudo" }, ...DOMAINS] as { key: PermissionDomain | "all"; label: string }[]).map((d) => (
            <button key={d.key} type="button" aria-pressed={dom === d.key} onClick={() => setDom(d.key)} className={`inline-flex h-9 items-center rounded-xl px-3.5 text-sm font-bold transition ${dom === d.key ? "bg-grad text-on-accent shadow" : "border-2 border-line text-muted hover:bg-sunk hover:text-ink"}`}>{d.label}</button>
          ))}
        </div>
        <p className="text-sm text-muted"><b className="text-ink">{testing}</b> em teste (só Adm)</p>
      </div>

      {GROUPS.map(({ group, title, hint }) => {
        const items = PERMISSIONS.filter((p) => p.group === group && match(p));
        if (!items.length) return null;
        return (
          <section key={group} className={`${panelCls} overflow-hidden`}>
            <header className="flex flex-wrap items-center gap-3 border-b border-line bg-sunk/60 px-4 py-3">
              <span className="grid size-9 place-items-center rounded-xl bg-grad-soft text-accent"><FlaskConical size={18} aria-hidden /></span>
              <div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">{title}</h2><p className="text-xs text-muted">{hint}</p></div>
              <button type="button" className={btnGhost + " !min-h-9 !px-3 !text-sm"} onClick={() => bulk(items.map((p) => p.key), false)}>Liberar todas</button>
              <button type="button" className={btnGhost + " !min-h-9 !px-3 !text-sm"} onClick={() => bulk(items.map((p) => p.key), true)}>Todas em teste</button>
            </header>
            <ul className="divide-y divide-line/60">
              {items.map((p) => {
                const test = !!g[p.key];
                return (
                  <li key={p.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                    <span className="min-w-52 flex-1 text-sm"><span className="block font-medium">{p.label}</span><span className="block text-xs text-muted">{domainOf(p.key)}{test ? " · só o Adm vê e usa" : " · segue cargo e pessoa"}</span></span>
                    <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${test ? "bg-warn/15 text-warn" : "bg-ok/15 text-ok"}`}>{test ? "Em teste" : "Liberado"}</span>
                    <button type="button" role="switch" aria-checked={!test} aria-label={`${p.label}: ${test ? "liberar para a equipe" : "colocar em teste (só Adm)"}`} onClick={() => toggle(p.key)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${!test ? "bg-grad" : "border border-line bg-sunk"}`}><span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${!test ? "left-[1.45rem]" : "left-0.5"}`} /></button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {dirty && (
        <Portal><div role="status" className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-[min(34rem,calc(100%-2rem))] items-center gap-3 rounded-2xl border border-accent bg-panel p-3 pl-4 shadow-2xl">
          <span className="flex-1 text-sm font-medium">Alterações ainda não salvas</span>
          <button type="button" className={btnGhost} disabled={pending} onClick={() => setG(initial)}>Descartar</button>
          <button type="button" className={btnPrimary} disabled={pending} onClick={() => run(() => saveGlobalPermissionsAction(g))}>Salvar</button>
        </div></Portal>
      )}
    </div>
  );
}
