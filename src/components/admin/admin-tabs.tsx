"use client";

import { useState, type ReactNode } from "react";
import { Headset, MonitorSmartphone, Settings2, type LucideIcon } from "lucide-react";

/** Ícones por nome: a página (servidor) não pode passar componentes para o cliente. */
const ICONS: Record<string, LucideIcon> = { settings: Settings2, headset: Headset, app: MonitorSmartphone };
export type AdminTab = { key: string; label: string; icon: keyof typeof ICONS; content: ReactNode };

/** Abas das telas do Adm (mesmo visual da tela da EOX). Só a aba aberta é montada; a escolha fica no endereço (?aba=). */
export function AdminTabs({ tabs, initial }: { tabs: AdminTab[]; initial?: string }) {
  const [tab, setTabState] = useState(tabs.some((t) => t.key === initial) ? (initial as string) : tabs[0].key);
  const setTab = (k: string) => { setTabState(k); try { const u = new URL(window.location.href); u.searchParams.set("aba", k); window.history.replaceState(null, "", u); } catch { /* sem histórico */ } };
  const cur = tabs.find((t) => t.key === tab) ?? tabs[0];
  return (
    <div className="space-y-4">
      <nav aria-label="Seções" className="flex flex-wrap gap-1.5 rounded-2xl border border-line bg-panel p-1.5">
        {tabs.map(({ key, label, icon }) => { const Icon = ICONS[icon]; return (
          <button key={key} type="button" aria-current={cur.key === key ? "page" : undefined} onClick={() => setTab(key)} className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition ${cur.key === key ? "bg-grad text-on-accent shadow" : "text-muted hover:bg-sunk hover:text-ink"}`}><Icon size={16} aria-hidden />{label}</button>
        ); })}
      </nav>
      {cur.content}
    </div>
  );
}
