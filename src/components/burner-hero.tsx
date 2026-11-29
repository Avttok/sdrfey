"use client";

import { Flame, Headset, Info, Phone, PhoneCall, PhoneIncoming, Shuffle, Voicemail, Zap } from "lucide-react";
import type { BurnTally } from "@/lib/burn-handoff";

/** Número "aleatório" estável (sem Math.random: servidor e navegador geram o mesmo). */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const ORBIT = [Phone, PhoneCall, Voicemail, Headset, PhoneIncoming, Zap] as const;

/**
 * Tela inicial do Dial Burner: palco escuro em brasa. Faíscas sobem, ondas saem do botão de chamas, ícones de telefone orbitam.
 * Dentro de um cartão (não cobre o resto da página), nos dois temas.
 */
export function BurnerHero({ area, auto, onAuto, onStart, last, running, onOpen }: { area: "sdr" | "vendas"; auto: boolean; onAuto: (v: boolean) => void; onStart: () => void; last?: BurnTally | null; running?: boolean; onOpen?: () => void }) {
  const warm = area === "sdr";
  const c = warm ? { a: "#f97316", b: "#f43f5e", c: "#fbbf24", bg: "linear-gradient(160deg,#150704 0%,#3a0f0a 55%,#7a2a0c 120%)" } : { a: "#10b981", b: "#14b8a6", c: "#a3e635", bg: "linear-gradient(160deg,#03130e 0%,#07302a 55%,#0b5c3c 120%)" };
  const embers = Array.from({ length: 34 }, (_, i) => ({ left: `${rnd(i, 1) * 100}%`, size: 4 + rnd(i, 2) * 9, dur: `${6 + rnd(i, 3) * 7}s`, del: `${-rnd(i, 4) * 12}s`, dx: `${(rnd(i, 5) - 0.5) * 7}rem`, col: [c.a, c.b, c.c][i % 3] }));
  return (
    <section className="relative isolate overflow-hidden rounded-[2rem] border border-white/10 text-white shadow-2xl" style={{ background: c.bg }}>
      <div aria-hidden className="burn-glow pointer-events-none absolute -bottom-40 left-1/2 size-[44rem] -translate-x-1/2 rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${c.a}aa, ${c.b}55 45%, transparent 70%)` }} />
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {embers.map((e, i) => <span key={i} className="burn-ember" style={{ left: e.left, width: e.size, height: e.size, "--dur": e.dur, "--del": e.del, "--dx": e.dx, "--ec": e.col } as React.CSSProperties} />)}
      </div>
      <div className="relative flex flex-col items-center gap-7 px-5 pb-8 pt-10 text-center sm:px-10 sm:pt-12">
        <div className="sh-rise space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[.4em] text-white/60">{warm ? "Prospecção" : "Vendas · leads inativos"}</p>
          <h2 className="display text-4xl sm:text-6xl" style={{ backgroundImage: `linear-gradient(90deg,#fff,${c.c},${c.a})`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>DIAL BURNER</h2>
          <p className="mx-auto max-w-xl text-balance text-sm text-white/75 sm:text-base">Sorteia, liga em sequência e só te chama quando alguém atende. O resto vira registro e o próximo já sai.</p>
        </div>

        <div className="sh-rise relative grid size-[19rem] place-items-center sm:size-[22rem]" style={{ "--d": ".2s" } as React.CSSProperties}>
          {[0, 1.2, 2.4].map((d) => <span key={d} aria-hidden className="burn-ripple absolute size-40 rounded-full border-2" style={{ borderColor: `${c.a}99`, "--d": `${d}s` } as React.CSSProperties} />)}
          <div aria-hidden className="burn-orbit absolute inset-0" style={{ "--t": "34s" } as React.CSSProperties}>
            {ORBIT.map((I, i) => { const ang = (i / ORBIT.length) * 360; return (
              <span key={i} className="absolute left-1/2 top-1/2 -ml-5 -mt-5 size-10" style={{ transform: `rotate(${ang}deg) translateY(-8.4rem) rotate(${-ang}deg)` }}><span className="grid size-10 place-items-center rounded-xl border border-white/15 bg-white/10 text-white/85 backdrop-blur"><I size={17} /></span></span>
            ); })}
          </div>
          <button type="button" onClick={running ? onOpen : onStart} aria-label={running ? "Abrir o Dial Burner em andamento" : "Começar o Dial Burner"} className="burn-go relative grid size-36 place-items-center rounded-[2.4rem] text-white shadow-2xl sm:size-40" style={{ background: `linear-gradient(135deg,${c.a},${c.b})`, boxShadow: `0 0 70px 6px ${c.a}88` }}>
            <Flame className="burn-flame" size={68} aria-hidden strokeWidth={1.8} />
          </button>
        </div>

        <p className="sh-rise text-sm font-bold uppercase tracking-[.3em]" style={{ "--d": ".35s", color: c.c } as React.CSSProperties}>{running ? "Rodada em andamento" : "Toque para disparar"}</p>

        <ol className="sh-rise grid w-full max-w-3xl gap-3 sm:grid-cols-3" style={{ "--d": ".45s" } as React.CSSProperties}>
          {([[Shuffle, "Sorteia", "O próximo lead sai sozinho, com os números em ordem."], [PhoneCall, "Liga em sequência", "Não atendeu, caixa postal ou URA: registra e segue."], [Zap, "Atendeu? Atende", "Ligação → E-mail → WhatsApp → Finalizar. Depois, volta aqui."]] as const).map(([I, t, d], k) => (
            <li key={t} className="relative rounded-2xl border border-white/10 bg-white/[.07] p-4 text-left backdrop-blur">
              <span className="absolute right-3 top-2 figure text-3xl font-extrabold text-white/10">{k + 1}</span>
              <span className="mb-2 grid size-9 place-items-center rounded-xl shadow" style={{ background: `linear-gradient(135deg,${c.a},${c.b})` }}><I size={17} aria-hidden /></span>
              <p className="font-bold leading-tight">{t}</p>
              <p className="mt-0.5 text-xs text-white/65">{d}</p>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[.07] px-4 py-2.5 text-sm backdrop-blur">
            <input type="checkbox" className="size-4 accent-orange-500" checked={auto} onChange={(e) => onAuto(e.target.checked)} />
            <span><b>Ligar sozinho</b> <span className="text-white/60">· sem apertar Ligar a cada número</span></span>
          </label>
          {last && last.calls > 0 && <span className="rounded-full border border-white/10 bg-white/[.07] px-3 py-2 text-xs text-white/70">Última rodada: <b className="text-white">{last.calls}</b> ligações · <b className="text-white">{last.bites}</b> atendida(s)</span>}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-white/10 pt-4 text-xs text-white/60">
          {([["A", "atendeu"], ["C", "caixa postal"], ["U", "URA"], ["N", "não atendeu"], ["E", "número errado"], ["P", "pular lead"]] as const).map(([k, t]) => <span key={k} className="inline-flex items-center gap-1.5"><kbd className="figure grid min-w-6 place-items-center rounded-md bg-white/10 px-1.5 py-0.5 font-bold text-white ring-1 ring-white/15">{k}</kbd>{t}</span>)}
        </div>
        <p className="flex max-w-2xl items-start gap-2 text-left text-xs text-white/55"><Info size={14} className="mt-px shrink-0" aria-hidden /> Precisa do VocallPhone conectado e livre. Depois de iniciado, o Dial Burner segue ligando em segundo plano em qualquer página (barra no rodapé) até você parar. O ramal leva uns 15 a 20 s para liberar a cada ligação.</p>
      </div>
    </section>
  );
}
