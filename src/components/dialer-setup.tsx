"use client";

import { Phone, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SETUP_TEXT, type SetupItem } from "@/config/dialer-setup";
import { btnPrimary } from "@/components/ui";

function Items({ missing }: { missing: SetupItem[] }) {
  return (
    <ul className="space-y-2">
      {missing.map((m) => (
        <li key={m} className="rounded-xl bg-sunk px-3 py-2">
          <p className="text-sm font-semibold">{SETUP_TEXT[m].label}</p>
          <p className="text-xs text-muted">{SETUP_TEXT[m].hint}</p>
        </li>
      ))}
    </ul>
  );
}

/** Cartão de aviso: no lugar do Dial Burner enquanto faltar configuração. */
export function DialerSetupCard({ missing }: { missing: SetupItem[] }) {
  return (
    <div className="card-surface mx-auto my-8 w-full max-w-lg space-y-4 rounded-3xl p-6">
      <p className="flex items-center gap-2 text-lg font-bold"><TriangleAlert size={20} className="text-warn" aria-hidden /> Falta configurar o seu acesso</p>
      <p className="text-sm text-muted">Para usar o discador e o Dial Burner, preencha em Minha conta:</p>
      <Items missing={missing} />
      <Link href="/conta" className={`${btnPrimary} w-full`}>Abrir Minha conta</Link>
    </div>
  );
}

/** Botão flutuante no lugar do discador: mostra o que falta e leva a Minha conta. Não deixa ligar. */
export function DialerSetupGate({ missing }: { missing: SetupItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="embed-hide fixed bottom-5 left-5 z-[64] flex flex-col items-start gap-2">
      {open && (
        <div role="dialog" aria-label="Falta configurar o discador" className="card-surface w-[min(22rem,calc(100vw-2.5rem))] space-y-3 rounded-2xl p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-bold"><TriangleAlert size={16} className="text-warn" aria-hidden /> Falta configurar o discador</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="grid size-7 place-items-center rounded-lg hover:bg-sunk"><X size={16} aria-hidden /></button>
          </div>
          <Items missing={missing} />
          <Link href="/conta" onClick={() => setOpen(false)} className={`${btnPrimary} w-full`}>Abrir Minha conta</Link>
        </div>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="SDR Phone: falta configurar" title="SDR Phone: falta configurar" className="relative grid size-14 place-items-center rounded-full bg-slate-600 text-white shadow-xl ring-1 ring-white/20 transition hover:brightness-110 active:scale-95">
        <Phone size={22} aria-hidden />
        <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-warn text-on-accent"><TriangleAlert size={12} aria-hidden /></span>
      </button>
    </div>
  );
}
