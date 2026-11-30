"use client";

import { Loader2, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { Select } from "@/components/select";
import { useToast } from "@/components/toast";
import { btnPrimary, inputCls } from "@/components/ui";
import { myAtendimentoOptionsAction, saveMyAtendimentoAction, type AtendimentoOptions } from "@/modules/eox/user-actions";

let cache: AtendimentoOptions | null = null;

/** Lê o cadastro e a chamada do link de qualificação que a central montou. */
function fromLink(url: string): { record: string; sourceuuid: string } {
  try { const u = new URL(url, "https://x.invalid"); return { record: (u.searchParams.get("parent_id") ?? "").replace(/\D/g, ""), sourceuuid: u.searchParams.get("sourceuuid") ?? "" }; }
  catch { return { record: "", sourceuuid: "" }; }
}

/**
 * Salva o Atendimento da ligação na EOX sem abrir a EOX, em nome de quem ligou (acesso pessoal guardado em Minha conta).
 * Só com o módulo ligado pelo Adm (Admin → EOX), lead com cadastro na EOX (parent_id) e o código da ligação (sourceuuid). Fora disso não aparece nada: segue o botão que abre a EOX.
 */
export function QuickQualify({ qualUrl, telefone, empresa, onSaved }: { qualUrl: string; telefone: string; empresa: string | null; onSaved: (resultado: string) => void }) {
  const toast = useToast();
  const [opts, setOpts] = useState<AtendimentoOptions | null>(cache);
  const [open, setOpen] = useState(false);
  const [resultado, setResultado] = useState("");
  const [motivo, setMotivo] = useState("");
  const [summary, setSummary] = useState(`Ligação${empresa ? ` para ${empresa}` : ""}`.slice(0, 200));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (cache) return;
    let live = true;
    void myAtendimentoOptionsAction().then((r) => { if (r.ok || r.noKey) cache = r; if (live) setOpts(r); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const { record, sourceuuid } = fromLink(qualUrl);
  if (!opts?.ok || !opts.resultado?.length || !record || !sourceuuid) return null;
  const save = async () => {
    if (busy || !resultado || !summary.trim()) return;
    setBusy(true);
    try {
      const r = await saveMyAtendimentoAction({ record, sourceuuid, telefone: telefone.replace(/\D/g, ""), resultado, motivo: motivo || undefined, summary });
      if (r.ok) { toast("ok", r.message ?? "Atendimento salvo."); onSaved(resultado); } else toast("bad", r.message ?? "Não consegui salvar na EOX.");
    } catch { toast("bad", "Não consegui falar com a EOX agora."); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#692e81]/50 text-sm font-bold text-[#692e81] transition hover:bg-[#692e81]/10 dark:text-[#c58be0]">
        <Save size={15} aria-hidden /> Qualificar
      </button>
      {open && (
        <div className="space-y-2 rounded-2xl border border-line bg-sunk/60 p-3">
          <label className="block text-xs font-semibold text-muted">Resultado
            <Select className={`${inputCls} mt-1`} value={resultado} onChange={(e) => setResultado(e.target.value)}><option value="">Escolha…</option>{opts.resultado.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
          </label>
          {!!opts.motivo?.length && (
            <label className="block text-xs font-semibold text-muted">Motivo do contato (opcional)
              <Select className={`${inputCls} mt-1`} value={motivo} onChange={(e) => setMotivo(e.target.value)}><option value="">—</option>{opts.motivo.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
            </label>
          )}
          <label className="block text-xs font-semibold text-muted">Descrição
            <input className={`${inputCls} mt-1`} maxLength={200} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </label>
          <button type="button" disabled={busy || !resultado || !summary.trim()} onClick={() => void save()} className={`${btnPrimary} w-full`}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />} Qualificar na EOX e liberar o ramal
          </button>
        </div>
      )}
    </div>
  );
}
