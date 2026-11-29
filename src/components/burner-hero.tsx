"use client";

import { useEffect, useState } from "react";
import { Headset, HelpCircle, X, Info, Phone, PhoneCall, PhoneIncoming, Shuffle, Voicemail, Zap } from "lucide-react";
import type { BurnTally } from "@/lib/burn-handoff";

/** Número "aleatório" estável (sem Math.random: servidor e navegador geram o mesmo). */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
/** Fogo animado de verdade: três línguas de chama sobrepostas, cada uma tremulando no seu ritmo, com brilho e fagulhas. */
function Fire({ a, b, c }: { a: string; b: string; c: string }) {
  const tongue = "M50 4 C60 30 88 46 88 84 C88 110 72 128 50 128 C28 128 12 110 12 84 C12 62 25 52 31 36 C34 47 40 52 45 52 C40 34 44 16 50 4 Z";
  return (
    <svg viewBox="0 0 100 132" className="burn-fire h-full w-full" aria-hidden style={{ filter: `drop-shadow(0 0 22px ${a}) drop-shadow(0 0 60px ${b}aa)` }}>
      <defs>
        <linearGradient id="bf1" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={b} /><stop offset=".55" stopColor={a} /><stop offset="1" stopColor={c} /></linearGradient>
        <linearGradient id="bf2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={a} /><stop offset=".6" stopColor={c} /><stop offset="1" stopColor="#fff7d6" /></linearGradient>
        <linearGradient id="bf3" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={c} /><stop offset="1" stopColor="#fff" /></linearGradient>
      </defs>
      <path className="burn-f burn-f1" d={tongue} fill="url(#bf1)" />
      <path className="burn-f burn-f2" d={tongue} fill="url(#bf2)" transform="translate(15 34) scale(.7)" />
      <path className="burn-f burn-f3" d={tongue} fill="url(#bf3)" transform="translate(30 66) scale(.4)" />
      <path className="burn-f burn-f4" d="M20 70 C22 58 28 52 30 44 C34 56 38 62 34 76 C30 82 22 80 20 70 Z" fill={a} opacity=".85" />
      <path className="burn-f burn-f5" d="M80 72 C78 60 72 54 70 46 C66 58 62 64 66 78 C70 84 78 82 80 72 Z" fill={b} opacity=".85" />
    </svg>
  );
}

const ORBIT = [Phone, PhoneCall, Voicemail, Headset, PhoneIncoming, Zap] as const;

/**
 * Tela inicial do Dial Burner: palco escuro em brasa. Faíscas sobem, ondas saem do botão de chamas, ícones de telefone orbitam.
 * Dentro de um cartão (não cobre o resto da página), nos dois temas.
 */
export function BurnerHero({ area, auto, onAuto, onStart, last, running, onOpen }: { area: "sdr" | "vendas"; auto: boolean; onAuto: (v: boolean) => void; onStart: () => void; last?: BurnTally | null; running?: boolean; onOpen?: () => void }) {
  const warm = area === "sdr";
  const c = warm ? { a: "#f97316", b: "#f43f5e", c: "#fbbf24", bg: "linear-gradient(160deg,#150704 0%,#3a0f0a 55%,#7a2a0c 120%)", fade: "#2a0d07" } : { a: "#10b981", b: "#14b8a6", c: "#a3e635", bg: "linear-gradient(160deg,#03130e 0%,#07302a 55%,#0b5c3c 120%)", fade: "#06241c" };
  const [help, setHelp] = useState(false);
  useEffect(() => { const r = document.documentElement; r.style.setProperty("--fade", c.fade); return () => { r.style.removeProperty("--fade"); }; }, [c.fade]);
  const embers = Array.from({ length: 64 }, (_, i) => ({ left: `${rnd(i, 1) * 100}%`, size: 6 + rnd(i, 2) * 14, dur: `${7 + rnd(i, 3) * 8}s`, del: `${-rnd(i, 4) * 12}s`, dx: `${(rnd(i, 5) - 0.5) * 12}rem`, col: [c.a, c.b, c.c][i % 3] }));
  return (
    <>
      <div aria-hidden className="spawn-fade pointer-events-none fixed inset-0 z-[1] overflow-hidden" style={{ background: c.bg }}>
        <div className="burn-glow absolute -bottom-48 left-1/2 size-[56rem] -translate-x-1/2 rounded-full blur-3xl" style={{ background: `radial-gradient(circle, ${c.a}bb, ${c.b}55 45%, transparent 70%)` }} />
        {embers.map((e, i) => <span key={i} className="burn-ember" style={{ left: e.left, width: e.size, height: e.size, "--dur": e.dur, "--del": e.del, "--dx": e.dx, "--ec": e.col } as React.CSSProperties} />)}
      </div>

      <button type="button" onClick={() => setHelp((v) => !v)} aria-label={help ? "Fechar ajuda" : "Como funciona"} aria-expanded={help} className="fixed right-4 top-20 z-[3] grid size-11 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20">
        {help ? <X size={20} aria-hidden /> : <HelpCircle size={22} aria-hidden />}
      </button>
      {help && (
        <div role="dialog" aria-label="Como funciona o Dial Burner" className="fixed right-4 top-[8.25rem] z-[3] max-h-[calc(100dvh-10rem)] w-[min(24rem,calc(100vw-2rem))] space-y-4 overflow-y-auto rounded-3xl border border-white/15 bg-black/60 p-4 text-left text-white backdrop-blur-xl">
          <p className="text-sm text-white/80">Sorteia, liga em sequência e só te chama quando alguém atende. O resto vira registro e o próximo já sai.</p>
          <ol className="space-y-2">
            {([[Shuffle, "Sorteia", "O próximo lead sai sozinho, com os números em ordem."], [PhoneCall, "Liga em sequência", "Não atendeu, caixa postal ou URA: registra e segue."], [Zap, "Atendeu? Atende", "Ligação → E-mail → WhatsApp → Finalizar. Depois, volta aqui."]] as const).map(([I, t, d]) => (
              <li key={t} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.06] p-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl shadow" style={{ background: `linear-gradient(135deg,${c.a},${c.b})` }}><I size={17} aria-hidden /></span>
                <span><b className="block leading-tight">{t}</b><span className="text-xs text-white/65">{d}</span></span>
              </li>
            ))}
          </ol>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[.06] px-3 py-2.5 text-sm">
            <input type="checkbox" className="size-4 accent-orange-500" checked={auto} onChange={(e) => onAuto(e.target.checked)} />
            <span><b>Ligar sozinho</b> <span className="text-white/60">· sem apertar Ligar a cada número</span></span>
          </label>
          {last && last.calls > 0 && <p className="text-xs text-white/70">Última rodada: <b className="text-white">{last.calls}</b> ligações · <b className="text-white">{last.bites}</b> atendida(s)</p>}
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 border-t border-white/10 pt-3 text-xs text-white/60">
            {([["A", "atendeu"], ["C", "caixa postal"], ["U", "URA"], ["N", "não atendeu"], ["E", "número errado"], ["P", "pular lead"]] as const).map(([k, t]) => <span key={k} className="inline-flex items-center gap-1.5"><kbd className="figure grid min-w-6 place-items-center rounded-md bg-white/10 px-1.5 py-0.5 font-bold text-white ring-1 ring-white/15">{k}</kbd>{t}</span>)}
          </div>
          <p className="flex items-start gap-2 text-xs text-white/55"><Info size={14} className="mt-px shrink-0" aria-hidden /> Precisa do VocallPhone conectado e livre. Depois de iniciado, o Dial Burner segue ligando em segundo plano em qualquer página (barra no rodapé) até você parar. O ramal leva uns 15 a 20 s para liberar a cada ligação.</p>
        </div>
      )}

      <div className="relative z-[2] flex min-h-[calc(100dvh-9rem)] flex-col items-center justify-center gap-6 px-2 pb-6 text-center text-white">
        <div className="sh-rise space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[.4em] text-white/60">{warm ? "Prospecção" : "Vendas · leads inativos"}</p>
          <h2 className="display text-4xl sm:text-6xl" style={{ backgroundImage: `linear-gradient(90deg,#fff,${c.c},${c.a})`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>DIAL BURNER</h2>
        </div>

        <div className="sh-rise relative grid size-72 place-items-center" style={{ "--d": ".2s" } as React.CSSProperties}>
          {[0, 1.2, 2.4].map((d) => <span key={d} aria-hidden className="burn-ripple absolute size-40 rounded-full border-2" style={{ borderColor: `${c.a}99`, "--d": `${d}s` } as React.CSSProperties} />)}
          <div aria-hidden className="burn-orbit absolute inset-0" style={{ "--t": "34s" } as React.CSSProperties}>
            {ORBIT.map((I, i) => { const ang = (i / ORBIT.length) * 360; return (
              <span key={i} className="absolute left-1/2 top-1/2 -ml-5 -mt-5 size-10" style={{ transform: `rotate(${ang}deg) translateY(-7.4rem) rotate(${-ang}deg)` }}><span className="grid size-10 place-items-center rounded-xl border border-white/15 bg-white/10 text-white/85 backdrop-blur"><I size={17} /></span></span>
            ); })}
          </div>
          <button type="button" onClick={running ? onOpen : onStart} aria-label={running ? "Abrir o Dial Burner em andamento" : "Começar o Dial Burner"} className="burn-go relative grid h-40 w-32 place-items-center">
            <Fire a={c.a} b={c.b} c={c.c} />
          </button>
        </div>

        <p className="sh-rise text-sm font-bold uppercase tracking-[.3em]" style={{ "--d": ".35s", color: c.c } as React.CSSProperties}>{running ? "Rodada em andamento" : "Toque para disparar"}</p>
      </div>
    </>
  );
}
