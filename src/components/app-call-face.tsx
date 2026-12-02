"use client";

import { Loader2, PhoneOff, RotateCw, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CallStage, initialsOf } from "@/components/call-stage";
import { useAtendimentoOptions } from "@/components/quick-qualify";
import { fmtPhone } from "@/lib/format";
import { hangupViaApp } from "@/lib/phone-app";
import { useToast } from "@/components/toast";

type Live = { telefone: string; since: number; answeredAt: number | null; name: string | null; leadId: number | null; record?: string | null };
type AppCall = { sourceuuid?: string | null; qualified?: boolean; id: number; at: number; telefone: string; answered: boolean; talkSec: number | null; ended: boolean; leadId: number | null; name: string | null; record: string | null; outcome: string | null };
type Qual = { id: number; target: string | null; status: string; error: string | null; attempts: number; resultado: string };
export type AppCallState = { live: Live | null; pending: AppCall | null; todo: number; quals: Qual[]; dismiss: () => void; done: string; setDone: (s: string, id?: number) => void; refresh: () => void };

/** A outra "face" do discador: o VocallPhone do computador avisa o SDR Fey (chamando, atendida, fim) e o discador mostra aqui, no mesmo lugar. */
export function useAppCall(enabled: boolean, siteTel: string | null = null): AppCallState {
  const [live, setLive] = useState<Live | null>(null);
  const [list, setList] = useState<AppCall[]>([]);
  const [seen, setSeen] = useState<number[]>([]);
  const siteRef = useRef<string | null>(null);
  siteRef.current = siteTel ? siteTel.replace(/\D/g, "").slice(-8) : null;
  const [quals, setQuals] = useState<Qual[]>([]);
  const [done, setDoneS] = useState("");
  const [hold, setHold] = useState<number | null>(null);
  const was = useRef(false);
  useEffect(() => { try { setSeen(JSON.parse(localStorage.getItem("app_call_seen_ids") ?? "[]") as number[]); } catch {} }, []);

  const calls = useCallback(async () => {
    try {
      const r = await fetch("/api/me/app-calls", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { calls?: AppCall[]; quals?: Qual[] };
      setQuals(j.quals ?? []);
      setList((j.calls ?? []).filter((x) => x.ended));
    } catch {}
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let off = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/me/app-calls?live=1", { cache: "no-store" });
        const j = (await r.json()) as { live?: Live | null };
        if (off) return;
        const nv = j.live ?? null;
        if (nv) was.current = true;
        else if (was.current) { was.current = false; void calls(); setTimeout(() => void calls(), 2500); }
        setLive(nv);
      } catch {}
    };
    const t = setInterval(tick, 2500); const c = setInterval(calls, 15_000);
    const f = setTimeout(() => { void tick(); void calls(); }, 1500);
    return () => { off = true; clearInterval(t); clearInterval(c); clearTimeout(f); };
  }, [enabled, calls]);

  // para fazer: ligação encerrada, de um lead com cadastro na EOX, ainda sem qualificação (nem pelo site, nem pelo app) e que a pessoa não dispensou.
  // A ligação que o próprio discador do site está tratando fica de fora (ele tem o seu Qualificar).
  const open = list.filter((x) => x.record && !x.qualified && !seen.includes(x.id) && !(siteRef.current && x.telefone.slice(-8) === siteRef.current));
  const pending = (hold != null ? list.find((x) => x.id === hold) : null) ?? open[0] ?? null;
  const dismiss = () => { if (!pending) return; const n = [...seen, pending.id].slice(-60); setSeen(n); try { localStorage.setItem("app_call_seen_ids", JSON.stringify(n)); } catch {} setDoneS(""); setHold(null); };
  return { live, pending: live ? null : pending, todo: open.length, quals, dismiss, done, setDone: (t, id) => { setDoneS(t); setHold(id ?? null); }, refresh: () => void calls() };
}

function Clock({ since }: { since: number }) {
  const [, t] = useState(0);
  useEffect(() => { const i = setInterval(() => t((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  const s = Math.max(0, Math.round((Date.now() - since) / 1000));
  return <span className="figure">{String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</span>;
}

const tile = "flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-sunk text-sm font-semibold transition hover:bg-accent/10";

export function AppCallFace({ app, onLead }: { app: AppCallState; onLead: (id: number) => void }) {
  const { live, pending, quals } = app;
  const opts = useAtendimentoOptions(!!pending);
  const [res, setRes] = useState("");
  const [mot, setMot] = useState("Contato inicial");
  const [des, setDes] = useState("Atendimento ao Cliente");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const lock = useRef(false);
  const toast = useToast();
  const [central, setCentral] = useState<{ id: string | null; done: boolean }>({ id: null, done: false });
  const pid = pending?.id ?? null, ptel = pending?.telefone ?? "";
  useEffect(() => {
    if (pid == null) return;
    let off = false; setCentral({ id: null, done: false });
    fetch("/api/vocall/qualificacao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ telefone: ptel }), cache: "no-store" })
      .then((r) => r.json()).then((j: { id?: string | null }) => { if (!off) setCentral({ id: j.id ?? null, done: true }); }).catch(() => { if (!off) setCentral({ id: null, done: true }); });
    return () => { off = true; };
  }, [pid, ptel]);

  if (live) {
    const talking = !!live.answeredAt;
    return (
      <div className="space-y-4">
        <CallStage state={talking ? "talking" : "ringing"} seed={live.name} status={talking ? "Em chamada" : "Chamando…"}>
          <div className="w-full space-y-0.5 text-center">
            {live.name && <p className="break-words text-xl font-bold leading-tight">{live.name}</p>}
            <p className="figure break-words text-sm text-white/75">{fmtPhone(live.telefone)}</p>
          </div>
          <span className="text-4xl font-bold"><Clock since={live.answeredAt ?? live.since} /></span>
        </CallStage>
        {live.leadId ? <button type="button" onClick={() => onLead(live.leadId!)} className={`${tile} w-full`}><UserRound size={18} className="text-accent" aria-hidden /> Abrir o lead</button> : null}
        <button type="button" onClick={async () => { const r = await hangupViaApp(); toast(r.ok ? "info" : "bad", r.ok ? "Pedido de desligar enviado ao VocallPhone." : r.reason ?? "Não consegui desligar."); }} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-danger text-base font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]"><PhoneOff size={18} aria-hidden /> Desligar</button>
      </div>
    );
  }
  if (!pending) return null;
  const c = pending;
  const mm = c.talkSec ? `${Math.floor(c.talkSec / 60)}:${String(c.talkSec % 60).padStart(2, "0")}` : "";
  const q = quals.find((x) => x.target && c.telefone.slice(-8) === x.target.slice(-8));
  const saved = app.done || (q?.status === "ok" ? q.resultado : "");
  const save = async () => {
    if (busy || lock.current || !res || !des.trim()) return;
    lock.current = true; setBusy(true); setErr("");
    try {
      const r = await fetch("/api/me/app-calls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ callId: c.id, sourceuuid: c.sourceuuid || central.id || undefined, resultado: res, motivo: mot, summary: des.trim(), description: des.trim() }) });
      const j = (await r.json()) as { ok?: boolean; message?: string };
      if (j.ok) { app.setDone(res, c.id); app.refresh(); } else setErr(j.message ?? "A EOX não salvou (a tentativa ficou guardada; dá para repetir).");
    } catch { setErr("Sem conexão."); } finally { setBusy(false); lock.current = false; }
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-slate-600/90 to-slate-800/90 p-3 text-white shadow-lg ring-1 ring-white/10">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/15 text-base font-extrabold ring-1 ring-white/25">{initialsOf(c.name) || <PhoneOff size={18} aria-hidden />}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold leading-tight">{c.name ?? fmtPhone(c.telefone)}</p>
          <p className="figure truncate text-xs text-white/70">{fmtPhone(c.telefone)}</p>
          <p className="truncate text-[11px] text-white/55">{c.answered ? `Atendida${mm ? ` · ${mm}` : ""}` : "Sem resposta"}</p>
        </div>
        <p className="shrink-0 text-[11px] text-white/55">{app.todo > 1 ? `+${app.todo - 1} para fazer` : "Encerrada"}</p>
      </div>

      {!saved && (c.sourceuuid || central.id) && <p className="text-center text-[11px] text-muted">Qualificação em aberto na central{c.sourceuuid ? "" : " (conferida agora)"}.</p>}
      {!saved && !c.sourceuuid && central.done && !central.id && <p className="text-center text-[11px] text-muted">A central não tem qualificação em aberto para este número; ainda dá para registrar o Atendimento na EOX.</p>}
      {saved ? (
        <p className="rounded-xl bg-ok/10 px-3 py-2 text-center text-sm font-semibold text-ok">Atendimento salvo na EOX: {saved}</p>
      ) : c.record ? (
        <div className="space-y-2 text-sm">
          {opts?.ok ? (
            <>
              <select value={res} onChange={(e) => setRes(e.target.value)} className="w-full rounded-xl border border-line bg-panel px-3 py-2.5"><option value="">Resultado…</option>{(opts.resultado ?? []).map((p) => <option key={p.value} value={p.label || p.value}>{p.label || p.value}</option>)}</select>
              <select value={mot} onChange={(e) => setMot(e.target.value)} className="w-full rounded-xl border border-line bg-panel px-3 py-2.5"><option value="">Motivo (opcional)</option>{(opts.motivo ?? []).map((p) => <option key={p.value} value={p.label || p.value}>{p.label || p.value}</option>)}</select>
              <input value={des} onChange={(e) => setDes(e.target.value)} placeholder="Descrição do atendimento" maxLength={200} className="w-full rounded-xl border border-line bg-panel px-3 py-2.5" />
              {err && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs text-danger">{err}</p>}
              <button type="button" disabled={busy || !res || !des.trim()} onClick={() => void save()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-base font-bold text-white shadow-lg transition hover:brightness-110 disabled:opacity-50">{busy ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Qualificando…</> : "Qualificar"}</button>
            </>
          ) : <p className="rounded-xl bg-sunk px-3 py-4 text-center text-xs text-muted">{opts ? (opts.message ?? "Sem acesso à EOX (Minha conta).") : <span className="inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" aria-hidden /> Carregando…</span>}</p>}
        </div>
      ) : <p className="rounded-xl border border-dashed border-line px-3 py-2 text-center text-xs text-muted">Este número não tem cadastro na EOX: não há o que qualificar.</p>}

      {q && q.status !== "ok" && (
        <div className="rounded-xl bg-danger/10 p-2.5 text-xs">
          <p className="font-semibold text-danger">Qualificação {q.status === "enviando" ? "em andamento" : "não concluída"}: {q.resultado}</p>
          {q.error && <p className="text-muted">{q.error}</p>}
          {q.status === "falhou" && <button type="button" className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 font-semibold text-white" onClick={async () => { await fetch("/api/me/app-calls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retryId: q.id }) }); app.refresh(); }}><RotateCw size={12} aria-hidden /> Tentar de novo</button>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {c.leadId ? <button type="button" onClick={() => onLead(c.leadId!)} className={tile}><UserRound size={16} className="text-accent" aria-hidden /> Abrir lead</button> : <span />}
        <button type="button" onClick={app.dismiss} className={tile}>{saved ? "Nova ligação" : "Pular"}</button>
      </div>
    </div>
  );
}
