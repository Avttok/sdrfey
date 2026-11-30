"use client";

import { Loader2, Save } from "lucide-react";
import { useEffect, useState } from "react";
import type { EoxPick } from "@/modules/eox/client";
import { norm } from "@/config/eox-atendimento";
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

/** Opções de Resultado/Motivo da EOX (guardadas na memória do navegador). Só busca quando `enabled`. null = ainda carregando. */
export function useAtendimentoOptions(enabled: boolean): AtendimentoOptions | null {
  const [opts, setOpts] = useState<AtendimentoOptions | null>(cache);
  useEffect(() => {
    if (!enabled || cache) return;
    let live = true;
    void myAtendimentoOptionsAction().then((r) => { if (r.ok || r.noKey) cache = r; if (live) setOpts(r); }).catch(() => { if (live) setOpts({ ok: false }); });
    return () => { live = false; };
  }, [enabled]);
  return opts;
}

/** Dá para qualificar por dentro do sistema? (módulo ligado, acesso pessoal guardado, cadastro na EOX e código da ligação) */
export function canQualifyHere(opts: AtendimentoOptions | null, qualUrl: string | null | undefined): boolean {
  if (!opts?.ok || !opts.resultado?.length || !qualUrl) return false;
  const { record, sourceuuid } = fromLink(qualUrl);
  return !!record && !!sourceuuid;
}

/** "Não atendeu" em um clique: grava na EOX Resultado = Caixa Postal, Motivo = Contato Inicial, Descrição = "Ligação para [lead]". */
export async function saveNoAnswer(a: { opts: AtendimentoOptions | null; qualUrl: string; telefone: string; nome: string }): Promise<{ ok: boolean; message?: string; resultado?: string }> {
  const { record, sourceuuid } = fromLink(a.qualUrl);
  const res = a.opts?.resultado?.find((p) => /caixa postal/.test(norm(`${p.label} ${p.value}`)));
  if (!res) return { ok: false, message: "A EOX não tem o resultado “Caixa Postal” na lista." };
  const mot = a.opts?.motivo?.find((p) => /contato inicial/.test(norm(`${p.label} ${p.value}`)));
  try {
    const r = await saveMyAtendimentoAction({ record, sourceuuid, telefone: a.telefone.replace(/\D/g, ""), resultado: res.value, motivo: mot?.value, summary: `Ligação para ${a.nome}`.slice(0, 200) });
    return r.ok ? { ok: true, resultado: res.value } : { ok: false, message: r.message ?? "Não consegui salvar na EOX." };
  } catch { return { ok: false, message: "Não consegui falar com a EOX agora." }; }
}

/** Formulário do Atendimento (Resultado, Motivo, Descrição): aparece quando a pessoa escolhe “Qualificar” no menu do discador. */
export function QuickQualifyForm({ qualUrl, telefone, empresa, opts, onSaved }: { qualUrl: string; telefone: string; empresa: string | null; opts: AtendimentoOptions; onSaved: (resultado: string) => void }) {
  const toast = useToast();
  const [resultado, setResultado] = useState("");
  const [motivo, setMotivo] = useState(() => opts.motivo?.find((p) => /contato inicial/.test(norm(`${p.label} ${p.value}`)))?.value ?? "");
  const motivoReq = !!opts.required?.includes("motivo");
  const extras = opts.extra ?? [];
  const [vals, setVals] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const missingExtra = extras.some((x) => x.mandatory && !vals[x.name]);
  const [summary, setSummary] = useState(`Ligação${empresa ? ` para ${empresa}` : ""}`.slice(0, 200));
  const [busy, setBusy] = useState(false);
  const { record, sourceuuid } = fromLink(qualUrl);
  const save = async () => {
    if (busy || !resultado || !summary.trim() || (motivoReq && !motivo) || missingExtra) return;
    setBusy(true); setErr("");
    try {
      const r = await saveMyAtendimentoAction({ record, sourceuuid, telefone: telefone.replace(/\D/g, ""), resultado, motivo: motivo || undefined, summary, extra: vals });
      if (!r.ok) setErr(r.message ?? "A EOX não salvou.");
      if (r.ok) { toast(/não guardou/.test(r.message ?? "") ? "warn" : "ok", r.message ?? "Atendimento salvo."); onSaved(resultado); } else toast("bad", r.message ?? "Não consegui salvar na EOX.");
    } catch { setErr("Não consegui falar com a EOX agora."); toast("bad", "Não consegui falar com a EOX agora."); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-sunk/60 p-3">
      <label className="block text-xs font-semibold text-muted">Resultado
        <Select className={`${inputCls} mt-1`} value={resultado} onChange={(e) => setResultado(e.target.value)}><option value="">Escolha…</option>{(opts.resultado ?? []).map((p: EoxPick) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
      </label>
      {!!opts.motivo?.length && (
        <label className="block text-xs font-semibold text-muted">Motivo do contato{motivoReq ? "" : " (opcional)"}
          <Select className={`${inputCls} mt-1`} value={motivo} onChange={(e) => setMotivo(e.target.value)}>{!motivoReq && <option value="">—</option>}{opts.motivo.map((p: EoxPick) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
        </label>
      )}
      {extras.map((x) => (
        <label key={x.name} className="block text-xs font-semibold text-muted">{x.label}{x.mandatory ? "" : " (opcional)"}
          {x.picklist.length
            ? <Select className={`${inputCls} mt-1`} value={vals[x.name] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [x.name]: e.target.value }))}>{!x.mandatory && <option value="">—</option>}{x.mandatory && <option value="">Escolha…</option>}{x.picklist.map((p: EoxPick) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
            : <input className={`${inputCls} mt-1`} type={/date/i.test(x.type) ? "date" : "text"} maxLength={200} value={vals[x.name] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [x.name]: e.target.value }))} />}
        </label>
      ))}
      <label className="block text-xs font-semibold text-muted">Descrição
        <input className={`${inputCls} mt-1`} maxLength={200} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </label>
      {err && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs text-danger">{err}</p>}
      <button type="button" disabled={busy || !resultado || !summary.trim() || (motivoReq && !motivo) || missingExtra} onClick={() => void save()} className={`${btnPrimary} w-full`}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />} Qualificar na EOX e liberar o ramal
      </button>
    </div>
  );
}
