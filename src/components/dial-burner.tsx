"use client";

import { Building2, Flame, Loader2, MapPin, Phone, PhoneOff, SkipForward, Voicemail, X, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Portal } from "@/components/portal";
import { useToast } from "@/components/toast";
import { useVocall } from "@/components/vocall-provider";
import { btnGhost, btnPrimary } from "@/components/ui";
import { fmtPhone } from "@/lib/format";
import { announceDone, settleTouch, trackTouch } from "@/lib/touch-bus";
import { skipAction } from "@/modules/leads/actions";
import { burnMissAction, burnNextAction, burnReleaseAction, type BurnArea, type BurnLead } from "@/modules/burner/actions";
import { finishSalesShuffleAction } from "@/modules/sales/actions";
import { resolveTouchAction, startTouchAction } from "@/modules/touches/actions";
import { parseEoxUrl } from "@/modules/vocall/eox";

type Tally = { leads: number; calls: number; bites: number; none: number; voicemail: number; ura: number; wrong: number };
const ZERO: Tally = { leads: 0, calls: 0, bites: 0, none: 0, voicemail: 0, ura: 0, wrong: 0 };
type Kind = "none" | "voicemail" | "ura" | "wrong";
const OUT: Record<Kind, { outcome: string; central: string }> = { none: { outcome: "nao_atendeu", central: "Não atendeu" }, voicemail: { outcome: "caixa_postal", central: "Caixa postal" }, ura: { outcome: "ura", central: "URA" }, wrong: { outcome: "numero_errado", central: "Não atendeu" } };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Dial Burner: um Shuffler ultra rápido. Sorteia leads do próprio sistema (mesmas regras do Shuffler), liga para os números de cada um
 * em sequência e só abre o atendimento quando um contato "fisga" (atende de verdade). Quem não atende é registrado e o próximo já sai.
 */
export function DialBurner({ canSales }: { canSales: boolean }) {
  const vocall = useVocall();
  const toast = useToast();
  const router = useRouter();
  const [area, setArea] = useState<BurnArea>("sdr");
  const [running, setRunning] = useState(false);
  const [lead, setLead] = useState<BurnLead | null>(null);
  const [pi, setPi] = useState(0);
  const [phase, setPhase] = useState<"loading" | "wait" | "dial" | "empty" | "error">("loading");
  const [waitMsg, setWaitMsg] = useState("");
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tally, setTally] = useState<Tally>(ZERO);
  const [msg, setMsg] = useState("");
  // referências para o laço assíncrono ver sempre o valor mais novo
  const vc = useRef(vocall); vc.current = vocall;
  const leadRef = useRef<BurnLead | null>(null); leadRef.current = lead;
  const piRef = useRef(0); piRef.current = pi;
  const touchId = useRef<number | null>(null);
  const alive = useRef(true);
  const runId = useRef(0);
  const handled = useRef<number | null>(null); // ligação (since) já tratada pelo fim automático

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const call = vocall.call;
  const phone = lead?.phones[pi] ?? null;
  const live = !!call && !call.endedAt;

  /** Liga para o número i do lead; espera o ramal liberar (o VocallPhone leva uns 15 a 20 s depois de cada qualificação). */
  const dialPhone = useCallback(async (l: BurnLead, i: number, run: number) => {
    const p = l.phones[i];
    if (!p) return;
    setPhase("wait"); setWaitMsg("Aguardando o ramal ficar livre…");
    const eox = parseEoxUrl(l.eoxUrl);
    const label = l.tradeName ?? l.company;
    for (let n = 0; n < 16 && alive.current && run === runId.current; n++) {
      if (await vc.current.dial(p.value, label, eox)) {
        if (run !== runId.current) return;
        vc.current.setPanel(false);
        touchId.current = await trackTouch({ leadId: l.id, channel: "call", target: p.value, label, personId: null, defer: true, waitEnd: true });
        handled.current = null;
        setTally((t) => ({ ...t, calls: t.calls + 1 }));
        setPhase("dial");
        return;
      }
      setWaitMsg(`Aguardando o ramal ficar livre… (${n + 1})`);
      await sleep(2_500);
    }
    if (alive.current && run === runId.current) { setPhase("error"); setMsg("Não consegui ligar. Confira o VocallPhone (verde e livre) e tente de novo."); }
  }, []);

  /** Sorteia o próximo lead e já liga. */
  const nextLead = useCallback(async (run: number) => {
    setPhase("loading"); setLead(null); setPi(0);
    const r = await burnNextAction(area);
    if (!alive.current || run !== runId.current) return;
    if (!r.ok) { setPhase(r.empty ? "empty" : "error"); setMsg(r.message); return; }
    setTally((t) => ({ ...t, leads: t.leads + 1 }));
    setLead(r.lead); setPi(0);
    if (auto) void dialPhone(r.lead, 0, run); else setPhase("dial");
  }, [area, auto, dialPhone]);

  const start = () => {
    if (!vocall.configured) { toast("warn", "O VocallPhone não está configurado para você (agente e ramal)."); return; }
    setTally(ZERO); setRunning(true); runId.current += 1; void nextLead(runId.current);
  };

  /** Desliga a chamada em andamento (se houver) e espera ela acabar. */
  const hangUp = async () => {
    const v = vc.current;
    if (v.call && !v.call.endedAt) { await v.hangupCall(); for (let n = 0; n < 16 && vc.current.call && !vc.current.call.endedAt; n++) await sleep(250); }
  };

  /** Registra o resultado do número atual (toque), qualifica na central e libera o ramal. */
  const settle = async (kind: Kind) => {
    const l = leadRef.current; const p = l?.phones[piRef.current];
    if (!l || !p) return;
    await hangUp();
    const info = vc.current.call?.info ?? null;
    const o = OUT[kind];
    let id = touchId.current;
    if (id == null) { const t = await startTouchAction({ leadId: l.id, channel: "call", target: p.value, personId: null }).catch(() => null); id = t && t.ok ? t.id : null; }
    if (id != null) {
      const r = await resolveTouchAction({ id, outcome: o.outcome, personId: null, note: "Dial Burner", durationSec: info?.talkSec ?? null, retryDays: null, ringSec: info?.ringSec ?? null, endCause: info?.cause ?? null, recording: info?.recording ?? null }).catch(() => ({ ok: false }));
      if (r.ok) { announceDone({ id, leadId: l.id, channel: "call", target: p.value, outcome: o.outcome }); settleTouch(id, false); }
    }
    touchId.current = null;
    try { await vc.current.release(o.central); } catch { /* segue: o laço de ligação espera o ramal */ }
    vc.current.dismiss(); vc.current.setPanel(false);
    setTally((t) => ({ ...t, [kind]: t[kind] + 1 }));
  };

  /** Próximo número do mesmo lead ou, acabando os números, devolve o lead e sorteia outro. */
  const advance = async () => {
    const l = leadRef.current; if (!l) return;
    const run = runId.current;
    if (piRef.current + 1 < l.phones.length) { setPi(piRef.current + 1); if (auto) await dialPhone(l, piRef.current + 1, run); else setPhase("dial"); return; }
    if (l.area === "sdr") await burnMissAction(l.id).catch(() => null);
    else if (l.shuffleId != null) await finishSalesShuffleAction(l.shuffleId, "no_answer", "Dial Burner · ninguém atendeu").catch(() => null);
    await nextLead(run);
  };

  const miss = async (kind: Kind) => {
    if (busy || !lead) return;
    setBusy(true);
    try { await settle(kind); await advance(); } finally { if (alive.current) setBusy(false); }
  };

  /** "Fisgou": o atendimento começa agora. A ligação continua; o contato do número fica aberto para o atendimento registrar. */
  const bite = () => {
    if (!lead || busy) return;
    setBusy(true); runId.current += 1;
    setTally((t) => ({ ...t, bites: t.bites + 1 }));
    toast("ok", "Fisgou! Abrindo o atendimento…");
    setRunning(false);
    router.push(lead.area === "sdr" ? "/atender" : "/shuffler-vendas");
  };

  const skip = async () => {
    if (busy || !lead) return;
    setBusy(true); const run = runId.current;
    try {
      if (live) { await hangUp(); await vc.current.release("Não atendeu").catch(() => false); vc.current.dismiss(); vc.current.setPanel(false); }
      if (lead.area === "sdr") await skipAction(lead.id).catch(() => null);
      else if (lead.shuffleId != null) await finishSalesShuffleAction(lead.shuffleId, "skipped", "").catch(() => null);
      await nextLead(run);
    } finally { if (alive.current) setBusy(false); }
  };

  const stop = async () => {
    runId.current += 1; setRunning(false);
    const l = leadRef.current;
    if (live) await hangUp();
    if (l) { if (l.area === "sdr") await burnReleaseAction(l.id).catch(() => null); else if (l.shuffleId != null) await finishSalesShuffleAction(l.shuffleId, "released", "").catch(() => null); }
    setLead(null);
  };

  // ligação acabou sem ninguém atender: registra "não atendeu" e segue sozinho
  useEffect(() => {
    if (!running || !auto || phase !== "dial" || !call?.endedAt || call.answered || handled.current === call.since || !phone || busy) return;
    if (call.telefone.replace(/\D/g, "").slice(-8) !== phone.value.slice(-8)) return;
    handled.current = call.since;
    const t = setTimeout(() => void miss("none"), 1_200);
    return () => clearTimeout(t);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // atalhos: F fisgou · C caixa postal · U URA · N não atendeu · E número errado · P pular lead
  useEffect(() => {
    if (!running) return;
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? "")) return;
      const k = e.key.toLowerCase();
      if (k === "f") bite(); else if (k === "c") void miss("voicemail"); else if (k === "u") void miss("ura"); else if (k === "n") void miss("none"); else if (k === "e") void miss("wrong"); else if (k === "p") void skip();
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (!running) {
    return (
      <section className="card-surface space-y-4 rounded-3xl p-5">
        <div className="space-y-1">
          <p className="display text-xl">Um Shuffler turbinado</p>
          <p className="text-sm text-muted">Sorteia leads do sistema (mesmas regras do Shuffler: sua lista ativa primeiro) e liga para os números de cada um em sequência. O atendimento só começa quando um contato <b>fisga</b>, ou seja, atende de verdade. Quem não atende (ou cai na caixa postal ou na URA) é registrado e o próximo já sai.</p>
        </div>
        {canSales && (
          <div className="inline-flex rounded-xl bg-sunk p-1 text-sm font-semibold" role="group" aria-label="De onde sortear">
            {([["sdr", "Prospecção"], ["vendas", "Vendas (inativos)"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={area === k} onClick={() => setArea(k)} className={`rounded-lg px-4 py-2 transition ${area === k ? "bg-accent text-on-accent" : "hover:bg-accent/10"}`}>{l}</button>)}
          </div>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Ligar sozinho (sem apertar Ligar a cada número)</label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={`${btnPrimary} !px-6`} onClick={start}><Flame size={18} aria-hidden /> Começar a queimar</button>
          {tally.calls > 0 && <span className="text-xs text-muted">Última rodada: {tally.calls} ligações · {tally.bites} fisgada(s)</span>}
        </div>
        <p className="text-xs text-muted">Precisa do VocallPhone conectado e livre. Atalhos na tela: <kbd>F</kbd> fisgou · <kbd>C</kbd> caixa postal · <kbd>U</kbd> URA · <kbd>N</kbd> não atendeu · <kbd>E</kbd> número errado · <kbd>P</kbd> pular lead. Quem não tem nenhum número válido é pulado sozinho. Depois de cada ligação o VocallPhone leva uns 15 a 20 s para liberar o ramal.</p>
      </section>
    );
  }

  const answered = !!call?.answered;
  const ringing = phase === "dial" && live && !answered;
  const btn = "flex min-h-16 items-center justify-center gap-2 rounded-2xl text-base font-bold transition active:scale-[0.98] disabled:opacity-50";
  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex flex-col bg-bg text-ink">
        <header className="flex items-center gap-3 border-b border-line px-5 py-3">
          <span className="grid size-10 place-items-center rounded-xl bg-grad text-on-accent"><Flame size={20} aria-hidden /></span>
          <div className="min-w-0 flex-1"><p className="display text-lg leading-tight">Dial Burner · {area === "sdr" ? "Prospecção" : "Vendas"}</p><p className="text-xs text-muted">{tally.leads} lead(s) · {tally.calls} ligações · {tally.bites} fisgada(s)</p></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Ligar sozinho</label>
          <button type="button" onClick={() => void stop()} className={btnGhost}><X size={16} aria-hidden /> Sair</button>
        </header>
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 overflow-y-auto p-6">
          {phase === "loading" && <p className="flex items-center justify-center gap-2 text-muted"><Loader2 className="animate-spin" size={18} aria-hidden /> Sorteando o próximo lead…</p>}
          {(phase === "empty" || phase === "error") && (
            <div className="space-y-4 text-center">
              <p className="display text-2xl">{phase === "empty" ? "Fim dos leads por agora" : "Opa"}</p>
              <p className="text-muted">{msg}</p>
              <div className="flex justify-center gap-2">
                {phase === "error" && lead && <button type="button" className={btnPrimary} onClick={() => void dialPhone(lead, pi, runId.current)}>Tentar de novo</button>}
                {phase === "error" && !lead && <button type="button" className={btnPrimary} onClick={() => void nextLead(runId.current)}>Sortear de novo</button>}
                <button type="button" className={btnGhost} onClick={() => void stop()}>Sair</button>
              </div>
            </div>
          )}
          {lead && phone && phase !== "loading" && phase !== "empty" && (
            <>
              <div className="space-y-1.5 text-center">
                <p className="flex items-center justify-center gap-2 text-sm text-muted"><Building2 size={15} aria-hidden /> {lead.tradeName && lead.tradeName.toLowerCase() !== lead.company.toLowerCase() ? lead.tradeName : lead.company}{lead.city ? <><MapPin size={14} aria-hidden /> {lead.city}/{lead.uf}</> : null}</p>
                <p className="figure text-5xl font-bold tracking-wide">{fmtPhone(phone.value)}</p>
                <p className="text-sm text-muted">Número {pi + 1} de {lead.phones.length}{phone.person ? ` · ${phone.person}` : lead.contactName ? ` · ${lead.contactName}` : ""}{phone.check ? " · conferir número" : ""}</p>
                <p className="text-sm font-semibold" role="status">{phase === "wait" ? <span className="inline-flex items-center gap-2 text-muted"><Loader2 size={15} className="animate-spin" aria-hidden /> {waitMsg}</span> : answered ? <span className="text-ok">Atendeu. É gente ou é gravação?</span> : ringing ? <span className="inline-flex items-center gap-2 text-accent"><Phone size={15} className="script-shake" aria-hidden /> Chamando…</span> : call?.endedAt ? <span className="text-muted">Chamada encerrada</span> : <span className="text-muted">Pronto para ligar</span>}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {phase === "dial" && !auto && !call && <button type="button" className={`${btnPrimary} sm:col-span-2 !min-h-14 text-lg`} onClick={() => void dialPhone(lead, pi, runId.current)}><Phone size={20} aria-hidden /> Ligar</button>}
                <button type="button" disabled={busy} onClick={bite} className={`${btn} sm:col-span-2 !min-h-24 bg-ok text-2xl font-extrabold text-white shadow-lg hover:brightness-110 ${answered ? "animate-pulse" : ""}`}><Zap size={26} aria-hidden /> Fisgou <kbd className="rounded bg-white/20 px-2 text-sm">F</kbd></button>
                <button type="button" disabled={busy} onClick={() => void miss("voicemail")} className={`${btn} bg-sunk hover:bg-accent/10`}><Voicemail size={18} aria-hidden /> Caixa postal <kbd className="rounded bg-black/10 px-1.5 text-xs">C</kbd></button>
                <button type="button" disabled={busy} onClick={() => void miss("ura")} className={`${btn} bg-sunk hover:bg-accent/10`}>URA / menu <kbd className="rounded bg-black/10 px-1.5 text-xs">U</kbd></button>
                <button type="button" disabled={busy} onClick={() => void miss("none")} className={`${btn} bg-sunk hover:bg-accent/10`}><PhoneOff size={18} aria-hidden /> Não atendeu <kbd className="rounded bg-black/10 px-1.5 text-xs">N</kbd></button>
                <button type="button" disabled={busy} onClick={() => void miss("wrong")} className={`${btn} bg-sunk hover:bg-accent/10`}>Número errado <kbd className="rounded bg-black/10 px-1.5 text-xs">E</kbd></button>
                <button type="button" disabled={busy} onClick={() => void skip()} className={`${btn} border border-dashed border-line text-sm font-semibold text-muted hover:bg-sunk sm:col-span-2`}><SkipForward size={16} aria-hidden /> Pular este lead <kbd className="rounded bg-black/10 px-1.5 text-xs">P</kbd></button>
              </div>
              {busy && <p className="flex items-center justify-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" aria-hidden /> Registrando e liberando o ramal…</p>}
            </>
          )}
        </main>
        <footer className="grid grid-cols-5 gap-px border-t border-line bg-line text-center text-xs">
          {([["Ligações", tally.calls], ["Fisgadas", tally.bites], ["Não atendeu", tally.none], ["Caixa postal", tally.voicemail], ["URA", tally.ura]] as const).map(([l, n]) => <div key={l} className="bg-panel py-2"><b className="figure block text-lg">{n}</b><span className="text-muted">{l}</span></div>)}
        </footer>
      </div>
    </Portal>
  );
}
