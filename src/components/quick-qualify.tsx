"use client";

import { QUAL_DEFAULT } from "@/config/eox-qualify-fields";
import { Loader2, Save } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { EoxPick } from "@/modules/eox/client";
import { norm } from "@/config/eox-atendimento";
import { Select } from "@/components/select";
import { useToast } from "@/components/toast";
import { btnPrimary, inputCls } from "@/components/ui";
import { qtrace } from "@/lib/qual-trace";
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
    let live = true; let timer: ReturnType<typeof setTimeout> | undefined; let n = 0;
    // a EOX precisa responder antes de qualquer Qualificar: insiste (a cada 2 s, depois a cada 5 s) até confirmar que está no ar
    const load = () => void myAtendimentoOptionsAction().then((r) => {
      if (!live) return;
      if (r.ok || r.noKey || r.off) { cache = r; setOpts(r); return; }
      n += 1; if (n === 1 || n % 6 === 0) qtrace("EOX sem resposta", { tentativa: n, msg: r.message ?? null });
      setOpts(r); timer = setTimeout(load, n < 4 ? 2000 : 5000);
    }).catch(() => { if (!live) return; n += 1; setOpts({ ok: false }); timer = setTimeout(load, n < 4 ? 2000 : 5000); });
    load();
    return () => { live = false; clearTimeout(timer); };
  }, [enabled]);
  return opts;
}

/** Dá para qualificar por dentro do sistema? (módulo ligado, acesso pessoal guardado, cadastro na EOX e código da ligação) */
export function canQualifyHere(opts: AtendimentoOptions | null, qualUrl: string | null | undefined): boolean {
  if (!opts?.ok || !opts.resultado?.length || !qualUrl) return false;
  const { record, sourceuuid } = fromLink(qualUrl);
  return !!record && !!sourceuuid;
}

/**
 * Tempo de assentamento antes de enviar à EOX: o envio instantâneo (logo ao clicar / logo após a central fechar a ligação) era o que quebrava.
 * Espera 2 s depois do clique e, se a ligação acabou há pouco, até 4 s depois do fim. Sem texto de espera na tela (só o giro do botão).
 */
export async function settleBeforeSend(endedAt?: number | null): Promise<void> {
  const byEnd = endedAt ? 4000 - (Date.now() - endedAt) : 0;
  const ms = Math.max(2000, byEnd);
  await new Promise((r) => setTimeout(r, ms));
}

/** Qual resultado da EOX corresponde a cada resultado rápido (o padrão de "Não atendeu" é Caixa Postal, como o botão do discador). */
const EOX_MATCH: Record<"none" | "voicemail" | "ura" | "wrong", RegExp> = { none: /caixa postal/, voicemail: /caixa postal/, ura: /\bura\b|menu/, wrong: /numero errado|errad|inexistent/ };

/**
 * Grava o Atendimento na EOX para um resultado rápido (usado pelo discador e pelo Dial Burner, para os dois fazerem igual):
 * Resultado correspondente, Motivo = Contato Inicial, Descrição = "Ligação para [lead]". Sem resultado equivalente na lista da EOX, não grava.
 */
export async function saveQuickQualify(kind: "none" | "voicemail" | "ura" | "wrong", a: { opts: AtendimentoOptions | null; qualUrl: string; telefone: string; nome: string }): Promise<{ ok: boolean; message?: string; warn?: string; resultado?: string }> {
  const { record, sourceuuid } = fromLink(a.qualUrl);
  // prefere o texto EXATO da lista da EOX ("Caixa postal"); só cai no parecido se não houver igual (o formulário manual sempre manda o item exato)
  const EXACT: Record<typeof kind, string> = { none: "caixa postal", voicemail: "caixa postal", ura: "ura", wrong: "numero errado" };
  const res = a.opts?.resultado?.find((p) => norm(p.label).trim() === EXACT[kind] || norm(p.value).trim() === EXACT[kind]) ?? a.opts?.resultado?.find((p) => EOX_MATCH[kind].test(norm(`${p.label} ${p.value}`)));
  if (!res) return { ok: false, message: `O resultado “${kind === "ura" ? "URA" : kind === "wrong" ? "Número errado" : "Caixa postal"}” não existe na lista da EOX ou o Adm não liberou para você.` };
  const mot = a.opts?.motivo?.find((p) => /contato inicial/.test(norm(`${p.label} ${p.value}`)));
  const ori = a.opts?.origem?.find((p) => /telefone ativo/.test(norm(`${p.label} ${p.value}`)));
  try {
    // se a EOX recusar, reenvia a mesma qualificação (até 3 tentativas, 2 s entre elas). Falha de rede/tempo NÃO reenvia: o 1º envio pode ter entrado e duplicaria o Atendimento.
    let r: Awaited<ReturnType<typeof saveMyAtendimentoAction>> = { ok: false, message: "" };
    for (let n = 1; n <= 3; n++) {
      const t0 = Date.now();
      r = await saveMyAtendimentoAction({ via: "um clique", record, sourceuuid, resultado: res.value, motivo: mot ? mot.value : a.opts?.motivo?.length ? undefined : "Contato inicial", origem: ori?.value ?? "Telefone Ativo", summary: "Atendimento ao Cliente" });
      qtrace("salvar Atendimento (um clique)", { tentativa: n, ok: r.ok, ms: Date.now() - t0, resultado: res.value, msg: r.ok ? undefined : r.message });
      if (r.ok || n === 3 || /liberado para você|Guarde o seu acesso|desligado|Este número não tem/.test(r.message ?? "") || /tempo|timeout|abort/i.test(r.message ?? "")) break;
      await new Promise((x) => setTimeout(x, 2000));
    }
    return r.ok ? { ok: true, resultado: res.value, warn: /não guardou/.test(r.message ?? "") ? r.message : undefined } : { ok: false, message: r.message ?? "Não consegui salvar na EOX." };
  } catch { return { ok: false, message: "Não consegui falar com a EOX agora." }; }
}

/** "Não atendeu" em um clique: grava na EOX 4 campos: Descrição "Atendimento ao Cliente", Motivo "Contato inicial", Resultado "Caixa postal", Origem "Telefone Ativo" (como o formulário real da EOX). */
export const saveNoAnswer = (a: { opts: AtendimentoOptions | null; qualUrl: string; telefone: string; nome: string }) => saveQuickQualify("none", a);

/** Formulário do Atendimento (Resultado, Motivo, Descrição): aparece quando a pessoa escolhe “Qualificar” no menu do discador. */
export function QuickQualifyForm({ qualUrl, telefone, empresa, opts, onSaved, endedAt, onBusy }: { onBusy?: (busy: boolean) => void; endedAt?: number | null; qualUrl: string; telefone: string; empresa: string | null; opts: AtendimentoOptions; onSaved: (resultado: string) => void }) {
  const toast = useToast();
  const [resultado, setResultado] = useState("");
  const [motivo, setMotivo] = useState(() => opts.motivo?.find((p) => /contato inicial/.test(norm(`${p.label} ${p.value}`)))?.value ?? "");
  const [origem, setOrigem] = useState(() => opts.origem?.find((p) => /telefone ativo/.test(norm(`${p.label} ${p.value}`)))?.value ?? "");
  const [err, setErr] = useState("");
  const [summary, setSummary] = useState("Atendimento ao Cliente");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false); // trava síncrona contra clique duplo
  const { record, sourceuuid } = fromLink(qualUrl);
  const save = async () => {
    if (busy || lock.current || !resultado || !summary.trim()) return;
    lock.current = true; setBusy(true); onBusy?.(true); setErr("");
    try {
      await settleBeforeSend(endedAt);
      const t0 = Date.now();
      const r = await saveMyAtendimentoAction({ via: sourceuuid ? "formulário" : "app", record, sourceuuid, resultado, motivo: motivo || undefined, summary, origem: origem || undefined });
      qtrace("salvar Atendimento (formulário)", { ok: r.ok, ms: Date.now() - t0, resultado, msg: r.ok ? undefined : r.message });
      if (!r.ok) setErr(r.message ?? "A EOX não salvou.");
      if (r.ok) { toast(/não guardou/.test(r.message ?? "") ? "warn" : "ok", r.message ?? "Atendimento salvo."); onSaved(resultado); } else toast("bad", r.message ?? "Não consegui salvar na EOX.");
    } catch { setErr("Não consegui falar com a EOX agora."); toast("bad", "Não consegui falar com a EOX agora."); }
    finally { setBusy(false); onBusy?.(false); lock.current = false; }
  };
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-sunk/60 p-3">
      <label className="block text-xs font-semibold text-muted">Resultado
        <Select className={`${inputCls} mt-1`} value={resultado} onChange={(e) => setResultado(e.target.value)}><option value="">Escolha…</option>{(opts.resultado ?? []).map((p: EoxPick) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
      </label>
      {!!opts.motivo?.length && (opts.fields ?? QUAL_DEFAULT).includes("motivo") && (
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
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />} Qualificar
      </button>
    </div>
  );
}
