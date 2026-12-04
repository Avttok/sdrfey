"use client";

import { PhoneOff, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CallStage } from "@/components/call-stage";
import { useToast } from "@/components/toast";
import { fmtPhone } from "@/lib/format";
import { hangupViaApp } from "@/lib/phone-app";

type Live = { telefone: string; since: number; answeredAt: number | null; name: string | null; leadId: number | null };
export type AppCall = { sourceuuid?: string | null; qualified?: boolean; id: number; at: number; telefone: string; answered: boolean; talkSec: number | null; ended: boolean; leadId: number | null; name: string | null; record: string | null };
export type AppCallState = { live: Live | null; /** Ligação do app que acabou e ainda não foi conferida na central (o discador pergunta se há qualificação pendente). */ ended: AppCall | null; settle: (id: number) => void; /** O discador do site já tratou esta ligação: nenhuma entrada do app com o mesmo número volta a pedir qualificação. */ settlePhone: (telefone: string) => void };

/**
 * A outra "face" do discador: o VocallPhone do computador avisa o SDR Fey (chamando, atendida, fim).
 * Durante a ligação o discador mostra a chamada; quando ela acaba, o discador só pergunta à central/EOX se há qualificação pendente
 * (quem decide é a central) e, havendo, mostra o MESMO Qualificar / Qualificar EOX / Não atendeu de sempre. Aqui não existe um segundo formulário.
 */
export function useAppCall(enabled: boolean, siteTel: string | null = null): AppCallState {
  const [live, setLive] = useState<Live | null>(null);
  const [list, setList] = useState<AppCall[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const siteRef = useRef<string | null>(null);
  siteRef.current = siteTel ? siteTel.replace(/\D/g, "").slice(-8) : null;
  const was = useRef(false);
  useEffect(() => { try { setDone(JSON.parse(localStorage.getItem("app_call_checked_ids") ?? "[]") as number[]); } catch {} }, []);

  const calls = useCallback(async () => {
    try {
      const r = await fetch("/api/me/app-calls", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { calls?: AppCall[] };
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
    const t = setInterval(tick, 2500);
    const f = setTimeout(() => void tick(), 1500);
    return () => { off = true; clearInterval(t); clearTimeout(f); };
  }, [enabled, calls]);

  // só a ligação que ACABOU AGORA (até 3 min) e que o próprio discador do site não está tratando (com ou sem cadastro: sem cadastro o discador só libera o ramal)
  const ended = list.find((x) => !x.qualified && !done.includes(x.id) && Date.now() - x.at < 3 * 60_000 + (x.talkSec ?? 0) * 1000 && !(siteRef.current && x.telefone.slice(-8) === siteRef.current)) ?? null;
  const settle = (id: number) => { const n = [...done, id].slice(-60); setDone(n); try { localStorage.setItem("app_call_checked_ids", JSON.stringify(n)); } catch {} };
  const settlePhone = (tel: string) => {
    const k = tel.replace(/\D/g, "").slice(-8);
    const ids = list.filter((x) => x.telefone.replace(/\D/g, "").slice(-8) === k).map((x) => x.id);
    if (!ids.length) return;
    const n = [...new Set([...done, ...ids])].slice(-60); setDone(n); try { localStorage.setItem("app_call_checked_ids", JSON.stringify(n)); } catch {}
  };
  return { live, ended: live ? null : ended, settle, settlePhone };
}

function Clock({ since }: { since: number }) {
  const [, t] = useState(0);
  useEffect(() => { const i = setInterval(() => t((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  const s = Math.max(0, Math.round((Date.now() - since) / 1000));
  return <span className="figure">{String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</span>;
}

const tile = "flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-sunk text-sm font-semibold transition hover:bg-accent/10";

/** Ligação em andamento no VocallPhone do computador (mesma tela de chamada do discador, com Desligar). */
export function AppCallFace({ live, onLead }: { live: NonNullable<AppCallState["live"]>; onLead: (id: number) => void }) {
  const toast = useToast();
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
