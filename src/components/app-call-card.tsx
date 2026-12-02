"use client";

import Link from "next/link";
import { Phone, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Portal } from "@/components/portal";
import { useAtendimentoOptions } from "@/components/quick-qualify";

type AppCall = { id: number; at: number; telefone: string; answered: boolean; talkSec: number | null; ended: boolean; leadId: number | null; name: string | null; record: string | null; outcome: string | null };
type Qual = { id: number; target: string | null; status: string; error: string | null; attempts: number; resultado: string };
const OUT: Record<string, string> = { atendeu: "Atendeu", nao_atendeu: "Não atendeu", caixa_postal: "Caixa postal", numero_errado: "Número errado", ura: "URA" };

/** Ligação feita no app VocallPhone: o site avisa (a EOX/central não passam por aqui) e deixa abrir o lead ou qualificar. */
export function AppCallCard() {
  const [call, setCall] = useState<AppCall | null>(null);
  const [form, setForm] = useState(false);
  const [done, setDone] = useState("");
  const [quals, setQuals] = useState<Qual[]>([]);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState("");
  const [mot, setMot] = useState("");
  const [des, setDes] = useState("");
  const [err, setErr] = useState("");
  const seen = useRef<number>(0);
  const start = useRef(Date.now());
  const opts = useAtendimentoOptions(form);

  const poll = useCallback(async () => {
    if (document.hidden) return;
    try {
      const r = await fetch("/api/me/app-calls", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { calls?: AppCall[]; quals?: Qual[] };
      setQuals(j.quals ?? []);
      const c = j.calls?.[0];
      if (!c || !c.ended || c.at < start.current - 120_000 || c.at <= seen.current) return;
      let dismissed = 0; try { dismissed = Number(localStorage.getItem("app_call_seen") ?? 0); } catch {}
      if (c.at <= dismissed) return;
      setCall(c); setForm(false); setDone("");
    } catch {}
  }, []);
  useEffect(() => { const t = setInterval(poll, 10_000); const f = setTimeout(poll, 2500); return () => { clearInterval(t); clearTimeout(f); }; }, [poll]);

  const [live, setLive] = useState<{ telefone: string; since: number; answeredAt: number | null; name: string | null; leadId: number | null } | null>(null);
  const wasLive = useRef(false);
  const [, tick] = useState(0);
  useEffect(() => {
    let off = false;
    const run = async () => {
      if (document.hidden) return;
      try { const r = await fetch("/api/me/app-calls?live=1", { cache: "no-store" }); const j = (await r.json()) as { live?: typeof live }; if (!off) { const nv = j.live ?? null; if (!nv && wasLive.current) { wasLive.current = false; void poll(); setTimeout(() => void poll(), 2500); } if (nv) wasLive.current = true; setLive(nv); } } catch {}
    };
    const t = setInterval(run, 2500); const c = setInterval(() => tick((n) => n + 1), 1000); run();
    return () => { off = true; clearInterval(t); clearInterval(c); };
  }, [poll]);
  const liveBar = live ? (() => {
    const base = live.answeredAt ?? live.since; const sec = Math.max(0, Math.round((Date.now() - base) / 1000));
    return (
      <Portal>
        <div className="fixed bottom-24 left-5 z-[72] flex w-[min(22rem,calc(100vw-2.5rem))] items-center gap-2 rounded-2xl border border-emerald-500/40 bg-panel p-3 shadow-xl" style={call ? { transform: "translateY(-10rem)" } : undefined}>
          <span className="relative grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600"><Phone className="size-4" /><span className="absolute -right-0.5 -top-0.5 size-2.5 animate-pulse rounded-full bg-emerald-500" /></span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{live.answeredAt ? "Em ligação no VocallPhone" : "Chamando no VocallPhone"}</p>
            <p className="truncate font-semibold">{live.name ?? live.telefone}</p>
          </div>
          <span className="font-mono text-xs tabular-nums text-muted">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</span>
          {live.leadId ? <Link href={`/leads/${live.leadId}`} className="rounded-lg bg-accent px-2 py-1 text-xs font-semibold text-white">Lead</Link> : null}
        </div>
      </Portal>
    );
  })() : null;
  if (!call) return liveBar;
  const close = () => { seen.current = call.at; try { localStorage.setItem("app_call_seen", String(call.at)); } catch {} setCall(null); };
  const mm = call.talkSec ? `${Math.floor(call.talkSec / 60)}:${String(call.talkSec % 60).padStart(2, "0")}` : "";
  return (
    <>
    {liveBar}
    <Portal>
      <div className="fixed bottom-24 left-5 z-[71] w-[min(22rem,calc(100vw-2.5rem))] rounded-2xl border border-line bg-panel p-3 shadow-xl">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Phone className="size-4" /></span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Ligação feita no app</p>
            <p className="truncate font-semibold">{call.name ?? call.telefone}</p>
            <p className="text-xs text-muted">{call.answered ? `Atendida${mm ? ` · ${mm}` : ""}` : "Sem resposta"}{call.outcome ? ` · ${OUT[call.outcome] ?? call.outcome}` : ""}</p>
          </div>
          <button type="button" onClick={close} aria-label="Fechar" className="rounded-lg p-1 text-muted hover:bg-sunk"><X className="size-4" /></button>
        </div>
        {done ? <p className="mt-2 text-xs font-semibold text-emerald-600">Qualificada: {done}</p> : (
          <div className="mt-2 flex flex-wrap gap-2">
            {call.leadId && <Link href={`/leads/${call.leadId}`} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">Abrir lead</Link>}
            {call.record && <button type="button" onClick={() => setForm((v) => !v)} className="rounded-lg bg-sunk px-3 py-1.5 text-xs font-semibold">Qualificar</button>}
          </div>
        )}
        {form && !done && call.record && (
          <div className="mt-2 space-y-1.5 text-xs">
            {opts?.ok ? (
              <>
                <select value={res} onChange={(e) => setRes(e.target.value)} className="w-full rounded-lg border border-line bg-panel px-2 py-1.5"><option value="">Resultado…</option>{(opts.resultado ?? []).map((p) => <option key={p.value} value={p.label || p.value}>{p.label || p.value}</option>)}</select>
                <select value={mot} onChange={(e) => setMot(e.target.value)} className="w-full rounded-lg border border-line bg-panel px-2 py-1.5"><option value="">Motivo (opcional)</option>{(opts.motivo ?? []).map((p) => <option key={p.value} value={p.label || p.value}>{p.label || p.value}</option>)}</select>
                <input value={des} onChange={(e) => setDes(e.target.value)} placeholder="Descrição do atendimento" maxLength={200} className="w-full rounded-lg border border-line bg-panel px-2 py-1.5" />
                {err && <p className="font-semibold text-red-600">{err}</p>}
                <button type="button" disabled={busy || !res || !des.trim()} onClick={async () => {
                  setBusy(true); setErr("");
                  try {
                    const r = await fetch("/api/me/app-calls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ callId: call.id, resultado: res, motivo: mot, summary: des.trim(), description: des.trim() }) });
                    const j = (await r.json()) as { ok?: boolean; message?: string };
                    if (j.ok) { setDone(res); setForm(false); } else setErr(j.message ?? "A EOX não salvou (guardei a tentativa; dá para repetir).");
                  } catch { setErr("Sem conexão."); } finally { setBusy(false); }
                }} className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-white disabled:opacity-50">{busy ? "Qualificando…" : "Salvar na EOX"}</button>
              </>
            ) : <p className="text-muted">{opts ? (opts.message ?? "Sem acesso à EOX (Minha conta).") : "Carregando opções…"}</p>}
          </div>
        )}
        {quals.filter((q) => q.status !== "ok" && q.target && call.telefone.slice(-8) === q.target.slice(-8)).slice(0, 1).map((q) => (
          <div key={q.id} className="mt-2 rounded-lg bg-red-500/10 p-2 text-xs">
            <p className="font-semibold text-red-600">Qualificação {q.status === "enviando" ? "em andamento" : "não concluída"}: {q.resultado}</p>
            {q.error && <p className="text-muted">{q.error}</p>}
            {q.status === "falhou" && <button type="button" className="mt-1 rounded-lg bg-accent px-2.5 py-1 font-semibold text-white" onClick={async () => { await fetch("/api/me/app-calls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retryId: q.id }) }); void poll(); }}>Tentar de novo</button>}
          </div>
        ))}
      </div>
    </Portal>
    </>
  );
}
