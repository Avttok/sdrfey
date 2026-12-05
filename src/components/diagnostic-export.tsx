"use client";

import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { readLocalTrace } from "@/lib/qual-trace";
import { useToast } from "@/components/toast";
import { btnGhost } from "@/components/ui";

/**
 * Baixa um diagnóstico das ligações e da qualificação (ligações com o id da chamada, tentativas de qualificação, passos do discador)
 * para mandar ao suporte. Junta o que o servidor sabe com os passos guardados neste navegador. Sem senhas nem chaves.
 * O Adm pode pedir o de todo mundo.
 */
export function DiagnosticExport({ isAdmin = false }: { isAdmin?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [horas, setHoras] = useState(12);
  const [all, setAll] = useState(false);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/me/diagnostico?horas=${horas}${isAdmin && all ? "&user=all" : ""}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as Record<string, unknown>;
      j.navegador = { agora: new Date().toISOString(), endereco: location.href, agente: navigator.userAgent, aba: document.visibilityState, passos: readLocalTrace() };
      const url = URL.createObjectURL(new Blob([JSON.stringify(j, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = `diagnostico-sdrfey-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast("ok", "Diagnóstico baixado.");
    } catch { toast("bad", "Não consegui gerar o diagnóstico agora."); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={btnGhost} disabled={busy} onClick={() => void go()}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />} Baixar diagnóstico das ligações</button>
      <label className="flex items-center gap-1.5 text-xs text-muted">últimas
        <select className="rounded-lg border border-line bg-panel px-2 py-1 text-xs" value={horas} onChange={(e) => setHoras(Number(e.target.value))}>{[3, 12, 24, 72].map((h) => <option key={h} value={h}>{h} h</option>)}</select>
      </label>
      {isAdmin && <label className="flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> de todos</label>}
      <span className="text-xs text-muted">Inclui os registros que o app VocallPhone enviou. Só o Adm vê este botão.</span>
    </div>
  );
}
