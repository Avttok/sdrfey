"use client";

import { Ban, Building2, ChevronDown, ChevronUp, Flame, Loader2, Maximize2, MapPin, Minimize2, PhoneOff, SkipForward, Square, Voicemail, X, Zap } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BurnerPhone } from "@/components/burner-phone";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Portal } from "@/components/portal";
import { TaskForLead } from "@/components/task-for-lead";
import { useToast } from "@/components/toast";
import { useVocall } from "@/components/vocall-provider";
import { btnGhost, btnPrimary } from "@/components/ui";
import { fmtPhone } from "@/lib/format";
import { clearBurnSession, setBurnSession, setBurnStart, takeBurnResume, type BurnTally } from "@/lib/burn-handoff";
import { BurnerHero } from "@/components/burner-hero";
import { burnerZero, publishBurner, useBurner, type BurnerApi } from "@/lib/burner-store";
import { myAtendimentoOptionsAction } from "@/modules/eox/user-actions";
import { onIdle } from "@/lib/idle";
import { qtrace } from "@/lib/qual-trace";
import { canQualifyHere, QuickQualifyForm, saveQuickQualify, settleBeforeSend, useAtendimentoOptions } from "@/components/quick-qualify";
import { touchOutcomeFor } from "@/config/eox-atendimento";
import { announceDone, settleTouch, trackTouch } from "@/lib/touch-bus";
import { skipAction } from "@/modules/leads/actions";
import { burnLogAction, burnMissAction, burnNextAction, burnReleaseAction, type BurnArea, type BurnLead } from "@/modules/burner/actions";
import { finishSalesShuffleAction } from "@/modules/sales/actions";
import { resolveTouchAction, startTouchAction } from "@/modules/touches/actions";
import { parseEoxUrl } from "@/modules/vocall/eox";

type Tally = BurnTally;
const ZERO: Tally = burnerZero;
const tallyMeta = (t: Tally) => ({ leads: t.leads, ligacoes: t.calls, atendidas: t.bites, nao_atendeu: t.none, caixa_postal: t.voicemail, ura: t.ura, errado: t.wrong });
type Kind = "none" | "voicemail" | "ura" | "wrong";
const OUT: Record<Kind, { outcome: string; central: string }> = { none: { outcome: "nao_atendeu", central: "Não atendeu" }, voicemail: { outcome: "caixa_postal", central: "Caixa postal" }, ura: { outcome: "ura", central: "URA" }, wrong: { outcome: "numero_errado", central: "Não atendeu" } };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));


/**
 * Motor do Dial Burner: um Shuffler ultra rápido que roda em segundo plano (fica no layout, não some ao trocar de página).
 * Sorteia leads (mesmas regras do Shuffler), liga para os números em sequência e só abre o atendimento quando um contato atende.
 * Só para quando a pessoa para (Sair/Parar) ou quando "Atendeu" leva ao atendimento; ao terminar o atendimento, a rodada retoma.
 */
export function BurnerEngine({ areas }: { areas: { sdr: boolean; vendas: boolean } }) {
  const vocall = useVocall();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const [running, setRunning] = useState(false);
  const [area, setArea] = useState<BurnArea | null>(null);
  const [expanded, setExpanded] = useState(false);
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
  const areaRef = useRef<BurnArea>("sdr"); if (area) areaRef.current = area;
  const autoRef = useRef(true); autoRef.current = auto;
  const tallyRef = useRef<Tally>(ZERO); tallyRef.current = tally;
  const touchId = useRef<number | null>(null);
  const alive = useRef(true);
  const runningRef = useRef(false); runningRef.current = running;
  const phaseRef = useRef<string>("loading"); phaseRef.current = phase;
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
  const nextLead = useCallback(async (run: number, a: BurnArea) => {
    setPhase("loading"); setLead(null); setPi(0);
    const r = await burnNextAction(a);
    if (!alive.current || run !== runId.current) return;
    if (!r.ok) { setPhase(r.empty ? "empty" : "error"); setMsg(r.message); return; }
    setTally((t) => ({ ...t, leads: t.leads + 1 }));
    setLead(r.lead); setPi(0);
    if (autoRef.current) void dialPhone(r.lead, 0, run); else setPhase("dial");
  }, [dialPhone]);

  const start = (a: BurnArea, opts?: { expanded?: boolean }) => {
    if (running) { if (opts?.expanded) setExpanded(true); return; }
    if (!areas[a]) { toast("warn", "Você não tem acesso ao Dial Burner desta área."); return; }
    if (!vocall.configured) { toast("warn", "O VocallPhone não está configurado para você (agente e ramal)."); return; }
    areaRef.current = a; setArea(a); setExpanded(opts?.expanded ?? false);
    setTally(ZERO); setRunning(true); runId.current += 1; void burnLogAction(a, "iniciou", null).catch(() => null); void nextLead(runId.current, a);
  };

  // terminou um atendimento que veio do Dial Burner: a rodada retoma de onde parou (placar guardado) e sorteia o próximo
  useEffect(() => {
    if (running) return;
    const a: BurnArea | null = pathname.startsWith("/dial-burner-vendas") ? "vendas" : pathname.startsWith("/dial-burner") ? "sdr" : null;
    if (!a) return;
    const t = takeBurnResume(a);
    if (!t) return;
    if (!vocall.configured) { toast("warn", "O VocallPhone não está pronto: toque em Começar para retomar o Dial Burner."); return; }
    areaRef.current = a; setArea(a); setExpanded(true); setTally(t); setRunning(true); runId.current += 1;
    void burnLogAction(a, "retomou", null, tallyMeta(t)).catch(() => null);
    void nextLead(runId.current, a);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Desliga a chamada em andamento (se houver) e espera ela acabar. */
  const hangUp = async () => {
    const v = vc.current;
    if (v.call && !v.call.endedAt) { await v.hangupCall(); for (let n = 0; n < 16 && vc.current.call && !vc.current.call.endedAt; n++) await sleep(250); }
  };

  /** Registra o resultado do número atual (toque), qualifica na central e libera o ramal. */
  const settle = async (kind: Kind, pre?: { central: string; outcome: string }) => {
    const l = leadRef.current; const p = l?.phones[piRef.current];
    if (!l || !p) return;
    await hangUp();
    const hungAt = Date.now(); // se a central ainda não marcou o fim, conta daqui
    const info = vc.current.call?.info ?? null;
    const o = OUT[kind];
    let id = touchId.current;
    if (id == null) { const t = await startTouchAction({ leadId: l.id, channel: "call", target: p.value, personId: null }).catch(() => null); id = t && t.ok ? t.id : null; }
    if (id != null) {
      const r = await resolveTouchAction({ id, outcome: pre?.outcome ?? o.outcome, personId: null, note: "Dial Burner", durationSec: info?.talkSec ?? null, retryDays: null, ringSec: info?.ringSec ?? null, endCause: info?.cause ?? null, recording: info?.recording ?? null }).catch(() => ({ ok: false }));
      if (r.ok) { announceDone({ id, leadId: l.id, channel: "call", target: p.value, outcome: pre?.outcome ?? o.outcome, by: "burner" }); settleTouch(id, false); }
    }
    touchId.current = null;
    // igual ao discador: com qualificação pendente na EOX, grava o Atendimento pelo sistema (acesso pessoal) e manda o resultado à central
    let central: string = pre?.central ?? o.central;
    for (let n = 0; n < 32 && vc.current.checking; n++) await sleep(250); // espera a central dizer se há qualificação
    const qc = vc.current.call;
    if (!pre && qc?.qualUrl) {
      const opts = await myAtendimentoOptionsAction().catch(() => null);
      if (opts?.ok) {
        await settleBeforeSend(qc.endedAt ?? hungAt); // igual ao discador: nunca enviar na hora
        const q = await saveQuickQualify(kind, { opts, qualUrl: qc.qualUrl, telefone: qc.telefone, nome: l.tradeName ?? l.company });
        if (q.ok && q.resultado) { central = q.resultado; if (q.warn) toast("warn", q.warn); }
        else if (!q.ok) toast("warn", `${q.message ?? "A EOX não salvou o atendimento."} Segui sem salvar na EOX.`);
      }
    }
    // igual ao discador: se a central não confirmar a liberação, tenta mais uma vez
    try { const ok = await vc.current.release(central); if (!ok) { await sleep(2000); await vc.current.release(central); } } catch { /* segue: o laço de ligação espera o ramal */ }
    vc.current.dismiss(); vc.current.setPanel(false);
    setTally((t) => ({ ...t, [kind]: t[kind] + 1 }));
  };

  /**
   * O resultado foi marcado no discador flutuante (mesma ligação): o Dial Burner reconhece, conta no placar,
   * libera o ramal se o discador ainda não liberou e segue para o próximo número, sem registrar de novo.
   */
  const adopt = async (kind: Kind) => {
    if (busy || !leadRef.current) return;
    setBusy(true); handled.current = vc.current.call?.since ?? handled.current;
    try {
      await sleep(800); // o discador costuma liberar o ramal logo em seguida
      if (vc.current.call) { try { await vc.current.release(OUT[kind].central); } catch { /* o laço de ligação espera o ramal */ } vc.current.dismiss(); vc.current.setPanel(false); }
      touchId.current = null;
      setTally((t) => ({ ...t, [kind]: t[kind] + 1 }));
      await advance();
    } finally { if (alive.current) setBusy(false); }
  };
  const adoptRef = useRef(adopt); adoptRef.current = adopt;
  const biteRef = useRef(() => {}); biteRef.current = () => bite();
  const lastCall = useRef<{ since: number; answered: boolean; digits: string } | null>(null);
  if (call) lastCall.current = { since: call.since, answered: !!call.answered, digits: call.telefone.replace(/\D/g, "") };

  // resultado marcado no discador flutuante para o número que o Dial Burner está ligando
  useEffect(() => {
    const MAP: Record<string, Kind> = { caixa_postal: "voicemail", nao_atendeu: "none", ura: "ura", numero_errado: "wrong" };
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ leadId: number; channel: string; target: string; outcome: string; by?: string }>).detail;
      const l = leadRef.current, p = l?.phones[piRef.current];
      if (!d || d.by === "burner" || d.channel !== "call" || !l || !p || d.leadId !== l.id || d.target.replace(/\D/g, "").slice(-8) !== p.value.slice(-8)) return;
      if (!runningRef.current || phaseRef.current !== "dial") return;
      const k = MAP[d.outcome];
      if (k) void adoptRef.current(k); else biteRef.current(); // outro resultado = alguém falou: abre o atendimento
    };
    window.addEventListener("fey:touch-done", h); return () => window.removeEventListener("fey:touch-done", h);
  }, []);

  // o discador fechou a ligação (ex.: qualificou na EOX e liberou o ramal) sem o Dial Burner ter feito nada: segue em frente
  const hadCall = useRef<number | null>(null);
  useEffect(() => {
    if (call) { hadCall.current = call.since; return; }
    const since = hadCall.current; hadCall.current = null;
    if (since == null || !running || phase !== "dial" || busy || handled.current === since || !phone) return;
    const lc = lastCall.current;
    if (!lc || lc.since !== since || lc.digits.slice(-8) !== phone.value.slice(-8)) return;
    handled.current = since;
    if (lc.answered) { setBusy(true); void (async () => { try { touchId.current = null; setTally((t) => ({ ...t, bites: t.bites + 1 })); await advance(); } finally { if (alive.current) setBusy(false); } })(); }
    else void adoptRef.current("none");
  }, [call]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Próximo número do mesmo lead ou, acabando os números, devolve o lead e sorteia outro. */
  const advance = async () => {
    const l = leadRef.current; if (!l) return;
    const run = runId.current;
    if (piRef.current + 1 < l.phones.length) { setPi(piRef.current + 1); if (autoRef.current) await dialPhone(l, piRef.current + 1, run); else setPhase("dial"); return; }
    if (l.area === "sdr") await burnMissAction(l.id).catch(() => null);
    else if (l.shuffleId != null) await finishSalesShuffleAction(l.shuffleId, "no_answer", "Dial Burner · ninguém atendeu").catch(() => null);
    await nextLead(run, areaRef.current);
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
    const t = { ...tally, bites: tally.bites + 1 };
    setTally(t);
    void burnLogAction(lead.area, "atendeu", lead.id, { telefone: phone?.value ?? "", numero: pi + 1, de: lead.phones.length, ...tallyMeta(tally) }).catch(() => null);
    if (phone) setBurnStart({ leadId: lead.id, area: lead.area, phone: phone.value });
    setBurnSession(lead.area, t);
    toast("ok", "Atendeu! Abrindo o atendimento…");
    setRunning(false); setBusy(false);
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
      await nextLead(run, areaRef.current);
    } finally { if (alive.current) setBusy(false); }
  };

  const stop = async () => {
    runId.current += 1; setRunning(false); setExpanded(false); clearBurnSession();
    const l = leadRef.current;
    void burnLogAction(areaRef.current, "saiu", l?.id ?? null, tallyMeta(tally)).catch(() => null);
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

  // ligação ATENDIDA que acabou e a pessoa não fez nada em 15 s: o padrão é "Não atendeu" (registra e segue)
  const idleDone = useRef<number | null>(null);
  const missRef = useRef(miss); missRef.current = miss;
  useEffect(() => {
    if (!running || phase !== "dial" || !call?.endedAt || !call.answered || handled.current === call.since || idleDone.current === call.since || !phone || busy) return;
    if (call.telefone.replace(/\D/g, "").slice(-8) !== phone.value.slice(-8)) return;
    const since = call.since;
    return onIdle(15_000, () => { if (idleDone.current === since || handled.current === since) return; idleDone.current = since; handled.current = since; qtrace("burner: 15 s sem ação, Não atendeu automático", { since }); void missRef.current("none"); });
  }, [running, phase, call?.since, !!call?.endedAt, !!call?.answered, busy, phone?.value]); // eslint-disable-line react-hooks/exhaustive-deps

  // atalhos (só com o painel cheio aberto, para não atrapalhar quem digita em outra tela): A atendeu · C caixa postal · U URA · N não atendeu · E número errado · P pular lead
  useEffect(() => {
    if (!running || !expanded) return;
    const h = (e: KeyboardEvent) => {
      if (wrongAsk) return;
      if (e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? "")) return;
      const k = e.key.toLowerCase();
      if (k === "a") bite(); else if (live && "cune".includes(k)) return; else if (k === "c") void miss("voicemail"); else if (k === "u") void miss("ura"); else if (k === "n") void miss("none"); else if (k === "e") setWrongAsk(true); else if (k === "p") void skip();
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const name = lead ? (lead.tradeName && lead.tradeName.toLowerCase() !== lead.company.toLowerCase() ? lead.tradeName : lead.company) : null;

  // publica o estado para as outras telas (Dial Burner, discador flutuante)
  const api: BurnerApi = { start, stop: () => void stop(), setExpanded, setAuto };
  useEffect(() => {
    publishBurner({ running, area, expanded, leadName: name, phoneLabel: lead && phone ? `${fmtPhone(phone.value)} · ${pi + 1}/${lead.phones.length}` : null, phase, tally, auto, areas, configured: vocall.configured }, api);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // painel do discador dentro da barra: qualificar (formulário completo) e todos os resultados, sem sair da tela em que está
  const [det, setDet] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const qualifying = (busy || formBusy) && !!call?.endedAt && !live; // transição "Qualificando…" até seguir
  const qopts = useAtendimentoOptions(running && !!call);
  const qualifiedHere = async (val: string) => {
    if (busy || !lead) return;
    setBusy(true);
    try {
      const lbl = qopts?.resultado?.find((p) => p.value === val)?.label ?? val;
      handled.current = call?.since ?? handled.current;
      // o formulário já gravou o Atendimento na EOX: só registra o toque, libera o ramal e segue (sem gravar de novo)
      await settle("none", { central: val, outcome: touchOutcomeFor(lbl) ?? "nao_atendeu" });
      await advance();
      setDet(false);
    } finally { if (alive.current) setBusy(false); }
  };
  useEffect(() => { if (running && call?.endedAt && call.answered) setDet(true); }, [running, call?.since, !!call?.endedAt, !!call?.answered]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!running) return null;
  const barBtn = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold transition active:scale-[0.97] disabled:opacity-50";
  if (!expanded) {
    const dialing = phase === "dial" && live;
    return (
      <div className="embed-hide fixed bottom-5 left-1/2 z-[63] w-[min(96vw,46rem)] -translate-x-1/2 lg:left-[calc(50%+3rem)] rounded-2xl border border-orange-400/40 bg-gradient-to-br from-[#2a0f08]/95 to-[#4a1a0c]/95 p-3 text-white shadow-2xl backdrop-blur" role="region" aria-label="Dial Burner em andamento">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-grad text-[color:var(--on-accent,#fff)] shadow-md"><Flame size={20} aria-hidden />{dialing && <span aria-hidden className="absolute inset-0 animate-ping rounded-xl bg-accent/30" />}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight">{phase === "loading" ? "Sorteando o próximo lead…" : phase === "empty" ? "Fim dos leads por agora" : phase === "error" ? msg || "Opa" : name}</p>
            <p className="truncate text-xs text-white/70">{phase === "wait" ? waitMsg : lead && phone ? `${fmtPhone(phone.value)} · número ${pi + 1} de ${lead.phones.length}${dialing ? (call?.answered ? " · atendida!" : " · chamando") : ""}` : "Dial Burner"} · {tally.calls} lig. · {tally.bites} atend.</p>
          </div>
          {lead && phone && phase !== "loading" && phase !== "empty" && (
            <>
              <button type="button" disabled={busy} onClick={bite} className={`${barBtn} bg-emerald-500 text-white hover:brightness-110 ${call?.answered && live ? "burn-flash" : ""}`}><Zap size={16} aria-hidden /> Atendeu</button>
              <button type="button" disabled={busy || live} onClick={() => void miss("none")} className={`${barBtn} bg-white/10 hover:bg-white/20`} title="Não atendeu"><PhoneOff size={16} aria-hidden /><span className="hidden sm:inline">Não atendeu</span></button>
              <button type="button" disabled={busy || live} onClick={() => void miss("voicemail")} className={`${barBtn} bg-white/10 hover:bg-white/20`} title="Caixa postal"><Voicemail size={16} aria-hidden /></button>
              <button type="button" disabled={busy} onClick={() => void skip()} className={`${barBtn} bg-white/10 hover:bg-white/20`} title="Pular este lead"><SkipForward size={16} aria-hidden /></button>
            </>
          )}
          {phase === "error" && lead && <button type="button" className={`${barBtn} bg-white/15 hover:bg-white/25`} onClick={() => void dialPhone(lead, pi, runId.current)}>Tentar de novo</button>}
          {phase === "error" && !lead && <button type="button" className={`${barBtn} bg-white/15 hover:bg-white/25`} onClick={() => void nextLead(runId.current, areaRef.current)}>Sortear de novo</button>}
          {lead && phone && phase === "dial" && <button type="button" onClick={() => setDet((v) => !v)} aria-expanded={det} className={`${barBtn} bg-white/10 hover:bg-white/20`} title={det ? "Recolher o discador" : "Abrir o discador (qualificar e resultados)"}>{det ? <ChevronDown size={16} aria-hidden /> : <ChevronUp size={16} aria-hidden />}</button>}
          <button type="button" onClick={() => setExpanded(true)} className={`${barBtn} bg-white/10 hover:bg-white/20`} title="Abrir o painel cheio"><Maximize2 size={16} aria-hidden /></button>
          <button type="button" onClick={() => void stop()} className={`${barBtn} bg-rose-600 hover:bg-rose-500`} title="Parar o Dial Burner"><Square size={15} aria-hidden /> Parar</button>
        </div>
        <ConfirmDialog open={wrongAsk} tone="warn" icon={Ban} title="Marcar o número como inválido?" confirmLabel="Sim, marcar como inválido" onCancel={() => setWrongAsk(false)} onConfirm={() => { setWrongAsk(false); void miss("wrong"); }}>
          <span className="block space-y-2"><b className="block text-ink">{phone ? fmtPhone(phone.value) : ""}</b><span className="block">O número <b>não será excluído</b> do cadastro: ele só deixa de aparecer nas próximas interações.</span></span>
        </ConfirmDialog>
        {det && lead && phone && phase === "dial" && (
          <>
          {qualifying && (
            <div role="status" className="mt-3 flex flex-col items-center justify-center gap-3 border-t border-white/10 py-8 text-center">
              <Loader2 size={26} className="animate-spin" aria-hidden />
              <p className="text-base font-bold">Qualificando…</p>
            </div>
          )}
          <div className={qualifying ? "hidden" : "mt-3 space-y-3 border-t border-white/10 pt-3"}>
            <p className="text-xs text-white/70">{live ? (call?.answered ? "Em conversa…" : "Chamando…") : call?.endedAt ? "Ligação encerrada: escolha como foi." : "Aguardando a ligação…"}</p>
            {!live && call?.endedAt && call.qualUrl && qopts?.ok && qopts.form !== false && canQualifyHere(qopts, call.qualUrl) && (
              <div className="rounded-2xl bg-white/5 p-1 text-ink [&_*]:text-inherit">
                <QuickQualifyForm endedAt={call.endedAt} qualUrl={call.qualUrl} telefone={call.telefone} empresa={name} opts={qopts} onSaved={(v) => void qualifiedHere(v)} onBusy={setFormBusy} />
              </div>
            )}
            {!live && (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => void miss("none")} className={`${barBtn} bg-white/10 hover:bg-white/20`}><PhoneOff size={16} aria-hidden /> Não atendeu</button>
                <button type="button" disabled={busy} onClick={() => void miss("voicemail")} className={`${barBtn} bg-white/10 hover:bg-white/20`}><Voicemail size={16} aria-hidden /> Caixa postal</button>
                <button type="button" disabled={busy} onClick={() => void miss("ura")} className={`${barBtn} bg-white/10 hover:bg-white/20`}>URA</button>
                <button type="button" disabled={busy} onClick={() => setWrongAsk(true)} className={`${barBtn} bg-white/10 hover:bg-white/20`}><Ban size={16} aria-hidden /> Número errado</button>
              </div>
            )}
          </div>
          </>
        )}
      </div>
    );
  }
  const answered = !!call?.answered && live;
  const hex = "";
  const btn = "flex min-h-14 items-center justify-center gap-2 rounded-2xl text-base font-bold transition active:scale-[0.97] disabled:opacity-50";
  const kbd = "rounded bg-black/10 px-1.5 text-xs";
  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex flex-col bg-bg text-ink">
        <header className="flex items-center gap-3 border-b border-line px-5 py-3">
          <span className={`grid size-10 place-items-center rounded-xl bg-grad text-[color:var(--on-accent,#fff)] shadow-md${hex}`}><Flame size={20} aria-hidden /></span>
          <div className="min-w-0 flex-1"><p className="display text-lg leading-tight">Dial Burner · {area === "vendas" ? "Vendedor" : "Operador"}</p><p className="text-xs text-muted">{tally.leads} lead(s) · {tally.calls} ligações · {tally.bites} atendida(s)</p></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Ligar sozinho</label>
          <button type="button" onClick={() => setExpanded(false)} className={btnGhost} title="Continua ligando em segundo plano"><Minimize2 size={16} aria-hidden /> Minimizar</button>
          <button type="button" onClick={() => void stop()} className={btnGhost}><X size={16} aria-hidden /> Parar</button>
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
                  {phase === "error" && !lead && <button type="button" className={btnPrimary} onClick={() => void nextLead(runId.current, areaRef.current)}>Sortear de novo</button>}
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
                  <button type="button" disabled={busy || live} onClick={() => void miss("voicemail")} className={`${btn} bg-sunk hover:bg-accent/10`}><Voicemail size={18} aria-hidden /> Caixa postal <kbd className={kbd}>C</kbd></button>
                  <button type="button" disabled={busy || live} onClick={() => void miss("ura")} className={`${btn} bg-sunk hover:bg-accent/10`}>URA / menu <kbd className={kbd}>U</kbd></button>
                  <button type="button" disabled={busy || live} onClick={() => void miss("none")} className={`${btn} bg-sunk hover:bg-accent/10`}><PhoneOff size={18} aria-hidden /> Não atendeu <kbd className={kbd}>N</kbd></button>
                  <button type="button" disabled={busy || live} onClick={() => setWrongAsk(true)} className={`${btn} bg-sunk hover:bg-accent/10`}>Número errado <kbd className={kbd}>E</kbd></button>
                  <button type="button" disabled={busy} onClick={() => void skip()} className={`${btn} border border-dashed border-line text-sm font-semibold text-muted hover:bg-sunk sm:col-span-2`}><SkipForward size={16} aria-hidden /> Pular este lead <kbd className={kbd}>P</kbd></button>
                </div>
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

/** Página do Dial Burner: tela inicial (ou a rodada em andamento, que roda em segundo plano no motor global). */
export function DialBurner({ area }: { area: BurnArea }) {
  const { view, api } = useBurner();
  const mine = view.running && view.area === area;
  const other = view.running && view.area !== area;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {other && <p className="rounded-xl bg-sunk px-3 py-2 text-sm text-muted">Há uma rodada do Dial Burner de outra área em andamento. Pare-a pela barra no rodapé para iniciar esta.</p>}
      <BurnerHero area={area} auto={view.auto} onAuto={api.setAuto} last={view.tally.calls > 0 && !view.running ? view.tally : null}
        running={mine} onOpen={() => api.setExpanded(true)} onStart={() => api.start(area, { expanded: true })} />
    </div>
  );
}
