"use client";

import { Phone, PhoneCall, PhoneOff } from "lucide-react";
import type { ReactNode } from "react";

/** Iniciais para o avatar (ignora ltda/me/s.a. e o que não é letra). */
export const initialsOf = (name: string | null | undefined): string =>
  (name ?? "").replace(/\b(ltda|me|epp|eireli|s\/?a)\b\.?/gi, " ").split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/**
 * Palco da ligação (o visual do discador do Dial Burner): degradê que muda com o estado, avatar com iniciais e anéis ao chamar,
 * equalizador durante a conversa. Quem usa coloca nomes/número/cronômetro como `children` e os botões abaixo.
 */
export function CallStage({ state, seed, status, children, className = "" }: { state: "idle" | "ringing" | "talking" | "ended"; seed: string | null; status?: string; children?: ReactNode; className?: string }) {
  const ringing = state === "ringing", talking = state === "talking", ended = state === "ended";
  const tone = talking ? "from-emerald-600 to-emerald-800" : ringing ? "from-sky-600 to-indigo-800" : ended ? "from-slate-600 to-slate-800" : "from-slate-700 to-slate-900";
  const initials = initialsOf(seed);
  return (
    <div className={`relative flex w-full flex-col items-center gap-3 overflow-hidden rounded-[1.75rem] bg-gradient-to-b ${tone} p-5 text-white shadow-xl ring-1 ring-white/10 transition-colors duration-500 ${className}`}>
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-white/10 blur-2xl" />
      <div className="relative grid size-28 place-items-center" role="status" aria-live="polite">
        {ringing && [0, 0.7, 1.4].map((d) => <span key={d} aria-hidden className="burn-ring absolute inset-3 rounded-full border-2 border-white/60" style={{ animationDelay: `${d}s` }} />)}
        <span className={`relative grid size-20 place-items-center rounded-full bg-gradient-to-br from-white/30 to-white/10 text-2xl font-extrabold tracking-wide shadow-inner ring-2 ring-white/30 ${talking ? "burn-flash" : ""}`}>
          {initials || <Phone size={30} aria-hidden />}
          <span aria-hidden className={`absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full text-white shadow-lg ring-2 ring-white/40 ${ended ? "bg-slate-500" : talking ? "bg-emerald-500" : ringing ? "bg-sky-500" : "bg-white/25"}`}>
            {ended ? <PhoneOff size={15} /> : state === "idle" ? <Phone size={15} /> : <PhoneCall size={15} className={ringing ? "script-shake" : ""} />}
          </span>
        </span>
      </div>
      {children}
      <div className="flex h-7 items-end justify-center gap-1" aria-hidden>
        {talking ? Array.from({ length: 9 }, (_, i) => <span key={i} className="burn-eq w-1.5 rounded-full bg-white/80" style={{ height: "100%", animationDelay: `${(i % 5) * 0.13}s`, animationDuration: `${0.7 + (i % 3) * 0.2}s` }} />)
          : state === "idle" && status ? <span className="relative h-1.5 w-36 overflow-hidden rounded-full bg-white/20"><span className="burn-sweep absolute inset-y-0 w-1/3 rounded-full bg-white/70" /></span> : null}
      </div>
      {status && <p className="text-sm font-semibold text-white/85">{status}</p>}
    </div>
  );
}
