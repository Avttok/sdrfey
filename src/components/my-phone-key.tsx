"use client";

import { useState } from "react";
import { btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { useRun } from "@/components/use-run";
import { createMyPhoneKeyAction, revokeMyPhoneKeyAction, saveDebugPinAction } from "@/modules/phone/actions";

type K = { id: number; label: string | null; createdAt: string; lastUsedAt: string | null };
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "nunca usada");

/** Chaves do app VocallPhone do computador (cada computador usa uma). A chave aparece uma vez, ao gerar. */
export function MyPhoneKeys({ keys, isAdmin }: { keys: K[]; isAdmin: boolean }) {
  const [label, setLabel] = useState("");
  const [fresh, setFresh] = useState("");
  const [pin, setPin] = useState("");
  const { run, pending } = useRun();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className={`${inputCls} min-w-0 flex-1`} maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nome do computador (ex.: PC da mesa)" />
        <button type="button" className={btnPrimary} disabled={pending} onClick={() => run(async () => { const r = await createMyPhoneKeyAction(label); if (r.ok && r.key) { setFresh(r.key); setLabel(""); } return r; })}>Gerar chave</button>
      </div>
      {fresh && <div className="rounded-xl border border-line bg-panel/60 p-3"><p className="text-xs text-muted">Cole esta chave no VocallPhone (Config). Ela não aparece de novo:</p><code className="mt-1 block break-all text-xs select-all">{fresh}</code></div>}
      <ul className="space-y-1.5">
        {keys.map((k) => (
          <li key={k.id} className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 truncate">{k.label || "Sem nome"} <span className="text-xs text-muted">· criada {fmt(k.createdAt)} · {fmt(k.lastUsedAt)}</span></span><button type="button" className={btnGhost} disabled={pending} onClick={() => run(() => revokeMyPhoneKeyAction(k.id))}>Revogar</button></li>
        ))}
        {!keys.length && <li className="text-xs text-muted">Nenhuma chave ativa.</li>}
      </ul>
      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <input className={`${inputCls} w-40`} type="password" inputMode="numeric" maxLength={12} autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="PIN do Debug" />
          <button type="button" className={btnGhost} disabled={pending || pin.length < 4} onClick={() => run(async () => { const r = await saveDebugPinAction(pin); if (r.ok) setPin(""); return r; })}>Salvar PIN</button>
          <span className="text-xs text-muted">PIN (4 a 12 números) para abrir o Debug do VocallPhone.</span>
        </div>
      )}
    </div>
  );
}
