"use client";

import { FactAsk, FactConflict, type FactsApi } from "@/components/lead-facts";
import { ArrowLeft, Check, Loader2, MessageCircle, Ear, Flame, Lightbulb, Mic, RotateCcw, ShieldAlert, NotebookPen, ShieldCheck, Sparkles, ThumbsUp, ChevronRight, ChevronDown, Brain, Trophy, Search, X, Wand2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fillScript, sayOf, shortCompany, KIND_LABEL, moodOf, postureOf, OUTCOMES, TONE_KEYS, TONES, type ScriptDoc, type ScriptKind, type ScriptTone } from "@/config/scripts";
import { btnGhost } from "@/components/ui";
import { entryOf, moduleOf, baseId } from "@/config/script-modules";
import { suggestModules, visitedModules, type ModuleStat } from "@/config/script-suggest";
import { loadModuleAction, suggestDataAction } from "@/modules/scripts/learn";
import type { ScriptNode } from "@/config/scripts";
import { HScroll } from "./h-scroll";
import { ObservationBox, SpeakerRow } from "./script-extras";
import { GOAL_THEME, MOODS, OUTCOME_ICON, SEGMENT_ICON, tint } from "./script-theme";

/** Retrato do andamento do roteiro: o que foi dito, o que o lead respondeu, as anotações e como terminou. */
export type ScriptRun = { runId: string; scriptId: number; scriptTitle: string; goal: string; segment: string; objective: string | null; contactName: string | null; steps: { id: string; title: string; mood: string; say: string; answer: string | null; kind: ScriptKind | null }[]; notes: string[]; outcome: string | null; finished: boolean };
export type ScriptVars = { empresa?: string | null; /** nome da pessoa com quem se fala (contato do telefone), se houver */ contatoCompleto?: string | null; contato?: string | null; cidade?: string | null; meunome?: string | null };

const KIND: Record<ScriptKind, { hex: string; Icon: typeof ThumbsUp; hint: string }> = {
  ok: { hex: "#22c55e", Icon: ThumbsUp, hint: "Bom sinal" },
  objecao: { hex: "#f97316", Icon: ShieldAlert, hint: "Objeção" },
  neutro: { hex: "#64748b", Icon: ChevronRight, hint: "Segue a conversa" },
};
const CONFETTI = ["#f59e0b", "#22c55e", "#0ea5e9", "#8b5cf6", "#f43f5e"];

/**
 * O roteiro da ligação. O balão mostra EXATAMENTE o que você diz ao lead (com o nome dele já no lugar);
 * a dica é só para você (não se fala). Depois toque no que o lead respondeu e o roteiro avança.
 */
export function ScriptPlayer({ persistKey, hideNoteBox, facts, script, vars, extra, onOutcome, onNote, onRun, onStep, endExtra, floatingCenter = false, objective, onRename, savedPerson = false }: { /** Guarda o ponto da conversa no navegador para retomar depois de recarregar a página. */ persistKey?: string; /** As anotações ficam fora do roteiro (ao lado, em Contatos da ligação). */ hideNoteBox?: boolean; /** Objetivo escolhido antes da ligação: as respostas com destino por objetivo seguem o caminho dele. */ objective?: string; /** Corrigir o nome de quem fala (aparece a linha "Falando com" com o botão). O segundo valor pede corrigir também o contato guardado. */ onRename?: (name: string, alsoSaved: boolean) => void; /** O nome atual é de um contato já guardado no lead. */ savedPerson?: boolean; /** Dados do lead: perguntas do roteiro e respostas que gravam no lead. */ facts?: FactsApi; /** avisa a cada passo novo, com o caminho percorrido (para o painel acompanhar quem está na linha) */ onStep?: (nodeId: string, path: string[]) => void; /** painel no fim da ligação (ex.: as tarefas que ela gerou); recebe o código da ligação */ endExtra?: (ctx: { runId: string }) => React.ReactNode; /** botão flutuante "Centralizar" acima do chat (só nas etapas dos shufflers) */ floatingCenter?: boolean; script: ScriptDoc; vars: ScriptVars; /** painel extra no passo atual (ex.: o campo do nome de quem fala); recebe `pick` para escolher uma resposta */ extra?: (nodeId: string, pick: (i: number) => void) => React.ReactNode; onOutcome?: (o: NonNullable<ScriptDoc["nodes"][number]["outcome"]>) => void; /** chamado com a anotação sugerida quando o operador escolhe uma resposta que tem nota */ onNote?: (note: string) => void; /** chamado a cada resposta escolhida, com o retrato do andamento (para guardar no lead) */ onRun?: (run: ScriptRun) => void }) {
  /** Módulos da galeria encaixados durante a ligação (ids com prefixo g1:, g2:…). */
  const [injected, setInjected] = useState<ScriptNode[]>([]);
  const by = useMemo(() => new Map([...script.nodes, ...injected].map((n) => [n.id, n])), [script, injected]);
  const [trail, setTrail] = useState<{ id: string; kind?: ScriptKind; via?: string; ret?: string }[]>([{ id: script.startId }]);
  useEffect(() => { setTrail([{ id: script.startId }]); setInjected([]); }, [script.id, script.startId]);
  // recarregou a página no meio da ligação: volta ao passo onde estava (e aos módulos encaixados)
  const trailKey = persistKey ? `fey:trail:${persistKey}:${script.id}` : null;
  useEffect(() => {
    if (!trailKey) return;
    try {
      const j = JSON.parse(localStorage.getItem(trailKey) ?? "null") as { at: number; trail: typeof trail; injected: ScriptNode[] } | null;
      if (!j || Date.now() - j.at > 12 * 3_600_000 || !Array.isArray(j.trail) || j.trail.length < 2) return;
      const known = new Map([...script.nodes, ...(j.injected ?? [])].map((n) => [n.id, n]));
      const ok: typeof trail = [];
      for (const t of j.trail) { if (!known.has(t.id)) break; ok.push(t); }
      if (ok.length < 2 || ok[0].id !== script.startId) return;
      setInjected(j.injected ?? []); setTrail(ok);
    } catch { /* sem armazenamento */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trailKey, script.id, script.startId]);
  useEffect(() => {
    if (!trailKey) return;
    try { if (trail.length > 1) localStorage.setItem(trailKey, JSON.stringify({ at: Date.now(), trail, injected })); } catch { /* sem armazenamento */ }
  }, [trailKey, trail, injected]);
  const node = by.get(trail[trail.length - 1].id) ?? script.nodes[0];
  const ended = node.type === "fim";
  useEffect(() => { if (ended && node.outcome) onOutcome?.(node.outcome); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [node.id]);
  useEffect(() => { onStep?.(node.id, trail.map((t) => t.id)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [trail]);
  /** A cada passo, a fala sobe ao topo do painel de rolagem: o texto a ler fica sempre à vista, com as respostas logo abaixo. */
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = card.current; if (!el || trail.length < 2) return;
    const t = setTimeout(() => {
    let sp: HTMLElement | null = el.parentElement;
    while (sp && !(/(auto|scroll)/.test(getComputedStyle(sp).overflowY) && sp.scrollHeight > sp.clientHeight + 1)) sp = sp.parentElement;
    if (sp && sp !== document.body && sp !== document.documentElement) {
      const box = sp.getBoundingClientRect();
      sp.scrollTo({ top: sp.scrollTop + el.getBoundingClientRect().top - box.top - 8, behavior: "smooth" });
    } else {
      // tela estreita: quem rola é a página; leva a fala para logo abaixo do menu, se ela saiu do lugar confortável
      const top = el.getBoundingClientRect().top;
      if (top < 70 || top > window.innerHeight * 0.55) window.scrollTo({ top: window.scrollY + top - 76, behavior: "smooth" });
    }
    }, 360);
    return () => clearTimeout(t);
  }, [trail.length]);
  const steps = trail.length - 1;
  const good = trail.filter((t) => t.kind === "ok").length;
  const hurdles = trail.filter((t) => t.kind === "objecao").length;
  const mood = MOODS[moodOf(node)];
  const goal = GOAL_THEME[script.goal];
  const Seg = SEGMENT_ICON[script.segment] ?? Sparkles;

  const [tone, setToneState] = useState<ScriptTone>("normal");
  useEffect(() => { try { const t = localStorage.getItem("script_tone"); if (t === "formal" || t === "solto" || t === "normal") setToneState(t); } catch { /* sem armazenamento */ } }, []);
  const setTone = (t: ScriptTone) => { setToneState(t); try { localStorage.setItem("script_tone", t); } catch { /* sem armazenamento */ } };
  const [noted, setNoted] = useState<string[]>([]);
  const [runId, setRunId] = useState(() => crypto.randomUUID());
  useEffect(() => { setNoted([]); setRunId(crypto.randomUUID()); }, [script.id, script.startId]);
  const restart = () => { setInjected([]); setTrail([{ id: script.startId }]); setNoted([]); setRunId(crypto.randomUUID()); };
  useEffect(() => {
    if (!onRun || trail.length < 2) return;
    const steps = trail.map((t, i) => { const n = by.get(t.id); return { id: t.id, title: n?.title ?? t.id, mood: n ? moodOf(n) : "apoio", say: n ? fillScript(sayOf(n, tone), vars) : "", answer: trail[i + 1]?.via ?? null, kind: trail[i + 1]?.kind ?? null }; });
    const last = by.get(trail[trail.length - 1].id);
    onRun({ runId, scriptId: script.id, scriptTitle: script.title, goal: script.goal, segment: script.segment, objective: objective ?? null, contactName: vars.contatoCompleto ?? null, steps, notes: noted, outcome: last?.type === "fim" ? last.outcome ?? null : null, finished: last?.type === "fim" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trail, noted, runId, tone]);
  /** Para onde a resposta leva: o destino do objetivo escolhido, se houver, ou o destino de sempre. */
  const destOf = useCallback((op: ScriptDoc["nodes"][number]["options"][number]) => (objective && op.goto?.[objective]) || op.to, [objective]);
  const [hit, setHit] = useState<number | null>(null);
  const pick = useCallback((i: number) => {
    const op = node.options[i];
    const to0 = op ? destOf(op) : null;
    const back = to0 === "§voltar" ? [...trail].reverse().find((x) => x.ret)?.ret ?? null : null;
    const to = back ?? to0;
    if (!op || !to || !by.has(to)) return;
    setHit(i); setTimeout(() => setHit((h) => (h === i ? null : h)), 700);
    if (op.fact && facts) void facts.record(op.fact.key, op.fact.value);
    if (op.note) { onNote?.(op.note); setNoted((l) => (l.includes(op.note!) ? l : [...l, op.note!])); }
    setTrail((t) => [...t, { id: to, kind: op.kind, via: back ? "Voltou ao roteiro" : op.label }]);
    if (!back) { try { window.dispatchEvent(new CustomEvent("fey:script-answer", { detail: { label: op.label } })); } catch { /* sem window */ } }
  }, [node, by, onNote, facts, destOf, trail]);

  /** Busca de objeção: o operador salta direto para a resposta certa, sem navegar pelos menus. */
  const [quick, setQuick] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => { setQuick(false); setQ(""); }, [node.id]);
  const objections = useMemo(() => [...script.nodes, ...injected].filter((n) => n.type === "fala" && moodOf(n) === "objecao" && !/^obj_menu/.test(n.id)), [script, injected]);
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const found = useMemo(() => { const k = norm(q.trim()); return objections.filter((n) => n.id !== node.id && (!k || norm(`${n.title} ${n.say}`).includes(k))).slice(0, 12); }, [objections, q, node.id]);
  const jump = (id: string, title: string) => { setTrail((tr) => [...tr, { id, kind: "objecao", via: `Objeção: ${title}` }]); };

  /** Sugestões de módulos: regras de partida + o que as ligações guardadas mostram. */
  const [sdata, setSdata] = useState<{ stats: Record<string, ModuleStat>; gallery: string[] }>({ stats: {}, gallery: [] });
  useEffect(() => { let live = true; suggestDataAction(script.goal, script.segment).then((d) => live && setSdata(d)).catch(() => {}); return () => { live = false; }; }, [script.goal, script.segment]);
  const inScript = useMemo(() => new Set(script.nodes.map((n) => moduleOf(n.id)?.key).filter((k): k is string => !!k)), [script]);
  const ids = trail.map((t) => baseId(t.id));
  const suggestions = useMemo(() => {
    const visited = visitedModules(ids);
    const objs = ids.map((i) => moduleOf(i)).filter((m) => m?.category === "objecao").map((m) => m!.key);
    const loadable = [...new Set([...inScript, ...sdata.gallery])];
    return suggestModules({ node: baseId(node.id), goal: script.goal, objective: objective ?? null, visited, current: moduleOf(node.id)?.key ?? null, objections: objs, good, hurdles }, loadable, sdata.stats, 3).map((s) => ({ ...s, gallery: !inScript.has(s.key) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trail, sdata, inScript, objective, script.goal]);
  const [taking, setTaking] = useState<string | null>(null);
  const take = async (s: { key: string; title: string; gallery: boolean }) => {
    if (taking) return; const via = `Sugestão: ${s.title}`;
    if (!s.gallery) { const e = entryOf(script.nodes, s.key); if (e) setTrail((tr) => [...tr, { id: e, kind: "neutro", via }]); return; }
    setTaking(s.key);
    const prefix = `g${injected.length ? Math.max(...injected.map((n) => Number(/^g(\d+):/.exec(n.id)?.[1] ?? 0))) + 1 : 1}:`;
    const m = await loadModuleAction(s.key, script.segment, prefix).catch(() => null);
    setTaking(null);
    if (!m) return;
    setInjected((l) => [...l, ...m.nodes]);
    setTrail((tr) => [...tr, { id: m.entry, kind: "neutro", via, ret: tr[tr.length - 1].id }]);
  };

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ended) return;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 9) pick(n - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [ended, pick]);

  const success = ended && node.outcome && node.outcome !== "encerrar";
  const OutIcon = node.outcome ? OUTCOME_ICON[node.outcome] : Trophy;

  return (
    <div ref={root} className="space-y-4 max-sm:pr-7">
      {facts ? <FactConflict facts={facts} /> : null}
      {facts && (facts.saving.length > 0 || facts.saved) && <p role="status" className={`fixed bottom-4 right-4 z-[70] inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-white shadow-xl script-pop ${facts.saving.length ? "bg-accent" : "bg-ok"}`}>{facts.saving.length ? <><Loader2 size={15} className="animate-spin" aria-hidden /> Registrando no lead…</> : <><Check size={15} aria-hidden /> Registrado no lead</>}</p>}
      {/* Quem é o lead: nome completo bem pequeno, nome falado em destaque */}
      {vars.empresa && (
        <div className="flex flex-wrap items-end justify-between lg:hidden gap-x-4 gap-y-1 px-1">
          <div className="min-w-0 leading-tight">
            {shortCompany(vars.empresa) !== vars.empresa.trim() && <p className="truncate text-[10px] uppercase tracking-wide text-muted">{vars.empresa}</p>}
            <p className="truncate text-lg font-extrabold">{shortCompany(vars.empresa)}</p>
          </div>
          {vars.contatoCompleto && !onRename && <p className="text-xs text-muted">Falando com <b className="text-ink">{vars.contatoCompleto}</b></p>}
        </div>
      )}
      {/* HUD: objetivo, nível e barra de XP (cada etapa avança a barra; bons sinais dão pontos) */}
      <div className="relative overflow-hidden rounded-3xl border p-3" style={tint(goal.hex, 9, 35)}>
        <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full blur-2xl" style={{ background: `color-mix(in srgb, ${goal.hex} 28%, transparent)` }} />
        <div className="relative flex flex-wrap items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-white shadow-lg" style={{ background: goal.hex, boxShadow: `0 6px 18px color-mix(in srgb, ${goal.hex} 40%, transparent)` }}><goal.Icon size={22} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: goal.hex }}>Missão · {goal.short}</p>
            <p className="truncate text-sm font-semibold lg:hidden xl:block">{goal.mission}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
            {vars.contatoCompleto && !onRename && <span className="hidden items-center gap-1 rounded-full bg-panel/80 px-2.5 py-1 lg:inline-flex" title="Com quem você fala"><Mic size={13} aria-hidden /> <b>{vars.contatoCompleto}</b></span>}
            <span className="inline-flex items-center gap-1 rounded-full bg-panel/80 px-2.5 py-1" title="Etapas da conversa"><Seg size={13} aria-hidden /> Nível {Math.floor(steps / 3) + 1}</span>
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1" style={{ ...tint("#22c55e", 16, 40), border: "1px solid" }} title="Bons sinais do lead"><Flame size={13} aria-hidden style={{ color: "#16a34a" }} /> {good}</span>
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1" style={{ ...tint("#f97316", 16, 40), border: "1px solid" }} title="Objeções enfrentadas"><ShieldCheck size={13} aria-hidden style={{ color: "#ea580c" }} /> {hurdles}</span>
          </div>
        </div>
        <div className="relative mt-2.5 h-2 overflow-hidden rounded-full bg-panel/70" role="progressbar" aria-label="Avanço da conversa" aria-valuemin={0} aria-valuemax={3} aria-valuenow={steps % 3}>
          <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out" style={{ width: `${ended ? 100 : ((steps % 3) / 3) * 100 + 8}%`, background: `linear-gradient(90deg, ${goal.hex}, color-mix(in srgb, ${goal.hex} 55%, #fff))` }} />
        </div>
      </div>

      {onRename && <SpeakerRow name={vars.contatoCompleto ?? ""} canFixSaved={savedPerson} onRename={onRename} />}

      {/* Mapa do caminho (toque numa etapa para voltar a ela) */}
      <HScroll className="flex items-center gap-1 px-2 py-1" label="Caminho percorrido">
        {trail.map((t, i) => {
          const n = by.get(t.id); const m = MOODS[n ? moodOf(n) : "apoio"]; const last = i === trail.length - 1;
          return (
            <div key={`${t.id}-${i}`} className="flex items-center gap-1">
              <button type="button" disabled={last} onClick={() => setTrail((x) => x.slice(0, i + 1))} title={`${m.label}: ${n?.title ?? t.id}`} aria-label={`Voltar para ${n?.title ?? t.id}`}
                className={`grid size-8 shrink-0 place-items-center rounded-full border-2 transition ${last ? "script-ring text-white" : "hover:scale-110"}`}
                style={last ? { background: m.hex, borderColor: m.hex, ["--ring" as string]: m.hex } : { ...tint(m.hex, 18, 55), color: m.hex }}><m.Icon size={15} aria-hidden /></button>
              {!last && <span aria-hidden className="h-0.5 w-4 shrink-0 rounded" style={{ background: `color-mix(in srgb, ${m.hex} 45%, transparent)` }} />}
            </div>
          );
        })}
        {!ended && <span aria-hidden className="ml-1 text-xs text-muted">…</span>}
      </HScroll>

      <div role="radiogroup" aria-label="Tom da fala" className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-muted">Tom</span>
        <span className="inline-flex gap-1 rounded-xl border border-line bg-panel p-1">
          {TONE_KEYS.map((k) => <button key={k} type="button" role="radio" aria-checked={tone === k} title={TONES[k].hint} onClick={() => setTone(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${tone === k ? "bg-grad text-on-accent shadow-sm" : "text-muted hover:bg-sunk hover:text-ink"}`}>{TONES[k].label}</button>)}
        </span>
      </div>

      {/* Palco */}
      <div key={node.id} ref={card} className="script-pop relative overflow-hidden rounded-3xl border-2 bg-panel" style={{ borderColor: `color-mix(in srgb, ${mood.hex} 55%, transparent)` }}>
        <div className="flex items-center gap-2.5 px-4 py-2.5 text-white" style={{ background: mood.hex }}>
          <span className="grid size-8 place-items-center rounded-full bg-white/25"><mood.Icon size={17} aria-hidden className={moodOf(node) === "objecao" ? "script-shake" : ""} /></span>
          <div className="min-w-0 flex-1 leading-tight"><p className="truncate text-sm font-bold">{node.title}</p><p className="text-[11px] opacity-90">{mood.hint}</p></div>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          {steps > 0 && (
            <button type="button" onClick={() => setTrail((t) => t.slice(0, -1))} title="Clicou na resposta errada? Volta para a fala anterior" className="inline-flex min-h-10 items-center gap-2 rounded-xl border-2 px-3.5 text-sm font-bold shadow-sm transition hover:-translate-y-0.5 active:scale-[0.98]" style={{ ...tint(mood.hex, 14, 55), color: `color-mix(in srgb, ${mood.hex} 75%, var(--ink))` }}>
              <ArrowLeft size={16} aria-hidden /> Voltar um passo
            </button>
          )}
          {ended ? (
            <div className="relative flex flex-col items-center gap-3 py-2 text-center">
              {success && (
                <div aria-hidden className="pointer-events-none absolute inset-x-0 top-6 h-0">
                  {Array.from({ length: 28 }, (_, i) => <i key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, background: CONFETTI[i % 5], ["--dx" as string]: `${((i * 53) % 120) - 60}px`, ["--dy" as string]: `${90 + ((i * 29) % 140)}px`, ["--rot" as string]: `${(i * 71) % 360}deg`, animationDelay: `${(i % 7) * 0.05}s` }} />)}
                </div>
              )}
              <span className={`grid size-16 place-items-center rounded-2xl text-white shadow-lg ${success ? "script-bounce" : ""}`} style={{ background: success ? "#22c55e" : "#64748b" }}><OutIcon size={30} aria-hidden /></span>
              <div>
                <p className="text-xl font-extrabold">{success ? "Objetivo alcançado!" : "Conversa encerrada"}</p>
                <p className="text-sm font-semibold" style={{ color: success ? "#16a34a" : undefined }}>{node.outcome ? OUTCOMES[node.outcome].label : node.title}</p>
              </div>
              <p className="max-w-md whitespace-pre-line text-base">{fillScript(sayOf(node, tone), vars)}</p>
              {node.outcome && <p className="max-w-md rounded-xl bg-sunk px-3 py-2 text-sm text-muted">{OUTCOMES[node.outcome].hint}</p>}
              <p className="flex flex-wrap justify-center gap-2 text-xs font-semibold">
                <span className="rounded-full bg-sunk px-2.5 py-1">{trail.length} etapas</span>
                <span className="rounded-full px-2.5 py-1" style={tint("#22c55e", 16, 40)}>{good} bons sinais</span>
                <span className="rounded-full px-2.5 py-1" style={tint("#f97316", 16, 40)}>{hurdles} objeções enfrentadas</span>
              </p>
              {endExtra?.({ runId })}
            </div>
          ) : (
            <>
              <div className="relative rounded-3xl px-5 py-5 sm:px-6 sm:py-6" style={{ ...tint(mood.hex, 8, 28), border: "1px solid", borderLeft: `6px solid ${mood.hex}` }}>
                <MessageCircle aria-hidden size={22} className="absolute right-4 top-4 opacity-25" style={{ color: mood.hex }} />
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: mood.hex }}>Fale agora</p>
                <p className="mt-1 whitespace-pre-line text-xl font-medium leading-relaxed sm:text-2xl sm:leading-relaxed">{fillScript(sayOf(node, tone), vars)}</p>
              </div>
              {extra?.(node.id, pick)}
            </>
          )}
        </div>
      </div>

      {/* Respostas */}
      {!ended && (
        <div className="space-y-2 tall:lg:sticky tall:lg:bottom-0 tall:lg:z-10 tall:lg:-mx-4 tall:lg:max-h-[36dvh] tall:lg:overflow-y-auto tall:lg:border-t tall:lg:border-line tall:lg:bg-panel/95 tall:lg:px-4 tall:lg:pb-2 tall:lg:pt-2.5 tall:lg:backdrop-blur">
          <p className="flex items-center gap-2 text-sm font-bold"><Ear size={16} aria-hidden className="text-accent" /> O que o lead respondeu?</p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14.5rem),1fr))] gap-2">
            {node.options.map((op, i) => {
              const k = KIND[op.kind]; const Icon = k.Icon; const dest = destOf(op); const off = !dest || (dest === "§voltar" ? !trail.some((x) => x.ret) : !by.has(dest));
              return (
                <button key={i} type="button" disabled={off} onClick={() => pick(i)} style={{ ...tint(k.hex, 9, 45), ["--c" as string]: `color-mix(in srgb, ${k.hex} 55%, transparent)` }}
                  className={`script-ans relative flex min-h-14 items-center gap-3 lg:min-h-[3.5rem] rounded-2xl border-2 px-3 py-2.5 text-left font-medium disabled:opacity-50 ${hit === i ? "ans-hit" : ""}`}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-sm" style={{ background: k.hex }}><Icon size={19} aria-hidden /></span>
                  <span className="flex-1 text-[15px] leading-snug">{op.label}<span className="mt-0.5 block text-[11px] font-semibold uppercase tracking-wide" style={{ color: k.hex }}>{KIND_LABEL[op.kind]}</span></span>
                  {hit === i ? <span aria-hidden className="script-pop grid size-6 shrink-0 place-items-center rounded-full bg-ok text-white"><Check size={14} /></span> : <kbd className="hidden size-6 shrink-0 place-items-center rounded-md border border-line bg-panel text-xs font-bold text-muted sm:grid">{i + 1}</kbd>}
                </button>
              );
            })}
          </div>
          {/* Apoio logo abaixo das respostas, fechado por padrão: tudo ao alcance do dedo */}
          {(node.tip || (facts && node.ask?.length)) && (
        <div className="space-y-2">
          {node.tip && (
            <details className="group rounded-2xl border border-line bg-panel">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3 text-sm font-semibold text-muted transition hover:text-ink"><Lightbulb size={15} aria-hidden className="text-warn" /> Dica para esta fala<ChevronDown size={15} aria-hidden className="ml-auto transition group-open:rotate-180" /></summary>
              <p className="px-3 pb-3 text-sm"><span aria-hidden className="mr-1">{postureOf(node).emoji}</span><b>Postura:</b> {postureOf(node).text}. {node.tip}</p>
            </details>
          )}
          {facts && node.ask?.length ? (
            <details className="group rounded-2xl border border-line bg-panel">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3 text-sm font-semibold text-muted transition hover:text-ink"><Brain size={15} aria-hidden className="text-accent" /> Guardar o que ele disse<ChevronDown size={15} aria-hidden className="ml-auto transition group-open:rotate-180" /></summary>
              <div className="px-3 pb-3"><FactAsk facts={facts} ask={node.ask} nodeId={node.id} /></div>
            </details>
          ) : null}
        </div>
      )}
          {suggestions.length > 0 && (
            <div className="rounded-2xl border border-accent/30 bg-accent/5 p-2.5" aria-label="Sugestões para este momento">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent"><Wand2 size={13} aria-hidden /> Sugestões para agora <span className="font-normal normal-case text-muted">(você decide)</span></p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-2">
                {suggestions.map((s) => (
                  <button key={s.key} type="button" disabled={!!taking} onClick={() => void take(s)} title={s.why} className="rounded-xl border border-line bg-panel px-3 py-2 text-left transition hover:border-accent disabled:opacity-60">
                    <span className="flex items-center gap-1.5 text-sm font-bold">{s.title}{s.gallery && <span className="rounded-full bg-sunk px-1.5 text-[10px] font-semibold text-muted">galeria</span>}</span>
                    <span className="mt-0.5 block text-xs text-muted">{taking === s.key ? "Carregando…" : s.why}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {objections.length > 0 && (
            <div className="pt-1">
              {!quick ? (
                <button type="button" className={btnGhost} onClick={() => setQuick(true)}><Search size={15} aria-hidden /> Buscar objeção</button>
              ) : (
                <div className="space-y-2 rounded-2xl border border-line bg-sunk/50 p-2.5">
                  <div className="flex items-center gap-2">
                    <Search size={15} aria-hidden className="shrink-0 text-muted" />
                    <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="O que o lead disse? Ex.: caro, fornecedor, prazo" className="min-w-0 flex-1 rounded-lg border border-line bg-panel px-3 py-2 text-sm" aria-label="Buscar objeção" />
                    <button type="button" className={btnGhost} onClick={() => { setQuick(false); setQ(""); }} aria-label="Fechar a busca"><X size={15} aria-hidden /></button>
                  </div>
                  {found.length === 0 ? <p className="px-1 text-sm text-muted">Nenhuma objeção com esse texto.</p> : (
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-2">
                      {found.map((n) => <button key={n.id} type="button" onClick={() => jump(n.id, n.title)} className="flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-left text-sm font-medium transition hover:border-[#f97316]"><ShieldAlert size={15} aria-hidden style={{ color: "#ea580c" }} className="shrink-0" />{n.title}</button>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {!hideNoteBox && <ObservationBox onAdd={(text) => { onNote?.(text); setNoted((l) => (l.includes(text) ? l : [...l, text])); }} />}
      {noted.length > 0 && <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted"><NotebookPen size={13} aria-hidden /> Anotado na observação: {noted.map((n) => <span key={n} className="rounded-full bg-sunk px-2 py-0.5 font-medium text-ink">{n}</span>)}</p>}
      {steps > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnGhost} onClick={() => setTrail((t) => t.slice(0, -1))}><ArrowLeft size={15} aria-hidden /> Voltar um passo</button>
          <button type="button" className={btnGhost} onClick={restart}><RotateCcw size={15} aria-hidden /> Recomeçar</button>
        </div>
      )}
    </div>
  );
}
