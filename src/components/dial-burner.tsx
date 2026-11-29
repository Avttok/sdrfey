"use client";

import { Ban, Building2, Flame, Info, Loader2, MapPin, PhoneCall, PhoneOff, Shuffle, SkipForward, Voicemail, X, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BurnerPhone } from "@/components/burner-phone";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Portal } from "@/components/portal";
import { TaskForLead } from "@/components/task-for-lead";
import { glass, Mark, tile, Tile } from "@/components/theme-kit";
import { useToast } from "@/components/toast";
import { useVocall } from "@/components/vocall-provider";
import { btnGhost, btnPrimary } from "@/components/ui";
import { fmtPhone } from "@/lib/format";
import { setBurnStart } from "@/lib/burn-handoff";
import { announceDone, settleTouch, trackTouch } from "@/lib/touch-bus";
import { skipAction } from "@/modules/leads/actions";
import { burnLogAction, burnMissAction, burnNextAction, burnReleaseAction, type BurnArea, type BurnLead } from "@/modules/burner/actions";
import { finishSalesShuffleAction } from "@/modules/sales/actions";
import { resolveTouchAction, startTouchAction } from "@/modules/touches/actions";
import { parseEoxUrl } from "@/modules/vocall/eox";

type Tally = { leads: number; calls: number; bites: number; none: number; voicemail: number; ura: number; wrong: number };
const ZERO: Tally = { leads: 0, calls: 0, bites: 0, none: 0, voicemail: 0, ura: 0, wrong: 0 };
const tallyMeta = (t: Tally) => ({ leads: t.leads, ligacoes: t.calls, atendidas: t.bites, nao_atendeu: t.none, caixa_postal: t.voicemail, ura: t.ura, errado: t.wrong });
type Kind = "none" | "voicemail" | "ura" | "wrong";
const OUT: Record<Kind, { outcome: string; central: string }> = { none: { outcome: "nao_atendeu", central: "Não atendeu" }, voicemail: { outcome: "caixa_postal", central: "Caixa postal" }, ura: { outcome: "ura", central: "URA" }, wrong: { outcome: "numero_errado", central: "Não atendeu" } };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Dial Burner: um Shuffler ultra rápido. Sorteia leads do próprio sistema (mesmas regras do Shuffler), liga para os números de cada um
 * em sequência e só abre o atendimento quando um contato atende (atende de verdade). Quem não atende é registrado e o próximo já sai.
 */
export function DialBurner({ area }: { area: BurnArea }) {
  const vocall = useVocall();
  const toast = useToast();
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [lead, setLead] = useState<BurnLead | null>(null);
  const [pi, setPi] = useState(0);
  const [phase, setPhase] = useState<"loading" | "wait" | "dial" | "empty" | "error">("loading");
  const [waitMsg, setWaitMsg] = useState("");
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [wrongAsk, setWrongAsk] = useState(false);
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
    setTally(ZERO); setRunning(true); runId.current += 1; void burnLogAction(area, "iniciou", null).catch(() => null); void nextLead(runId.current);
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

  /** "Atendeu": o atendimento começa agora. A ligação continua; o contato do número fica aberto para o atendimento registrar. */
  const bite = () => {
    if (!lead || busy) return;
    setBusy(true); runId.current += 1;
    setTally((t) => ({ ...t, bites: t.bites + 1 }));
    void burnLogAction(lead.area, "atendeu", lead.id, { telefone: phone?.value ?? "", numero: pi + 1, de: lead.phones.length, ...tallyMeta(tally) }).catch(() => null);
    if (phone) setBurnStart({ leadId: lead.id, area: lead.area, phone: phone.value });
    toast("ok", "Atendeu! Abrindo o atendimento…");
    setRunning(false);
    router.push(lead.area === "sdr" ? "/atender" : "/shuffler-vendas");
  };

  const skip = async () => {
    if (busy || !lead) return;
    setBusy(true); const run = runId.current;
    try {
      if (live) await settle("none"); // desliga, registra o toque como "não atendeu" e libera o ramal (nada fica pendente)
      void burnLogAction(lead.area, "pulou", lead.id).catch(() => null);
      if (lead.area === "sdr") await skipAction(lead.id).catch(() => null);
      else if (lead.shuffleId != null) await finishSalesShuffleAction(lead.shuffleId, "skipped", "").catch(() => null);
      await nextLead(run);
    } finally { if (alive.current) setBusy(false); }
  };

  const stop = async () => {
    runId.current += 1; setRunning(false);
    const l = leadRef.current;
    void burnLogAction(area, "saiu", l?.id ?? null, tallyMeta(tally)).catch(() => null);
    if (live) { if (vc.current.call?.answered) await hangUp(); else await settle("none"); }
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

  // atalhos: A atendeu · C caixa postal · U URA · N não atendeu · E número errado · P pular lead
  useEffect(() => {
    if (!running) return;
    const h = (e: KeyboardEvent) => {
      if (wrongAsk) return;
      if (e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? "")) return;
      const k = e.key.toLowerCase();
      if (k === "a") bite(); else if (k === "c") void miss("voicemail"); else if (k === "u") void miss("ura"); else if (k === "n") void miss("none"); else if (k === "e") setWrongAsk(true); else if (k === "p") void skip();
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const accent = area === "sdr" ? "#f97316" : "#10b981";
  if (!running) {
    return (
      <section className="group relative overflow-hidden rounded-3xl border p-6 sm:p-8" style={glass(accent)}>
        <Mark icon={Flame} hex={accent} size={230} />
        <div className="relative space-y-6">
          <div className="flex items-center gap-4">
            <Tile icon={Flame} hex={accent} size="lg" />
            <div>
              <p className="display text-2xl leading-tight sm:text-3xl">Pronto para disparar?</p>
              <p className="text-sm text-muted">{area === "sdr" ? "Leads da Prospecção" : "Leads inativos"} · mesmas regras do Shuffler, sua lista ativa primeiro</p>
            </div>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {([[Shuffle, "Sorteia", "O próximo lead sai sozinho, já com os números em ordem."], [PhoneCall, "Liga em sequência", "Número por número. Não atendeu, caixa postal ou URA: registra e segue."], [Zap, "Atendeu? Atende", "O atendimento abre direto na etapa de Ligação."]] as const).map(([I, t, d], k) => (
              <li key={t} className="relative rounded-2xl bg-panel/60 p-4 ring-1 ring-line/70 backdrop-blur">
                <span className="absolute right-3 top-2 figure text-3xl font-extrabold opacity-10">{k + 1}</span>
                <span className="mb-2 grid size-9 place-items-center rounded-xl text-white shadow" style={{ background: tile(accent) }}><I size={17} aria-hidden /></span>
                <p className="font-bold leading-tight">{t}</p>
                <p className="mt-0.5 text-xs text-muted">{d}</p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={start} className="inline-flex min-h-14 items-center gap-2.5 rounded-2xl px-9 text-lg font-extrabold text-white shadow-xl transition hover:brightness-110 active:scale-[0.97]" style={{ background: tile(accent) }}><Flame size={22} aria-hidden /> Começar</button>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl bg-panel/60 px-4 py-3 text-sm ring-1 ring-line/70">
              <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              <span><b>Ligar sozinho</b> <span className="text-muted">· sem apertar Ligar a cada número</span></span>
            </label>
            {tally.calls > 0 && <span className="rounded-full bg-panel/60 px-3 py-1.5 text-xs text-muted ring-1 ring-line/70">Última rodada: <b className="text-ink">{tally.calls}</b> ligações · <b className="text-ink">{tally.bites}</b> atendida(s)</span>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line/60 pt-4 text-xs text-muted">
            {([["A", "atendeu"], ["C", "caixa postal"], ["U", "URA"], ["N", "não atendeu"], ["E", "número errado"], ["P", "pular lead"]] as const).map(([k, t]) => <span key={k} className="inline-flex items-center gap-1.5"><kbd className="figure grid min-w-6 place-items-center rounded-md bg-panel px-1.5 py-0.5 font-bold text-ink ring-1 ring-line">{k}</kbd>{t}</span>)}
          </div>
          <p className="flex items-start gap-2 text-xs text-muted"><Info size={14} className="mt-px shrink-0" aria-hidden /> Precisa do VocallPhone conectado e livre. O discador aparece dentro do Dial Burner. Depois de cada ligação o ramal leva uns 15 a 20 s para liberar.</p>
        </div>
      </section>
    );
  }

  const answered = !!call?.answered && live;
  const hex = area === "sdr" ? "from-orange-500 to-rose-600" : "from-emerald-500 to-teal-600";
  const btn = "flex min-h-14 items-center justify-center gap-2 rounded-2xl text-base font-bold transition active:scale-[0.97] disabled:opacity-50";
  const kbd = "rounded bg-black/10 px-1.5 text-xs";
  const name = lead ? (lead.tradeName && lead.tradeName.toLowerCase() !== lead.company.toLowerCase() ? lead.tradeName : lead.company) : null;
  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex flex-col bg-bg text-ink">
        <header className="flex items-center gap-3 border-b border-line px-5 py-3">
          <span className={`grid size-10 place-items-center rounded-xl bg-gradient-to-br ${hex} text-white shadow-md`}><Flame size={20} aria-hidden /></span>
          <div className="min-w-0 flex-1"><p className="display text-lg leading-tight">Dial Burner · {area === "sdr" ? "Operador" : "Vendedor"}</p><p className="text-xs text-muted">{tally.leads} lead(s) · {tally.calls} ligações · {tally.bites} atendida(s)</p></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Ligar sozinho</label>
          <button type="button" onClick={() => void stop()} className={btnGhost}><X size={16} aria-hidden /> Sair</button>
        </header>
        <main className="mx-auto grid w-full max-w-5xl flex-1 content-center gap-6 overflow-y-auto p-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
          <BurnerPhone phase={phase} waitMsg={waitMsg} digits={phone?.value ?? null} name={name} sub={lead && phone ? [`Número ${pi + 1} de ${lead.phones.length}`, phone.person ?? lead.contactName, phone.check ? "conferir número" : null].filter(Boolean).join(" · ") : null} onDial={lead && phone && !auto ? () => void dialPhone(lead, pi, runId.current) : undefined} busy={busy} />
          <div className="space-y-4">
            {phase === "loading" && <p className="flex items-center gap-2 text-muted"><Loader2 className="animate-spin" size={18} aria-hidden /> Sorteando o próximo lead…</p>}
            {(phase === "empty" || phase === "error") && (
              <div className="card-surface space-y-3 rounded-3xl p-5 text-center">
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
                <div key={lead.id} className="card-in card-surface space-y-1 rounded-3xl p-4">
                  <p className="flex items-center gap-2 text-lg font-bold leading-tight"><Building2 size={18} className="shrink-0 text-accent" aria-hidden /> {lead.company}</p>
                  <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">{lead.city && <span className="inline-flex items-center gap-1"><MapPin size={13} aria-hidden /> {lead.city}/{lead.uf}</span>}{lead.contactName && <span>{lead.contactName}{lead.roleTitle ? ` (${lead.roleTitle})` : ""}</span>}</p>
                  <div className="pt-1"><TaskForLead lead={{ id: lead.id, name: name ?? lead.company }} area={lead.area} kind="ligar" title={`Ligar de novo: ${name ?? lead.company}`} label="Tarefa para depois" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-sunk px-2.5 text-xs font-semibold hover:bg-accent/10" /></div>
                  <div className="flex flex-wrap gap-1.5 pt-1">{lead.phones.map((p, k) => <span key={p.value} className={`figure rounded-full px-2.5 py-0.5 text-xs transition ${k === pi ? "bg-accent text-on-accent font-bold" : k < pi ? "bg-sunk text-muted line-through" : "bg-sunk"}`}>{fmtPhone(p.value)}</span>)}</div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button type="button" disabled={busy} onClick={bite} className={`${btn} sm:col-span-2 !min-h-24 bg-ok text-2xl font-extrabold text-white shadow-lg hover:brightness-110 ${answered ? "burn-flash" : ""}`}><Zap size={26} aria-hidden /> Atendeu <kbd className="rounded bg-white/20 px-2 text-sm">A</kbd></button>
                  <button type="button" disabled={busy} onClick={() => void miss("voicemail")} className={`${btn} bg-sunk hover:bg-accent/10`}><Voicemail size={18} aria-hidden /> Caixa postal <kbd className={kbd}>C</kbd></button>
                  <button type="button" disabled={busy} onClick={() => void miss("ura")} className={`${btn} bg-sunk hover:bg-accent/10`}>URA / menu <kbd className={kbd}>U</kbd></button>
                  <button type="button" disabled={busy} onClick={() => void miss("none")} className={`${btn} bg-sunk hover:bg-accent/10`}><PhoneOff size={18} aria-hidden /> Não atendeu <kbd className={kbd}>N</kbd></button>
                  <button type="button" disabled={busy} onClick={() => setWrongAsk(true)} className={`${btn} bg-sunk hover:bg-accent/10`}>Número errado <kbd className={kbd}>E</kbd></button>
                  <button type="button" disabled={busy} onClick={() => void skip()} className={`${btn} border border-dashed border-line text-sm font-semibold text-muted hover:bg-sunk sm:col-span-2`}><SkipForward size={16} aria-hidden /> Pular este lead <kbd className={kbd}>P</kbd></button>
                </div>
                {busy && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" aria-hidden /> Registrando e liberando o ramal…</p>}
              </>
            )}
          </div>
        </main>
        <ConfirmDialog open={wrongAsk} tone="warn" icon={Ban} title="Marcar o número como inválido?" confirmLabel="Sim, marcar como inválido" onCancel={() => setWrongAsk(false)} onConfirm={() => { setWrongAsk(false); void miss("wrong"); }}>
          <span className="block space-y-2"><b className="block text-ink">{phone ? fmtPhone(phone.value) : ""}</b><span className="block">O número <b>não será excluído</b> do cadastro: ele só deixa de aparecer nas próximas interações (atendimentos, discador e Dial Burner).</span></span>
        </ConfirmDialog>
        <footer className="grid grid-cols-5 gap-px border-t border-line bg-line text-center text-xs">
          {([["Ligações", tally.calls], ["Atendidas", tally.bites], ["Não atendeu", tally.none], ["Caixa postal", tally.voicemail], ["URA", tally.ura]] as const).map(([l, n]) => <div key={l} className="bg-panel py-2"><b key={n} className="figure burn-pop block text-lg">{n}</b><span className="text-muted">{l}</span></div>)}
        </footer>
      </div>
    </Portal>
  );
}
