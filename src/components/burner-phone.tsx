"use client";

import { Loader2, Phone, PhoneCall, PhoneOff, PlugZap } from "lucide-react";
import { useState } from "react";
import { estadoLabel, Timer } from "@/components/call-ui";
import { useToast } from "@/components/toast";
import { useVocall } from "@/components/vocall-provider";
import { fmtPhone } from "@/lib/format";
import { causeLabel } from "@/modules/vocall/call-info";
import { atendimentosUrl } from "@/components/quick-qualify";

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

/**
 * O discador dentro do Dial Burner (no lugar do botão flutuante, que fica oculto nessa tela).
 * Mostra o número, o estado da chamada com anéis, equalizador e cronômetro, desliga, assume o ramal e abre a qualificação da EOX.
 */
export function BurnerPhone({ phase, waitMsg, digits, name, sub, onDial, busy }: { phase: "loading" | "wait" | "dial" | "empty" | "error"; waitMsg: string; digits: string | null; name: string | null; sub: string | null; /** Mostrado só quando a ligação não sai sozinha. */ onDial?: () => void; busy: boolean }) {
  const vocall = useVocall();
  const toast = useToast();
  const [claiming, setClaiming] = useState(false);
  const call = vocall.call;
  const ended = !!call?.endedAt;
  const live = !!call && !ended;
  const answered = live && !!call?.answered;
  const ringing = live && !answered;
  const waiting = phase === "wait" || phase === "loading";
  const link = vocall.ready ? { dot: "bg-emerald-400", text: "Conectado" } : vocall.fails >= 1 ? { dot: "bg-red-400", text: "Desconectado" } : { dot: "bg-amber-400 animate-pulse", text: "Conectando…" };
  const tone = answered ? "from-emerald-600 to-emerald-800" : ringing ? "from-sky-600 to-indigo-800" : ended ? "from-slate-600 to-slate-800" : "from-slate-700 to-slate-900";
  const claim = async () => {
    if (claiming) return;
    setClaiming(true);
    try { const ok = await vocall.claim(); toast(ok ? "ok" : "warn", ok ? "Ramal assumido por aqui." : "Não consegui entrar no VocallAgent. Feche as janelas da EOX e tente de novo."); } finally { setClaiming(false); }
  };
  const info = call?.info;
  const initials = (name ?? "").replace(/\b(ltda|me|epp|eireli|s\/?a)\b\.?/gi, " ").split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return (
    <section aria-label="Discador" className={`relative flex w-full flex-col items-center gap-4 overflow-hidden rounded-[2rem] bg-gradient-to-b ${tone} p-6 text-white shadow-2xl ring-1 ring-white/10 transition-colors duration-500`}>
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" />
      <div className="flex w-full items-center justify-between text-xs font-semibold text-white/80">
        <span className="inline-flex items-center gap-1.5"><span className={`size-2 rounded-full ${link.dot}`} aria-hidden />{link.text}</span>
        <span>SDR Phone</span>
      </div>

      <div className="relative grid size-32 place-items-center" role="status" aria-live="polite">
        {ringing && [0, 0.7, 1.4].map((d) => <span key={d} aria-hidden className="burn-ring absolute inset-4 rounded-full border-2 border-white/60" style={{ animationDelay: `${d}s` }} />)}
        <span className={`relative grid size-24 place-items-center rounded-full bg-gradient-to-br from-white/30 to-white/10 text-3xl font-extrabold tracking-wide shadow-inner ring-2 ring-white/30 ${answered ? "burn-flash" : ""}`}>
          {initials || <Phone size={34} aria-hidden />}
          <span aria-hidden className={`absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full text-white shadow-lg ring-2 ring-white/40 ${ended ? "bg-slate-500" : answered ? "bg-emerald-500" : live ? "bg-sky-500" : "bg-white/25"}`}>
            {ended ? <PhoneOff size={16} /> : live ? <PhoneCall size={16} className={ringing ? "script-shake" : ""} /> : <Phone size={16} />}
          </span>
        </span>
      </div>

      <div className="w-full space-y-1 text-center">
        {name && <p className="line-clamp-2 break-words text-lg font-bold leading-tight">{name}</p>}
        <p className="figure text-3xl font-bold tracking-wide">{digits ? fmtPhone(digits) : "—"}</p>
        {sub && <p className="text-xs text-white/70">{sub}</p>}
      </div>

      <div className="flex h-9 items-end justify-center gap-1" aria-hidden>
        {answered
          ? Array.from({ length: 9 }, (_, i) => <span key={i} className="burn-eq w-1.5 rounded-full bg-white/80" style={{ height: "100%", animationDelay: `${(i % 5) * 0.13}s`, animationDuration: `${0.7 + (i % 3) * 0.2}s` }} />)
          : waiting ? <span className="relative h-1.5 w-40 overflow-hidden rounded-full bg-white/20"><span className="burn-sweep absolute inset-y-0 w-1/3 rounded-full bg-white/70" /></span> : null}
      </div>

      <div className="text-center">
        {call ? <><Timer since={call.since} endedAt={call.endedAt} className="text-4xl font-bold" /><p className="mt-1 text-sm font-semibold text-white/85">{ringing && !call.estado ? "Chamando…" : estadoLabel(call.estado, ended)}</p></>
          : <p className="text-sm font-semibold text-white/85">{waiting ? waitMsg || "Preparando…" : "Pronto para ligar"}</p>}
        {ended && info && <p className="mt-1 text-xs text-white/70">{[info.ringSec != null ? `tocou ${info.ringSec}s` : null, info.talkSec ? `conversa ${mmss(info.talkSec)}` : null, causeLabel(info.cause)].filter(Boolean).join(" · ")}</p>}
      </div>

      <div className="flex w-full items-center justify-center gap-3">
        {onDial && !call && phase === "dial" && <button type="button" onClick={onDial} disabled={busy} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-500 px-6 font-bold text-white shadow-lg transition hover:brightness-110 active:scale-95 disabled:opacity-50"><Phone size={18} aria-hidden /> Ligar</button>}
        <button type="button" onClick={() => void vocall.hangupCall()} disabled={!live} aria-label="Desligar" title="Desligar" className="grid size-14 place-items-center rounded-full bg-red-600 text-white shadow-lg transition hover:brightness-110 active:scale-90 disabled:opacity-30"><PhoneOff size={22} aria-hidden /></button>
        {ended && call?.qualUrl && <a href={call.qualUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white/15 px-4 text-sm font-bold transition hover:bg-white/25 active:scale-95">Qualificar EOX</a>}
        {ended && call?.qualUrl && atendimentosUrl(call.qualUrl) && <a href={atendimentosUrl(call.qualUrl)!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white/15 px-4 text-sm font-bold transition hover:bg-white/25 active:scale-95">Ver atendimentos</a>}
      </div>

      {!vocall.ready && !live && vocall.fails >= 1 && (
        <button type="button" onClick={() => void claim()} disabled={claiming} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white/15 px-4 text-sm font-semibold transition hover:bg-white/25 active:scale-95 disabled:opacity-50">
          {claiming ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <PlugZap size={15} aria-hidden />} Assumir o ramal
        </button>
      )}
    </section>
  );
}
