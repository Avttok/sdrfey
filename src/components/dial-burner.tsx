"use client";

import { Building2, ExternalLink, Flame, Loader2, Phone, PhoneOff, SkipForward, Voicemail, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { callNumber } from "@/components/call-number";
import { Portal } from "@/components/portal";
import { useToast } from "@/components/toast";
import { useVocall } from "@/components/vocall-provider";
import { btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { CHANNELS } from "@/config/touches";
import { fmtPhone } from "@/lib/format";
import { announceDone, settleTouch } from "@/lib/touch-bus";
import { resolveTouchAction, startTouchAction } from "@/modules/touches/actions";
import { lookupPhoneAction, type PhoneLead } from "@/modules/vocall/lookup";

type Item = { digits: string; source: string };
type Tally = { answered: number; none: number; voicemail: number; ura: number; skipped: number };
const KEY = "fey:dial-burner";

/** Uma linha = um número; depois de ; , ou tab vem de onde ele veio. */
function parse(text: string): Item[] {
  const seen = new Set<string>(); const out: Item[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([+()\d][\d\s().+-]{7,20})\s*(?:[;,\t]\s*(.*))?$/);
    if (!m) continue;
    const digits = m[1].replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    if (digits.length < 10 || digits.length > 11 || seen.has(digits)) continue;
    seen.add(digits); out.push({ digits, source: (m[2] ?? "").trim() });
  }
  return out;
}

export function DialBurner() {
  const vocall = useVocall();
  const toast = useToast();
  const [text, setText] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [i, setI] = useState(0);
  const [running, setRunning] = useState(false);
  const [auto, setAuto] = useState(true);
  const [tally, setTally] = useState<Tally>({ answered: 0, none: 0, voicemail: 0, ura: 0, skipped: 0 });
  const [lead, setLead] = useState<PhoneLead | null>(null);
  const [looking, setLooking] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialed, setDialed] = useState(false);
  const cur = items[i];
  const done = running && i >= items.length;
  const seq = useRef(0);

  useEffect(() => { try { const j = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (j?.items?.length && j.i < j.items.length) { setItems(j.items); setI(j.i); setTally(j.tally); } } catch { /* ok */ } }, []);
  useEffect(() => { try { if (items.length) localStorage.setItem(KEY, JSON.stringify({ items, i, tally })); else localStorage.removeItem(KEY); } catch { /* ok */ } }, [items, i, tally]);

  // reconhece o lead do número atual (de onde veio o contato)
  useEffect(() => {
    setLead(null); setAnswered(false); setDialed(false);
    if (!running || !cur) return;
    const n = ++seq.current; setLooking(true);
    lookupPhoneAction(cur.digits).then((r) => { if (n === seq.current) setLead(r[0] ?? null); }).catch(() => undefined).finally(() => { if (n === seq.current) setLooking(false); });
  }, [running, cur?.digits]); // eslint-disable-line react-hooks/exhaustive-deps

  const dial = async () => {
    if (!cur || busy) return;
    setDialed(true);
    await callNumber(cur.digits, lead ? lead.tradeName ?? lead.company : cur.digits, toast, vocall, lead ? { id: lead.id, eoxUrl: lead.eoxUrl, eoxInfo: lead.eoxInfo } : undefined, null);
  };
  // com a opção ligada, cada número novo já sai sozinho
  useEffect(() => { if (running && auto && cur && !looking && !dialed && !answered) void dial(); }, [running, auto, cur?.digits, looking]); // eslint-disable-line react-hooks/exhaustive-deps

  const record = async (outcome: string) => {
    if (!lead || !cur) return;
    const t = await startTouchAction({ leadId: lead.id, channel: "call", target: cur.digits, personId: null }).catch(() => null);
    if (!t || !t.ok || !("id" in t)) return;
    const r = await resolveTouchAction({ id: t.id, outcome, personId: null, note: cur.source ? `Dial Burner · ${cur.source}` : "Dial Burner", durationSec: null, retryDays: null }).catch(() => ({ ok: false }));
    if (r.ok) { announceDone({ id: t.id, leadId: lead.id, channel: "call", target: cur.digits, outcome }); settleTouch(t.id, false); }
  };
  const next = async (kind: keyof Tally, outcome?: string) => {
    setBusy(true);
    try {
      if (outcome) await record(outcome);
      setTally((t) => ({ ...t, [kind]: t[kind] + 1 }));
      if (kind !== "answered") { try { await vocall.release(kind === "voicemail" ? "Caixa postal" : kind === "ura" ? "URA" : "Não atendeu"); vocall.dismiss(); } catch { /* segue */ } }
      setI((n) => n + 1);
    } finally { setBusy(false); }
  };
  const start = () => { const list = parse(text); if (!list.length) { toast("warn", "Cole ao menos um telefone válido (DDD + número), um por linha."); return; } setItems(list); setI(0); setTally({ answered: 0, none: 0, voicemail: 0, ura: 0, skipped: 0 }); setRunning(true); };
  const stop = () => { setRunning(false); };
  const reset = () => { setItems([]); setI(0); setRunning(false); setText(""); };

  const total = items.length;
  const pct = total ? Math.round((Math.min(i, total) / total) * 100) : 0;
  const called = useMemo(() => tally.answered + tally.none + tally.voicemail + tally.ura + tally.skipped, [tally]);

  if (!running) {
    return (
      <section className="card-surface space-y-4 rounded-3xl p-5">
        {items.length > 0 && i < items.length && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-accent/10 p-3 text-sm">
            <b>Lista em andamento:</b> {i} de {items.length} números. <button type="button" className={btnPrimary} onClick={() => setRunning(true)}><Flame size={16} aria-hidden /> Continuar</button>
            <button type="button" className={btnGhost} onClick={reset}>Descartar lista</button>
          </div>
        )}
        <label className="block text-sm font-medium">Números para correr <span className="font-normal text-muted">· um por linha; depois de “;” escreva de onde veio (ex.: 11 98888-7777; feira de maio)</span>
          <textarea className={`${inputCls} mt-1 min-h-48 font-mono`} value={text} onChange={(e) => setText(e.target.value)} placeholder={"(11) 98888-7777; indicação do João\n1133334444; lista de março"} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={`${btnPrimary} !px-6`} onClick={start}><Flame size={18} aria-hidden /> Começar a queimar</button>
          <span className="text-xs text-muted">{parse(text).length} números válidos</span>
        </div>
        <p className="text-xs text-muted">Precisa do VocallPhone conectado. Atendeu: abre de onde veio o número e você qualifica (a qualificação na EOX continua pelo botão do telefone, no canto). Não atendeu, Caixa postal ou URA: o sistema qualifica sozinho e liga para o próximo.</p>
      </section>
    );
  }

  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex flex-col bg-bg text-ink">
        <header className="flex items-center gap-3 border-b border-line px-5 py-3">
          <span className="grid size-10 place-items-center rounded-xl bg-grad text-on-accent"><Flame size={20} aria-hidden /></span>
          <div className="min-w-0 flex-1"><p className="display text-lg leading-tight">Dial Burner</p><p className="text-xs text-muted">{Math.min(i + 1, total)} de {total} · {called} feitas</p></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Ligar o próximo sozinho</label>
          <button type="button" onClick={stop} className={btnGhost}><X size={16} aria-hidden /> Sair</button>
        </header>
        <div className="h-1.5 bg-sunk"><div className="h-full bg-grad transition-all" style={{ width: `${pct}%` }} /></div>
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 overflow-y-auto p-6">
          {done || !cur ? (
            <div className="space-y-4 text-center">
              <p className="display text-3xl">Lista concluída</p>
              <button type="button" className={btnPrimary} onClick={reset}>Nova lista</button>
            </div>
          ) : (
            <>
              <div className="space-y-1 text-center">
                <p className="figure text-5xl font-bold tracking-wide">{fmtPhone(cur.digits)}</p>
                <p className="text-sm text-muted">{looking ? "Procurando de onde veio…" : lead ? <><Building2 size={14} aria-hidden className="mr-1 inline" />{lead.tradeName ?? lead.company}{lead.city ? ` · ${lead.city}/${lead.uf}` : ""}</> : cur.source ? `Origem: ${cur.source}` : "Número sem lead cadastrado"}</p>
              </div>
              {!answered ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {!dialed && !auto && <button type="button" className={`${btnPrimary} sm:col-span-2 !min-h-14 text-lg`} onClick={() => void dial()}><Phone size={20} aria-hidden /> Ligar</button>}
                  <button type="button" disabled={busy} onClick={() => setAnswered(true)} className="flex min-h-20 items-center justify-center gap-2 rounded-2xl bg-ok text-xl font-extrabold text-white shadow-lg transition hover:brightness-110 disabled:opacity-50 sm:col-span-2"><Phone size={24} aria-hidden /> Atendido</button>
                  <button type="button" disabled={busy} onClick={() => void next("none", "nao_atendeu")} className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-sunk text-base font-bold transition hover:bg-accent/10 disabled:opacity-50"><PhoneOff size={18} aria-hidden /> Não atendeu</button>
                  <button type="button" disabled={busy} onClick={() => void next("voicemail", "caixa_postal")} className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-sunk text-base font-bold transition hover:bg-accent/10 disabled:opacity-50"><Voicemail size={18} aria-hidden /> Caixa postal</button>
                  <button type="button" disabled={busy} onClick={() => void next("ura", "ura")} className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-sunk text-base font-bold transition hover:bg-accent/10 disabled:opacity-50">URA / menu</button>
                  <button type="button" disabled={busy} onClick={() => void next("skipped")} className="flex min-h-16 items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm font-semibold text-muted transition hover:bg-sunk disabled:opacity-50"><SkipForward size={16} aria-hidden /> Pular sem registrar</button>
                </div>
              ) : (
                <div className="space-y-4 rounded-3xl card-surface p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-accent">De onde veio este contato</p>
                  {lead ? (
                    <div className="space-y-2 text-sm">
                      <p className="text-xl font-bold">{lead.company}</p>
                      {lead.tradeName && <p className="text-muted">{lead.tradeName}</p>}
                      <p className="text-muted">{[lead.city && `${lead.city}/${lead.uf}`, lead.contactName && `${lead.contactName}${lead.roleTitle ? ` (${lead.roleTitle})` : ""}`, lead.ownerName && `responsável: ${lead.ownerName}`, lead.dealStage && `negociação: ${lead.dealStage}`].filter(Boolean).join(" · ")}</p>
                      {(() => { const ch = lead.channels.find((c) => c.value.replace(/\D/g, "").slice(-8) === cur.digits.slice(-8)); return <p>Número cadastrado via <b>{ch ? (ch.label ?? ch.origin) : "—"}</b>{ch?.person ? <> · contato <b>{ch.person}</b></> : null}{cur.source ? <> · lista: <b>{cur.source}</b></> : null}</p>; })()}
                      {lead.touch && <p className="text-muted">{lead.touch.attempts} ligação(ões) antes · últimas: {lead.touch.lastOutcome ?? "sem resultado"}</p>}
                      {lead.notes && <p className="rounded-xl bg-sunk px-3 py-2 text-muted">{lead.notes}</p>}
                      <div className="flex flex-wrap gap-2"><Link href={`/leads/${lead.id}`} target="_blank" className={btnGhost}><ExternalLink size={15} aria-hidden /> Abrir o lead</Link></div>
                    </div>
                  ) : <p className="text-sm text-muted">Número fora do cadastro.{cur.source ? <> Origem informada: <b>{cur.source}</b>.</> : null} Anote o que descobrir e qualifique.</p>}
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-muted">Como foi? (qualificação manual)</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {CHANNELS.call.outcomes.map((o) => <button key={o.key} type="button" disabled={busy} onClick={() => void next(o.reached ? "answered" : o.key === "ura" ? "ura" : o.key === "caixa_postal" ? "voicemail" : "none", o.key)} className="min-h-12 rounded-xl bg-sunk px-2 text-sm font-semibold transition hover:bg-accent/10 disabled:opacity-50">{o.label}</button>)}
                    </div>
                  </div>
                  {busy && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" aria-hidden /> Registrando…</p>}
                </div>
              )}
            </>
          )}
        </main>
        <footer className="grid grid-cols-5 gap-px border-t border-line bg-line text-center text-xs">
          {([["Atendidas", tally.answered], ["Não atendeu", tally.none], ["Caixa postal", tally.voicemail], ["URA", tally.ura], ["Puladas", tally.skipped]] as const).map(([l, n]) => <div key={l} className="bg-panel py-2"><b className="figure block text-lg">{n}</b><span className="text-muted">{l}</span></div>)}
        </footer>
      </div>
    </Portal>
  );
}
