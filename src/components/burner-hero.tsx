"use client";

import { useEffect, useState } from "react";
import { FitScreen } from "@/components/fit-screen";
import { Headset, HelpCircle, X, Info, Phone, PhoneCall, PhoneIncoming, Shuffle, Voicemail, Zap } from "lucide-react";
import type { BurnTally } from "@/lib/burn-handoff";

/** Cor translúcida a partir de qualquer cor CSS (inclusive var(--accent)). */
const mix = (col: string, pct: number) => `color-mix(in srgb, ${col} ${pct}%, transparent)`;
/** Número "aleatório" estável (sem Math.random: servidor e navegador geram o mesmo). */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
/** Fogo animado (10 × 10): gota larga com língua interna clara, tremulando, e faíscas subindo. */
function Fire({ a, b, c }: { a: string; b: string; c: string }) {
  return (
    <svg viewBox="0 0 100 100" className="burn-fire h-full w-full overflow-visible" aria-hidden style={{ filter: `drop-shadow(0 0 18px ${a}) drop-shadow(0 0 46px ${mix(b, 66)})` }}>
      <defs>
        <linearGradient id="bf1" x1="0" y1="1" x2="0" y2="0"><stop offset="0" style={{ stopColor: b }} /><stop offset=".55" style={{ stopColor: a }} /><stop offset="1" style={{ stopColor: c }} /></linearGradient>
        <linearGradient id="bf2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" style={{ stopColor: a }} /><stop offset="1" style={{ stopColor: "#fff2b8" }} /></linearGradient>
      </defs>
      <g transform="translate(50 0) scale(1.22 1) translate(-40 0)">
        <path className="burn-f burn-f1" d="M40 4C46 24 70 38 70 66C70 86 56 96 40 96C24 96 10 86 10 66C10 50 20 42 26 30C29 38 33 41 36 41C32 28 34 14 40 4Z" fill="url(#bf1)" />
        <path className="burn-f burn-f2" d="M40 46C45 58 56 62 56 76C56 86 49 92 40 92C31 92 24 86 24 76C24 64 34 60 40 46Z" fill="url(#bf2)" />
      </g>
      <circle className="burn-spark" cx="30" cy="22" r="2.4" style={{ fill: c }} />
      <circle className="burn-spark" cx="70" cy="18" r="2" style={{ "--d": "-.7s", fill: a } as React.CSSProperties} />
      <circle className="burn-spark" cx="50" cy="10" r="1.8" style={{ "--d": "-1.3s", fill: c } as React.CSSProperties} />
      <circle className="burn-spark" cx="82" cy="34" r="1.6" style={{ "--d": "-1.8s", fill: b } as React.CSSProperties} />
    </svg>
  );
}

const STEPS = [[Shuffle, "Sorteia", "O próximo lead sai sozinho, com os números em ordem."], [PhoneCall, "Liga em sequência", "Não atendeu, caixa postal ou URA: registra e segue."], [Zap, "Atendeu? Atende", "Ligação → E-mail → WhatsApp → Finalizar. Depois, volta aqui."]] as const;
const ORBIT = [Phone, PhoneCall, Voicemail, Headset, PhoneIncoming, Zap] as const;

/**
 * Tela inicial do Dial Burner: palco escuro em brasa. Faíscas sobem, ondas saem do botão de chamas, ícones de telefone orbitam.
 * Dentro de um cartão (não cobre o resto da página), nos dois temas.
 */
export function BurnerHero({ area, auto, onAuto, onStart, last, running, onOpen }: { area: "sdr" | "vendas"; auto: boolean; onAuto: (v: boolean) => void; onStart: () => void; last?: BurnTally | null; running?: boolean; onOpen?: () => void }) {
  const warm = area === "sdr";
  /* Sempre as cores do tema da pessoa (--accent / --accent-2), em qualquer área. */
  const dark = "color-mix(in srgb, var(--accent) 12%, #05060a)";
  const c = { a: "var(--accent)", b: "var(--accent-2, var(--accent))", c: "color-mix(in srgb, var(--accent) 55%, #fff)", bg: `linear-gradient(160deg, color-mix(in srgb, var(--accent) 6%, #05060a) 0%, ${dark} 55%, color-mix(in srgb, var(--accent) 38%, #05060a) 120%)`, fade: dark };
  const [help, setHelp] = useState(false);
  useEffect(() => { const r = document.documentElement; r.style.setProperty("--fade", c.fade); r.dataset.burnHero = "1"; return () => { r.style.removeProperty("--fade"); delete r.dataset.burnHero; }; }, [c.fade]);
  const embers = Array.from({ length: 64 }, (_, i) => ({ left: `${rnd(i, 1) * 100}%`, size: 4 + rnd(i, 2) * 8, dur: `${7 + rnd(i, 3) * 8}s`, del: `${-rnd(i, 4) * 12}s`, dx: `${(rnd(i, 5) - 0.5) * 12}rem`, col: [c.a, c.b, c.c][i % 3] }));
  return (
    <>
      <FitScreen />
      <div aria-hidden className="spawn-fade pointer-events-none fixed inset-x-0 top-0 -bottom-48 z-[1] overflow-hidden" style={{ background: c.bg }}>
        <div className="absolute inset-x-0 bottom-48 h-40" style={{ background: `linear-gradient(to top, ${c.fade}, transparent)` }} />
        <div className="burn-glow absolute -bottom-48 left-1/2 size-[56rem] -translate-x-1/2 rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${mix(c.a, 73)}, ${mix(c.b, 33)} 45%, transparent 70%)` }} />
        {embers.map((e, i) => <span key={i} className="burn-ember" style={{ left: e.left, width: e.size, height: e.size, "--dur": e.dur, "--del": e.del, "--dx": e.dx, "--ec": e.col } as React.CSSProperties} />)}
      </div>

      <button type="button" onClick={() => setHelp((v) => !v)} aria-label={help ? "Fechar ajuda" : "Como funciona"} aria-expanded={help} className="fixed right-4 top-20 z-[3] grid size-11 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20">
        {help ? <X size={20} aria-hidden /> : <HelpCircle size={22} aria-hidden />}
      </button>
      {help && (
        <div role="dialog" aria-label="Como funciona o Dial Burner" className="fixed right-4 top-[8.25rem] z-[3] max-h-[calc(100dvh-10rem)] w-[min(24rem,calc(100vw-2rem))] space-y-4 overflow-y-auto rounded-3xl border border-white/15 bg-black/60 p-4 text-left text-white backdrop-blur-xl">
          <p className="text-sm text-white/80">Sorteia, liga em sequência e só te chama quando alguém atende. O resto vira registro e o próximo já sai.</p>
          <ol className="space-y-2 lg:hidden">
            {STEPS.map(([I, t, d]) => (
              <li key={t} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.06] p-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl shadow" style={{ background: `linear-gradient(135deg,${c.a},${c.b})` }}><I size={17} aria-hidden /></span>
                <span><b className="block leading-tight">{t}</b><span className="text-xs text-white/65">{d}</span></span>
              </li>
            ))}
          </ol>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[.06] px-3 py-2.5 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={auto} onChange={(e) => onAuto(e.target.checked)} />
            <span><b>Ligar sozinho</b> <span className="text-white/60">· sem apertar Ligar a cada número</span></span>
          </label>
          {last && last.calls > 0 && <p className="text-xs text-white/70">Última rodada: <b className="text-white">{last.calls}</b> ligações · <b className="text-white">{last.bites}</b> atendida(s)</p>}
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 border-t border-white/10 pt-3 text-xs text-white/60">
            {([["A", "atendeu"], ["C", "caixa postal"], ["U", "URA"], ["N", "não atendeu"], ["E", "número errado"], ["P", "pular lead"]] as const).map(([k, t]) => <span key={k} className="inline-flex items-center gap-1.5"><kbd className="figure grid min-w-6 place-items-center rounded-md bg-white/10 px-1.5 py-0.5 font-bold text-white ring-1 ring-white/15">{k}</kbd>{t}</span>)}
          </div>
          <p className="flex items-start gap-2 text-xs text-white/55"><Info size={14} className="mt-px shrink-0" aria-hidden /> Precisa do VocallPhone conectado e livre. Depois de iniciado, o Dial Burner segue ligando em segundo plano em qualquer página (barra no rodapé) até você parar. O ramal leva uns 15 a 20 s para liberar a cada ligação.</p>
        </div>
      )}

      <div className="relative z-[2] flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-2 pb-6 text-center text-white">
        <div className="sh-rise space-y-1">
          <p className="font-bold uppercase tracking-[.4em] text-white/60" style={{ fontSize: "clamp(.65rem, 1.6dvh, 1rem)" }}>{warm ? "Prospecção" : "Vendas · leads inativos"}</p>
          <h2 className="display leading-none" style={{ fontSize: "clamp(2.25rem, min(8.5vw, 11dvh), 7.5rem)", backgroundImage: `linear-gradient(90deg,#fff,${c.c},${c.a})`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>DIAL BURNER</h2>
        </div>

        <div className="grid w-full min-h-0 items-center justify-items-center gap-6 lg:w-[min(94vw,90rem)] lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:gap-10 lg:justify-items-stretch">
          <ol aria-label="Como o Dial Burner trabalha" className="hidden gap-3 text-left lg:grid">
            {STEPS.map(([I, t, d], n) => (
              <li key={t} className="sh-rise flex items-start gap-4 rounded-3xl border border-white/15 bg-black/30 p-4 backdrop-blur-md" style={{ "--d": `${0.1 + n * 0.12}s` } as React.CSSProperties}>
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white shadow-lg" style={{ background: `linear-gradient(135deg,${c.a},${c.b})` }}><I size={22} aria-hidden /></span>
                <span className="min-w-0"><span className="figure text-[11px] font-bold uppercase tracking-[.25em] text-white/50">Passo {n + 1}</span><b className="mt-0.5 block text-lg leading-tight">{t}</b><span className="mt-1 block text-sm leading-snug text-white/70">{d}</span></span>
              </li>
            ))}
          </ol>
          <div className="flex min-w-0 justify-center">
        <div className="sh-rise relative grid shrink-0 place-items-center [--s:clamp(15rem,min(58dvh,80vw),42rem)] lg:[--s:clamp(15rem,min(58dvh,42vw),42rem)]" style={{ "--d": ".2s", "--is": "clamp(2.25rem, calc(var(--s) * .11), 3.5rem)", width: "var(--s)", height: "var(--s)" } as React.CSSProperties}>
          {[0, 1.2, 2.4].map((d) => <span key={d} aria-hidden className="burn-ripple absolute rounded-full border-2" style={{ width: "calc(var(--s) * .3)", height: "calc(var(--s) * .3)", borderColor: mix(c.a, 60), "--d": `${d}s` } as React.CSSProperties} />)}
          <div aria-hidden className="burn-orbit absolute inset-0" style={{ "--t": "34s" } as React.CSSProperties}>
            {ORBIT.map((I, i) => { const ang = (i / ORBIT.length) * 360; return (
              <span key={i} className="absolute left-1/2 top-1/2" style={{ width: 0, height: 0, transform: `rotate(${ang}deg) translateY(calc(var(--s) * -.4)) rotate(${-ang}deg)` }}><span className="absolute grid place-items-center rounded-xl border border-white/15 bg-white/10 text-white/85 backdrop-blur" style={{ width: "var(--is)", height: "var(--is)", marginLeft: "calc(var(--is) * -.5)", marginTop: "calc(var(--is) * -.5)" }}><I size={20} /></span></span>
            ); })}
          </div>
          <button type="button" style={{ width: "calc(var(--s) * .52)", height: "calc(var(--s) * .52)" }} onClick={running ? onOpen : onStart} aria-label={running ? "Abrir o Dial Burner em andamento" : "Começar o Dial Burner"} className="burn-go relative grid place-items-center">
            <Fire a={c.a} b={c.b} c={c.c} />
          </button>
        </div>
          </div>
        </div>

        {running && <p className="sh-rise text-sm font-bold uppercase tracking-[.3em]" style={{ color: c.c }}>Rodada em andamento</p>}
      </div>
    </>
  );
}
