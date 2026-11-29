"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { btnGhost, btnPrimary, inputCls } from "@/components/ui";

/** Confirmação para apagar em massa: a pessoa precisa digitar a palavra (ex.: APAGAR) para liberar o botão. */
export function TypedConfirm({ open, title, children, word, label, busy, onCancel, onConfirm }: {
  open: boolean; title: string; children?: React.ReactNode; word: string; label: string; busy?: boolean; onCancel: () => void; onConfirm: (typed: string) => void;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => { if (open) setTyped(""); }, [open]);
  if (!open) return null;
  const ok = typed.trim().toUpperCase() === word;
  return (
    <Modal onClose={onCancel} locked={busy} size="sm" icon={AlertTriangle} title={title} subtitle="Ação definitiva: não dá para desfazer"
      footer={<><span className="flex-1" /><button type="button" className={btnGhost} disabled={busy} onClick={onCancel}>Cancelar</button><button type="submit" form="typed-confirm" disabled={!ok || busy} className={`${btnPrimary} !bg-grad-danger`}>{label}</button></>}>
      <form id="typed-confirm" className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ok && !busy) onConfirm(typed); }}>
        {children && <div className="space-y-2 rounded-2xl border border-danger/30 bg-danger/5 p-3 text-sm text-muted">{children}</div>}
        <label className="block text-sm"><span className="mb-1 block text-muted">Para confirmar, digite <b className="text-ink">{word}</b></span>
          <input className={inputCls} value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus autoComplete="off" spellCheck={false} aria-label={`Digite ${word}`} /></label>
      </form>
    </Modal>
  );
}
