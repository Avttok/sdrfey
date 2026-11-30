"use client";

import { Loader2, Save } from "lucide-react";
import { useEffect, useState } from "react";
import type { EoxPick } from "@/modules/eox/client";
import { norm } from "@/config/eox-atendimento";
import { Select } from "@/components/select";
import { useToast } from "@/components/toast";
import { btnPrimary, inputCls } from "@/components/ui";
import { checkAtendimentoDupAction, myAtendimentoOptionsAction, saveMyAtendimentoAction, type AtendimentoOptions } from "@/modules/eox/user-actions";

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
    const load = (left: number) => void myAtendimentoOptionsAction().then((r) => { if (r.ok || r.noKey || r.off) { cache = r; if (live) setOpts(r); } else if (left > 0) setTimeout(() => live && load(left - 1), 2000); else if (live) setOpts(r); }).catch(() => { if (left > 0) setTimeout(() => live && load(left - 1), 2000); else if (live) setOpts({ ok: false }); });
    load(2);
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

/** Qual resultado da EOX corresponde a cada resultado rápido (o padrão de "Não atendeu" é Caixa Postal, como o botão do discador). */
const EOX_MATCH: Record<"none" | "voicemail" | "ura" | "wrong", RegExp> = { none: /caixa postal/, voicemail: /caixa postal/, ura: /\bura\b|menu/, wrong: /numero errado|errad|inexistent/ };

/**
 * Grava o Atendimento na EOX para um resultado rápido (usado pelo discador e pelo Dial Burner, para os dois fazerem igual):
 * Resultado correspondente, Motivo = Contato Inicial, Descrição = "Ligação para [lead]". Sem resultado equivalente na lista da EOX, não grava.
 */
export async function saveQuickQualify(kind: "none" | "voicemail" | "ura" | "wrong", a: { opts: AtendimentoOptions | null; qualUrl: string; telefone: string; nome: string }): Promise<{ ok: boolean; message?: string; warn?: string; resultado?: string }> {
  const { record, sourceuuid } = fromLink(a.qualUrl);
  // prefere o texto EXATO ("Caixa postal"); só cai no parecido se não houver igual (variantes como "Caixa postal - retorno" podem criar agendamento)
  const EXACT: Record<typeof kind, string> = { none: "caixa postal", voicemail: "caixa postal", ura: "ura", wrong: "numero errado" };
  const res = a.opts?.resultado?.find((p) => norm(p.label) === EXACT[kind] || norm(p.value) === EXACT[kind]) ?? a.opts?.resultado?.find((p) => EOX_MATCH[kind].test(norm(`${p.label} ${p.value}`)));
  if (!res) return { ok: false, message: `A EOX não tem o resultado equivalente (${kind === "ura" ? "URA" : kind === "wrong" ? "Número errado" : "Caixa Postal"}) na lista.` };
  // só 3 campos de formulário: Descrição do atendimento, Resultado e Origem do atendimento (a ligação à chamada/cadastro vai em parent_id/sourceuuid)
  const ori = a.opts?.origem?.find((p) => /telefone ativo/.test(norm(`${p.label} ${p.value}`)));
  try {
    const r = await saveMyAtendimentoAction({ record, sourceuuid, resultado: res.value, origem: ori?.value, summary: "Atendimento ao Cliente" });
    return r.ok ? { ok: true, resultado: res.value, warn: /não guardou/.test(r.message ?? "") ? r.message : undefined } : { ok: false, message: r.message ?? "Não consegui salvar na EOX." };
  } catch { return { ok: false, message: "Não consegui falar com a EOX agora." }; }
}

/** "Não atendeu" em um clique: grava na EOX Descrição do atendimento = "Atendimento ao Cliente", Resultado = Caixa postal, Origem = Telefone Ativo (nada mais). */
export const saveNoAnswer = (a: { opts: AtendimentoOptions | null; qualUrl: string; telefone: string; nome: string }) => saveQuickQualify("none", a);

/** Formulário do Atendimento (Resultado, Motivo, Descrição): aparece quando a pessoa escolhe “Qualificar” no menu do discador. */
export function QuickQualifyForm({ qualUrl, telefone, empresa, opts, onSaved }: { qualUrl: string; telefone: string; empresa: string | null; opts: AtendimentoOptions; onSaved: (resultado: string) => void }) {
  const toast = useToast();
  const [resultado, setResultado] = useState("");
  const [motivo, setMotivo] = useState(() => opts.motivo?.find((p) => /contato inicial/.test(norm(`${p.label} ${p.value}`)))?.value ?? "");
  const [origem, setOrigem] = useState(() => opts.origem?.find((p) => /telefone ativo/.test(norm(`${p.label} ${p.value}`)))?.value ?? "");
  const [err, setErr] = useState("");
  const [summary, setSummary] = useState(`Ligação${empresa ? ` para ${empresa}` : ""}`.slice(0, 200));
  const [busy, setBusy] = useState(false);
  const { record, sourceuuid } = fromLink(qualUrl);
  const save = async () => {
    if (busy || !resultado || !summary.trim()) return;
    setBusy(true); setErr("");
    try {
      const r = await saveMyAtendimentoAction({ record, sourceuuid, telefone: telefone.replace(/\D/g, ""), resultado, motivo: motivo || undefined, summary, origem: origem || undefined });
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
        <label className="block text-xs font-semibold text-muted">Motivo do contato (opcional)
          <Select className={`${inputCls} mt-1`} value={motivo} onChange={(e) => setMotivo(e.target.value)}><option value="">—</option>{opts.motivo.map((p: EoxPick) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
        </label>
      )}
      {!!opts.origem?.length && (
        <label className="block text-xs font-semibold text-muted">Origem do atendimento
          <Select className={`${inputCls} mt-1`} value={origem} onChange={(e) => setOrigem(e.target.value)}>{opts.origem.map((p: EoxPick) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
        </label>
      )}
      <label className="block text-xs font-semibold text-muted">Descrição do atendimento
        <input className={`${inputCls} mt-1`} maxLength={200} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </label>
      {err && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs text-danger">{err}</p>}
      <button type="button" disabled={busy || !resultado || !summary.trim()} onClick={() => void save()} className={`${btnPrimary} w-full`}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />} Qualificar na EOX e liberar o ramal
      </button>
    </div>
  );
}

/** Link da aba Atendimentos do cadastro na EOX (a mesma lista que a EOX mostra). */
export function atendimentosUrl(qualUrl: string): string | null {
  try { const u = new URL(qualUrl); const { record } = fromLink(qualUrl); return record ? `${u.origin}/index.php?module=Accounts&relatedModule=Atendimentos&view=Detail&record=${record}&mode=showRelatedList&tab_label=Atendimentos` : null; }
  catch { return null; }
}

/**
 * Depois de qualificar: confere na EOX (pela chamada) se o Atendimento do usuário existe e avisa. O "Televendas / Delay" que a central
 * cria sozinho para Caixa postal é esperado e não conta; só avisa se não achou o seu ou se há mais de um do usuário.
 */
export function watchDuplicateAtendimento(qualUrl: string, notify: (msg: string, level?: "ok" | "warn") => void): void {
  const sid = fromLink(qualUrl).sourceuuid;
  if (!sid) return;
  setTimeout(() => {
    void checkAtendimentoDupAction(sid).then((d) => {
      if (!d.ok) return;
      if (d.mine === 0) notify("Não encontrei o seu Atendimento na EOX para esta ligação. Confira na aba Atendimentos do cadastro.", "warn");
      else if (d.mine > 1) notify(`A EOX tem ${d.mine} atendimentos seus para esta ligação. Apague o extra na EOX.`, "warn");
      else notify("Atendimento confirmado na EOX.", "ok");
    }).catch(() => {});
  }, 4000);
}
