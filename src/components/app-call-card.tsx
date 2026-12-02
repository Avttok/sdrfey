"use client";

import Link from "next/link";
import { Phone, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Portal } from "@/components/portal";
import { QuickQualifyForm, useAtendimentoOptions } from "@/components/quick-qualify";

type AppCall = { id: number; at: number; telefone: string; answered: boolean; talkSec: number | null; ended: boolean; leadId: number | null; name: string | null; record: string | null; outcome: string | null };
const OUT: Record<string, string> = { atendeu: "Atendeu", nao_atendeu: "Não atendeu", caixa_postal: "Caixa postal", numero_errado: "Número errado", ura: "URA" };

/** Ligação feita no app VocallPhone: o site avisa (a EOX/central não passam por aqui) e deixa abrir o lead ou qualificar. */
export function AppCallCard() {
  const [call, setCall] = useState<AppCall | null>(null);
  const [form, setForm] = useState(false);
  const [done, setDone] = useState("");
  const seen = useRef<number>(0);
  const start = useRef(Date.now());
  const opts = useAtendimentoOptions(form);

  const poll = useCallback(async () => {
    if (document.hidden) return;
    try {
      const r = await fetch("/api/me/app-calls", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { calls?: AppCall[] };
      const c = j.calls?.[0];
      if (!c || !c.ended || c.at < start.current - 120_000 || c.at <= seen.current) return;
      let dismissed = 0; try { dismissed = Number(localStorage.getItem("app_call_seen") ?? 0); } catch {}
      if (c.at <= dismissed) return;
      setCall(c); setForm(false); setDone("");
    } catch {}
  }, []);
  useEffect(() => { const t = setInterval(poll, 10_000); const f = setTimeout(poll, 2500); return () => { clearInterval(t); clearTimeout(f); }; }, [poll]);

  if (!call) return null;
  const close = () => { seen.current = call.at; try { localStorage.setItem("app_call_seen", String(call.at)); } catch {} setCall(null); };
  const mm = call.talkSec ? `${Math.floor(call.talkSec / 60)}:${String(call.talkSec % 60).padStart(2, "0")}` : "";
  return (
    <Portal>
      <div className="fixed bottom-5 left-5 z-[60] w-[min(22rem,calc(100vw-2.5rem))] rounded-2xl border border-line bg-card p-3 shadow-xl">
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
          <div className="mt-2">
            {opts?.ok ? (
              <QuickQualifyForm qualUrl={`?parent_id=${call.record}`} telefone={call.telefone} empresa={call.name} opts={opts} endedAt={null}
                onSaved={(res) => { setDone(res); setForm(false); void fetch("/api/me/app-calls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ callId: call.id, resultado: res }) }); }} />
            ) : <p className="text-xs text-muted">{opts ? (opts.message ?? "Sem acesso à EOX (Minha conta).") : "Carregando opções…"}</p>}
          </div>
        )}
      </div>
    </Portal>
  );
}
