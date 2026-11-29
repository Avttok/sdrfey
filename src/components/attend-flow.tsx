"use client";

import { Select } from "@/components/select";
import { callNumber } from "@/components/call-number";
import { ResultMenu, type ResultPick } from "@/components/result-menu";
import { outcomeOf } from "@/config/touches";
import { resolveTouchAction, startTouchAction } from "@/modules/touches/actions";
import { announceDone, settleTouch, touchFor, trackTouch, useTouchScope, useTouchVersion, type TouchDone } from "@/lib/touch-bus";
import { Pencil, SearchCheck, Timer, UserRound, Flag, Ban, Building2, CalendarCheck, Check, ClipboardList, ChevronDown, ChevronLeft, ChevronRight, Copy, FileText, Mail, MessageCircle, Phone, Send, Plus, RotateCcw, History, SkipForward, ScrollText, Square, Tag, TriangleAlert, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { invalidReq } from "@/components/invalid-confirm";
import { ConfirmDialog, useConfirm } from "@/components/confirm-dialog";
import { DateInput } from "@/components/date-input";
import { GoalBar } from "@/components/goal-bar";
import { CopyVal } from "@/components/copy-val";
import { useVocall } from "@/components/vocall-provider";
import { ProductHints } from "@/components/product-hints";
import type { Reco } from "@/modules/recommendations/data";
import { EnrichBlocks, LeadKnowledge, ReviewToggle, useLeadFacts } from "@/components/lead-facts";
import type { Knowledge } from "@/modules/facts/queries";
import { ScriptPicker } from "@/components/script-picker";
import { RunTasks } from "@/components/run-tasks";
import { saveScriptRunAction } from "@/modules/scripts/runs";
import type { ScriptRun } from "@/components/script-player";
import { TalkingTo } from "@/components/talking-to";
import { LiveContacts } from "@/components/live-contacts";
import { renamePersonAction, type CapturedChannel, type CapturedPerson } from "@/modules/leads/capture";
import { guessSegment, type ScriptDoc, type ScriptGoal } from "@/config/scripts";
import { LeadLinks } from "@/components/lead-links";
import { LeadInfoPanel } from "@/components/lead-info-panel";
import { TagChip } from "@/components/tag-chip";
import { QuickTasks } from "@/components/quick-tasks";
import { PostCallHint } from "@/components/post-call-hint";
import { ChatLinkInput, DISCARD_REASONS, DiscardReasons, ReviewPicker, ResultPicker, type FinalResult, DestPicker, FinalActions, FlashTag, SellerQueue, TagDeck, VisitFields } from "@/components/attend-final";
import { useBusyWhile, useToast } from "@/components/toast";
import { Modal } from "@/components/modal";
import { btnGhost, btnPrimary, inputCls, panelCls } from "@/components/ui";
import { chatproUrl, cleanRole, fmtCnpj, fmtDateTime, fmtPhone } from "@/lib/format";
import { clearBurnSession, hasBurnSession, markBurnResume, takeBurnStart } from "@/lib/burn-handoff";
import { finishSalesShuffleAction, saveSalesShuffleAction, startSalesShuffleAction } from "@/modules/sales/actions";
import { isAccountingEmail } from "@/config/accounting";
import { addChannelAction, discardAction, editChannelAction, setChatLinkAction, heartbeatAction, markCheckAction, markWrongAction, releaseAction, removeChannelAction, resetLeadAction, saveAction, skipAction, startAction, startedAction } from "@/modules/leads/actions";
import { htmlToText, renderHtml, renderTemplate } from "@/modules/email/render";
import type { LeadView, TagCatalog } from "@/modules/leads/view";
import type { Goals } from "@/modules/settings/goals";

export type PreviousAttendance = { by: string; at: string; channels: string[]; note: string | null; /** salvo hoje: vira o aviso de atendimento do mesmo dia */ sameDay?: boolean };
type Template = { id: number; name: string; subject: string; body: string; bodyHtml: string | null };
/** Estas situações vêm do resultado escolhido no passo seguinte (qualificar, salvar ou descartar): não são marcadas na etapa das tags. */
const HIDDEN_SITUATIONS = new Set(["descartado", "inexistente", "segmento_errado"]);
const STEPS = ["Perfil", "E-mail", "WhatsApp", "Ligação", "Finalizar"] as const;
const STEP_ICON = [UserRound, Mail, MessageCircle, Phone, Flag] as const;
/** Cada etapa tem sua cor, como os objetivos do roteiro. */
const STEP_HEX = ["#6366f1", "#ef4444", "#22c55e", "#0ea5e9", "#f59e0b"] as const;
const stTint = (hex: string, a = 18, b = 4) => `linear-gradient(145deg, color-mix(in srgb, ${hex} ${a}%, var(--panel)), color-mix(in srgb, ${hex} ${b}%, var(--panel)) 70%)`;
const stIcon = (hex: string) => `linear-gradient(135deg, ${hex}, color-mix(in srgb, ${hex} 62%, #000))`;
const STEP_HINT = ["Conheça a empresa e confira os contatos", "Envie o e-mail com o modelo certo", "Chame no WhatsApp com um toque", "Copie o número e ligue", "Registre o resultado e siga em frente"] as const;

/** Título de cada etapa: ícone, nome e uma linha de ajuda. */
function StepTitle({ i }: { i: number }) {
  const I = STEP_ICON[i], hex = STEP_HEX[i];
  return (
    <div className="step-title relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 p-3" style={{ background: stTint(hex, 22, 5), borderColor: `color-mix(in srgb, ${hex} 45%, transparent)` }}>
      <I aria-hidden size={80} strokeWidth={1.4} className="pointer-events-none absolute -bottom-4 -right-2 -rotate-12 opacity-[.13]" style={{ color: hex }} />
      <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl text-white shadow-md" style={{ background: stIcon(hex) }}><I size={22} aria-hidden /></span>
      <div className="relative min-w-0 flex-1"><h2 className="display text-xl leading-tight">{STEPS[i]}</h2><p className="text-xs text-muted">{STEP_HINT[i]}</p></div>
      <span className="figure relative shrink-0 rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: hex }}>Etapa {i + 1} de {STEPS.length}</span>
    </div>
  );
}

/** Quanto tempo já se passou neste lead. */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return <span className="figure">{String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</span>;
}

export const copy = async (text: string, toast: ReturnType<typeof useToast>) => {
  try {
    await navigator.clipboard.writeText(text);
    toast("info", `Copiado: ${text}`);
  } catch {
    toast("warn", "Não consegui copiar. Selecione e copie manualmente.");
  }
};

/** Leads que a pessoa deixou de propósito (Parar/Pular/Descartar). Fica fora do componente porque a tela pode remontar durante o redirecionamento. */
const LEFT = new Set<number>();

export function AttendFlow({ touched = [], knowledge, autoEnrichOn = false, lead, catalog, templates, myName, showMap, previous, doneToday, scheduledToday, goals, sellers, sales, queue, scripts: scriptsIn = [], roteiroOff = false, recos = [], scriptGoal }: { /** Contatos feitos nos últimos 30 dias por qualquer pessoa: viram "Enviado por…". */ touched?: { channel: string; target: string; by: string; at: string }[]; roteiroOff?: boolean; /** Dados já guardados do lead, o catálogo de campos e as outras unidades. */ knowledge: Knowledge; /** Categoria do roteiro que combina com a situação do lead. */ scriptGoal?: ScriptGoal; /** Produtos para oferecer, por tipo de cliente. */ recos?: Reco[]; /** Scripts de ligação que a pessoa pode usar (do time e dela). */ scripts?: ScriptDoc[]; /** Fila de distribuição aos vendedores: ligada? e quem é o próximo. */ queue?: { on: boolean; nextId: number | null }; /** Consulta automática de CNPJ ligada pelo Adm: o shuffler não consulta sozinho. */ autoEnrichOn?: boolean; /** Modo vendedor (lead inativo): mesmo fluxo, destinos diferentes no fim. */ sales?: { shuffleId: number }; sellers: { id: number; name: string }[]; lead: LeadView; catalog: TagCatalog; templates: Template[]; myName: string; showMap: boolean; previous: PreviousAttendance | null; doneToday: number; scheduledToday: number; goals: Goals }) {
  const scripts = roteiroOff ? [] : scriptsIn;
  const toast = useToast();
  const vocall = useVocall();
  const [pending, start] = useTransition();
  const openedAt = useRef(Date.now());
  useBusyWhile(pending);
  const { ask, dialog } = useConfirm(pending);
  const [step, setStep] = useState(0);
  const [tagStep, setTagStep] = useState(0); // mini-etapa das tags dentro da etapa 5; ao passar da última, mostra o restante
  useEffect(() => { if (step !== 4) setTagStep(0); }, [step, lead.id]);
    const [used, setUsed] = useState<Set<string>>(new Set());
  const [temperature, setTemperature] = useState<string | null>(lead.tags.find((t) => t.groupKey === "temperatura")?.key ?? null);
  const [qualification, setQualification] = useState<"qualificado" | "desqualificado" | null>((lead.tags.find((t) => t.groupKey === "qualificacao")?.key as never) ?? null);
  const [situations, setSituations] = useState<Set<string>>(new Set(lead.tags.filter((t) => t.groupKey === "situacao").map((t) => t.key)));
  const [note, setNote] = useState(lead.notes ?? "");
  const [visit, setVisit] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [visitLink, setVisitLink] = useState("");
  const [visitAlready, setVisitAlready] = useState(false);
  /** Como o atendimento termina: qualificado (agenda), salvo (revisão) ou descartado (com motivo). */
  const [result, setResult] = useState<FinalResult>("salvo");
  /** Lado direito da ligação: blocos de informação (padrão) ou o roteiro. Um de cada vez. */
  const [rightMode, setRightMode] = useState<"info" | "script">("info");
  const [discardWhy, setDiscardWhy] = useState("");
  const [reviewDays, setReviewDays] = useState<number | null>(null);
  const [visitPublic, setVisitPublic] = useState(false);
  const dir = useRef<"fwd" | "back">("fwd");
  /** Para onde o lead vai ao final: ninguém, vendedores (negociação imediata) ou representante (visita). */
  const [dest, setDest] = useState<"none" | "sellers" | "reps" | "visit" | "sdr">("none");
  const [sellerId, setSellerId] = useState<number | null>(null);
  const showVisit = dest === "reps" || dest === "sellers" || dest === "visit";
  const home = sales ? "/shuffler-vendas" : "/atender";
  const nextLead = () => (sales ? startSalesShuffleAction() : startAction());
  /** Sair do lead de propósito (Parar, Pular, Descartar): o batimento não pode tratar isso como inatividade. */
  /** Atendimento concluído ou deixado de propósito: apaga o que estava guardado para retomar. */
  const clearSaved = () => { try { localStorage.removeItem(`fey:sent:${sales ? "v" : "s"}${lead.id}`); const p = `${sales ? "v" : "s"}${lead.id}`; localStorage.removeItem(`fey:attend:${p}`); localStorage.removeItem(`fey:pick:${p}`); for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k?.startsWith(`fey:trail:${p}:`)) localStorage.removeItem(k); } } catch { /* sem armazenamento */ } };
  const leaving = { get current() { return LEFT.has(lead.id); } };
  const leave = async <R extends { ok: boolean }>(fn: () => Promise<R>): Promise<R> => {
    LEFT.add(lead.id);
    let r: R; try { r = await fn(); } catch (e) { clearSaved(); throw e; }
    if (!r.ok) LEFT.delete(lead.id); else clearSaved();
    return r; // se lançar (redirect do servidor ao parar), segue "saindo": a tela já está trocando
  };
  const skipThis = () => (sales ? finishSalesShuffleAction(sales.shuffleId, "skipped", "") : skipAction(lead.id));
  const releaseThis = () => (sales ? finishSalesShuffleAction(sales.shuffleId, "released", "").then(async (r) => { if (r.ok) { router.replace("/shuffler-vendas"); router.refresh(); } return r; }) : releaseAction(lead.id));
  const discardLabel = () => { const r = DISCARD_REASONS.find((x) => x.key === discardWhy); return r ? `Descartado (${r.kind.toLowerCase()}): ${r.label}` : "Descartado no atendimento"; };
  const discardThis = () => (sales ? finishSalesShuffleAction(sales.shuffleId, "no_interest", discardLabel()) : discardAction(lead.id, discardLabel()));
  const saveThis = (p: ReturnType<typeof payload>) => (sales ? saveSalesShuffleAction(sales.shuffleId, p as never, (dest === "visit" || dest === "sdr" ? dest : "none")) : saveAction(p as never)).then((r) => { if (r.ok) clearSaved(); return r; });
  const [newValue, setNewValue] = useState("");
  const [tplId, setTplId] = useState(templates[0]?.id ?? 0);
  const [emailSel, setEmailSel] = useState<string[]>([]);
  const router = useRouter();
  /** Lead com situação cadastral diferente de ATIVA: pergunta antes de seguir (uma vez por lead). */
  const [statusAck, setStatusAck] = useState<number | null>(null);
  const status = lead.registrationStatus?.trim().toUpperCase() ?? null;
  /** Lead que outra pessoa (ou você) já atendeu: mostra quem, quando e o resultado antes de seguir. */
  const [priorAck, setPriorAck] = useState<number | null>(null);
  const sameDay = !!previous?.sameDay && !sales;
  const priorOpen = !!previous && !sameDay && priorAck !== lead.id;
  /** Mesmo dia: por padrão o atendimento se funde com o anterior (conta uma vez só); "Novo atendimento" conta outro. */
  const [dayAck, setDayAck] = useState<number | null>(null);
  const [newAttendance, setNewAttendance] = useState(false);
  const dayOpen = sameDay && dayAck !== lead.id;
  const inactive = !priorOpen && !!status && status !== "ATIVA" && statusAck !== lead.id;
  const seek = () => run(() => leave(async () => { const r = await skipThis(); if (r.ok) { if (burnRef.current) backToBurner(); else await nextLead(); } return r; }));

  /** Contatos anotados durante a ligação (já salvos no lead; entram na hora na lista, sem recarregar). */
  const [extraPeople, setExtraPeople] = useState<CapturedPerson[]>([]);
  const [extraChannels, setExtraChannels] = useState<CapturedChannel[]>([]);
  const [talkingId, setTalkingId] = useState<number | null>(null);
  /** Nome digitado em “Conversando agora com”; vazio/nulo = segue a pessoa escolhida nos telefones. */
  const [spoken, setSpoken] = useState<string | null>(null);
  const [contactSignal] = useState(0);
  const [renamed, setRenamed] = useState<Record<number, string>>({});
  const [roleOf, setRoleOf] = useState<Record<number, string | null>>({});
  const [gonePeople, setGonePeople] = useState<Set<number>>(new Set());
  const [goneChannels, setGoneChannels] = useState<Set<number>>(new Set());
  const allPeople = [...lead.people, ...extraPeople.filter((p) => !lead.people.some((x) => x.id === p.id))].filter((p) => !gonePeople.has(p.id)).map((p) => ({ ...p, ...(renamed[p.id] ? { name: renamed[p.id] } : {}), ...(p.id in roleOf ? { roleTitle: roleOf[p.id] } : {}) }));
  /** Números que já se soube não ter WhatsApp (do cadastro ou marcados agora). */
  const [editPhone, setEditPhone] = useState<{ id: number; v: string } | null>(null);
  const [noWpp, setNoWpp] = useState<Set<string>>(new Set());
  const allChannels = [...lead.channels, ...extraChannels.filter((c) => !lead.channels.some((x) => x.kind === c.kind && x.value === c.value))].filter((c) => !(c.kind === "email" && isAccountingEmail(c.value)) && !goneChannels.has(c.id)).map((c) => ({ ...(noWpp.has(c.value) ? { ...c, noWhatsapp: true } : c), ...(c.personId != null && gonePeople.has(c.personId) ? { personId: null } : {}) }));
  const phones = allChannels.filter((c) => c.kind === "phone");
  const emails = allChannels.filter((c) => c.kind === "email");
  const goodPhones = phones.filter((p) => !p.wrong);
  const goodEmails = emails.filter((e) => !e.wrong);
  /** Etapas que fazem sentido para este lead: sem e-mail válido some "E-mail"; sem telefone válido somem "WhatsApp" e "Ligação". */
  const visible = [0, ...(goodEmails.length ? [1] : []), ...(goodPhones.length ? [2, 3] : []), 4];
  /** Veio do Dial Burner: atende o lead pela ordem Ligação → E-mail → WhatsApp → Finalizar (a ligação já aconteceu). */
  const [burn, setBurn] = useState(false);
  const burnRef = useRef(false); burnRef.current = burn;
  const order = burn ? [3, 1, 2, 4].filter((i) => visible.includes(i)) : visible;
  const nextStep = (from: number) => { if (burn && order.includes(from)) return order[order.indexOf(from) + 1] ?? from; return visible.find((i) => i > from) ?? from; };
  const prevStep = (from: number) => { if (burn && order.includes(from)) return order[order.indexOf(from) - 1] ?? from; return [...visible].reverse().find((i) => i < from) ?? from; };
  /** Atendimento do Dial Burner terminado: volta para ele, que retoma de onde parou e sorteia o próximo. */
  const backToBurner = () => { const a = sales ? "vendas" : "sdr"; markBurnResume(a); router.replace(sales ? "/dial-burner-vendas" : "/dial-burner"); router.refresh(); };
  useEffect(() => { if (!visible.includes(step)) setStep(prevStep(step)); /* uma etapa pode sumir (ex.: último telefone marcado como errado) */ }, [visible.join(), step]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => Object.fromEntries(catalog.map((g) => [g.key, g])), [catalog]);

  const saving = useRef(false);
  /* batimento a cada 30 s: mantém o lead com você e mostra que está online */
  useEffect(() => {
    let last = Date.now(); // última vez que a pessoa mexeu na tela: só isso renova o prazo do lead
    const mark = () => { last = Date.now(); };
    const evs = ["pointerdown", "keydown", "input", "wheel", "touchstart"] as const;
    for (const e of evs) document.addEventListener(e, mark, { passive: true, capture: true });
    let gone = false;
    const beat = async () => {
      if (gone) return;
      const held = await heartbeatAction(lead.id, `Atendendo ${lead.company}`, Date.now() - last < 45_000).catch(() => true);
      if (held || gone || saving.current || leaving.current) return; // salvando, parando ou pulando: o lead sai de você de propósito, não é inatividade
      gone = true;
      toast("warn", "Este lead foi liberado por inatividade. Use o Shuffler para pegar outro.");
      router.replace(home); router.refresh();
    };
    void beat();
    const t = setInterval(() => void beat(), 30_000);
    const vis = () => { if (!document.hidden) void beat(); };
    document.addEventListener("visibilitychange", vis);
    return () => { gone = true; clearInterval(t); document.removeEventListener("visibilitychange", vis); for (const e of evs) document.removeEventListener(e, mark, { capture: true }); };
  }, [lead.id, lead.company]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>, okMsg?: string) =>
    start(async () => {
      const r = await fn();
      if (r && !r.ok) toast("bad", r.message ?? "Não foi possível concluir.");
      else if (r?.message || okMsg) toast("ok", (r?.message ?? okMsg)!);
    });

  const toggle = (set: Set<string>, key: string, setter: (s: Set<string>) => void) => {
    const n = new Set(set);
    n.has(key) ? n.delete(key) : n.add(key);
    setter(n);
  };
  /**
   * As tags de E-mail, WhatsApp e Ligação só ligam quando TODOS os contatos do canal foram feitos e qualificados
   * (cada resposta do painel de resultado conta um contato). Ligar/desligar a tag também traz as perguntas pendentes.
   */
  const [done, setDone] = useState<Record<string, Set<string>>>({ email: new Set(), whatsapp: new Set(), ligacao: new Set() });
  /** "Enviado" / "Ligação feita" por contato: fica guardado neste aparelho até o atendimento terminar. */
  const sentStore = `fey:sent:${sales ? "v" : "s"}${lead.id}`;
  const [sent, setSent] = useState<Set<string>>(new Set());
  useEffect(() => { try { const raw = localStorage.getItem(sentStore); if (raw) setSent(new Set(JSON.parse(raw) as string[])); } catch { /* sem armazenamento */ } }, [sentStore]);
  const markSent = (ch: "email" | "whatsapp" | "call", v: string) => setSent((cur) => { const n = new Set(cur).add(`${ch}:${ch === "email" ? v.trim().toLowerCase() : v.replace(/\D/g, "").slice(-8)}`); try { localStorage.setItem(sentStore, JSON.stringify([...n])); } catch { /* ok */ } return n; });
  const touchedBy = useMemo(() => new Map(touched.map((t) => [`${t.channel}:${t.channel === "email" ? t.target.trim().toLowerCase() : t.target.replace(/\D/g, "").slice(-8)}`, t.by])), [touched]);
  /** Quem fez o contato: você (agora, neste aparelho) ou a última pessoa dos últimos 30 dias. */
  const sentBy = (ch: "email" | "whatsapp" | "call", v: string): string | null => (sent.has(`${ch}:${ch === "email" ? v.trim().toLowerCase() : v.replace(/\D/g, "").slice(-8)}`) ? myName : touchedBy.get(`${ch}:${ch === "email" ? v.trim().toLowerCase() : v.replace(/\D/g, "").slice(-8)}`) ?? null);
  const acted = (ch: "email" | "whatsapp" | "call", v: string) => isSent(ch, v) || !!touchFor(lead.id, ch, v); // também quando o clique veio do atalho do telefone
  const isSent = (ch: "email" | "whatsapp" | "call", v: string) => sent.has(`${ch}:${ch === "email" ? v.trim().toLowerCase() : v.replace(/\D/g, "").slice(-8)}`);
  /** Resultado já registrado de cada contato ("canal:e-mail/número"): o botão Resultado mostra qual foi e para de pulsar. */
  const outStore = `fey:outc:${sales ? "v" : "s"}${lead.id}`;
  const [outcomes, setOutcomes] = useState<Record<string, string>>({});
  const [lastResult, setLastResult] = useState<{ id: string; channel: "call" | "whatsapp" | "email"; outcome: string; retried: boolean } | null>(null);
  useEffect(() => { try { const raw = localStorage.getItem(outStore); if (raw) setOutcomes(JSON.parse(raw) as Record<string, string>); } catch { /* sem armazenamento */ } }, [outStore]);
  const outKey = (ch: "email" | "whatsapp" | "call", v: string) => `${ch}:${ch === "email" ? v.trim().toLowerCase() : v.replace(/\D/g, "").slice(-8)}`;
  useTouchVersion(); // a sugestão do VocallPhone (atendeu / não atendeu) chega pela fila de contatos
  const touchHint = (ch: "email" | "whatsapp" | "call", v: string): string | null => { const h = touchFor(lead.id, ch, v)?.hint; return h ? (h.answered ? "atendeu" : ch === "call" ? "nao_atendeu" : null) : null; };
  /** Registra como foi o contato (reaproveita o contato aberto quando a ação já foi feita; senão cria na hora). */
  const pickResult = (ch: "email" | "whatsapp" | "call", value: string, personId: number | null, r: ResultPick) => run(async () => {
    const open = touchFor(lead.id, ch, value);
    let id = open?.id ?? null;
    if (id == null) { const t = await startTouchAction({ leadId: lead.id, channel: ch, target: value, personId }); if (!t.ok) return { ok: false, message: "Não consegui registrar." }; id = t.id; }
    const res = await resolveTouchAction({ id, outcome: r.outcome, personId: r.personId ?? personId, note: null, durationSec: open?.hint?.durationSec ?? null, retryDays: r.retryDays });
    if (res.ok) {
      markSent(ch, value);
      if (ch === "whatsapp" && r.outcome === "sem_whatsapp") setNoWpp((cur) => new Set(cur).add(value));
      announceDone({ id, leadId: lead.id, channel: ch, target: value, outcome: r.outcome }); settleTouch(id, false);
      setLastResult({ id: `${id}`, channel: ch, outcome: r.outcome, retried: !!r.retryDays });
      setOutcomes((cur) => { const n = { ...cur, [outKey(ch, value)]: r.outcome }; try { localStorage.setItem(outStore, JSON.stringify(n)); } catch { /* ok */ } return n; });
    }
    return res;
  }, r.outcome === "numero_errado" || r.outcome === "voltou" ? "Marcado como inválido." : "Resultado registrado.");
  const keyOf = (ch: string, v: string) => (ch === "email" ? v.trim().toLowerCase() : v.replace(/\D/g, "").slice(-8));
  const CH_OF: Record<string, "email" | "whatsapp" | "call"> = { email: "email", whatsapp: "whatsapp", ligacao: "call" };
  const targetsOf = (k: string): string[] => (k === "email" ? goodEmails.map((e) => e.value) : k === "whatsapp" ? (goodPhones.filter((p) => !p.noWhatsapp).filter((p) => p.value.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").length === 11).length ? goodPhones.filter((p) => p.value.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").length === 11) : goodPhones).map((p) => p.value) : goodPhones.map((p) => p.value));
  const missingOf = (k: string, d = done) => targetsOf(k).filter((v) => !d[k]?.has(keyOf(k, v)));
  /** Quantos contatos do lead já tiveram este meio (e-mail, WhatsApp, ligação) e quantos existem. */
  const countOf = (k: string) => { const ts = targetsOf(k); const ch = CH_OF[k]; return { n: ts.filter((v) => isSent(ch, v) || done[k]?.has(keyOf(k, v))).length, total: ts.length }; };
  // 1 contato já basta para o meio ficar marcado na etapa final
  useEffect(() => {
    const add = Object.keys(CH_OF).filter((k) => countOf(k).n > 0 && !used.has(k));
    if (add.length) setUsed((u) => { const n = new Set(u); add.forEach((k) => n.add(k)); return n; });
  }); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<TouchDone>).detail;
      if (d.leadId !== lead.id) return;
      const k = d.channel === "call" ? "ligacao" : d.channel;
      setDone((cur) => {
        const next = { ...cur, [k]: new Set(cur[k]).add(keyOf(k, d.target)) };
        if (missingOf(k, next).length === 0) setUsed((u) => new Set(u).add(k));
        return next;
      });
    };
    window.addEventListener("fey:touch-done", on);
    return () => window.removeEventListener("fey:touch-done", on);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleUsed = (key: string) => {
    // sem obrigação: qualquer meio de contato pode ser marcado ou desmarcado à vontade
    toggle(used, key, setUsed);
  };
  /** Canal que cada etapa do shuffler cuida (E-mail, WhatsApp, Ligação); a de Finalizar aceita os três (tags dos meios de contato). */
  useTouchScope(lead.id, step === 4 ? ["email", "whatsapp", "call"] : []); // as perguntas "como foi?" só aparecem na última etapa, depois de dar tempo ao retorno
  const goRef = useRef<(n: number) => void>(() => {});
  const go = (n: number) => {
    if (step === 0 && n > 0) void startedAction(lead.id);
    const to = Math.min(Math.max(n, 0), STEPS.length - 1);
    dir.current = to >= step ? "fwd" : "back";
    setStep(to);
  };
  goRef.current = go;

  /** Recarregou a página no meio do atendimento: guarda no navegador o que já foi preenchido e volta de onde parou. */
  const saveKey = `fey:attend:${sales ? "v" : "s"}${lead.id}`;
  const restored = useRef(false);
  useEffect(() => {
    try {
      const j = JSON.parse(localStorage.getItem(saveKey) ?? "null") as { at: number; step: number; used: string[]; temperature: string | null; qualification: "qualificado" | "desqualificado" | null; situations: string[]; note: string; visit: string; visitDate: string; visitLink: string; visitPublic: boolean; dest: "none" | "sellers" | "reps" | "visit" | "sdr"; sellerId: number | null; burn?: boolean } | null;
      if (j && Date.now() - j.at < 12 * 3_600_000) {
        setStep(Math.min(Math.max(Number(j.step) || 0, 0), STEPS.length - 1)); setUsed(new Set(j.used ?? [])); setTemperature(j.temperature ?? null); setQualification(j.qualification ?? null);
        setSituations(new Set(j.situations ?? [])); setNote(j.note ?? ""); setVisit(j.visit ?? ""); setVisitDate(j.visitDate ?? ""); setVisitLink(j.visitLink ?? ""); setVisitPublic(!!j.visitPublic); setDest(j.dest ?? "none"); setSellerId(j.sellerId ?? null);
        if (j.burn && hasBurnSession(sales ? "vendas" : "sdr")) setBurn(true);
      }
    } catch { /* sem armazenamento */ }
    // veio do Dial Burner ("Atendeu"): abre direto na etapa de Ligação, no número que atendeu (vale mais que o rascunho guardado)
    const burnIn = takeBurnStart(lead.id, sales ? "vendas" : "sdr");
    if (burnIn) {
      setBurn(true);
      const to = visible.includes(3) ? 3 : visible[visible.length - 1];
      setStep(to); if (to > 0) void startedAction(lead.id);
      const hit = goodPhones.find((p) => p.value.replace(/\D/g, "").slice(-8) === burnIn.phone.slice(-8));
      if (hit) setCallId(hit.id);
    }
    restored.current = true;
  }, [saveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!restored.current) return;
    try { localStorage.setItem(saveKey, JSON.stringify({ at: Date.now(), step, used: [...used], temperature, qualification, situations: [...situations], note, visit, visitDate, visitLink, visitPublic, dest, sellerId, burn: burnRef.current })); } catch { /* sem armazenamento */ }
  }, [saveKey, step, used, temperature, qualification, situations, note, visit, visitDate, visitLink, visitPublic, dest, sellerId, burn]);

  const tpl = templates.find((t) => t.id === tplId);
  /** Telefone em uso na ligação: se ele tem um contato indexado, o roteiro fala com essa pessoa. */
  const [callId, setCallId] = useState<number | null>(null);
  const callPhone = goodPhones.find((p) => p.id === callId) ?? null;
  const callPerson = (talkingId ? allPeople.find((x) => x.id === talkingId) : null) ?? (callPhone?.personId ? allPeople.find((x) => x.id === callPhone.personId) : null) ?? allPeople[0] ?? null;
  const talkingTo = (spoken ?? callPerson?.name ?? "").trim();
  const talkingKnownId = allPeople.find((x) => x.name.trim().toLowerCase() === talkingTo.toLowerCase())?.id ?? null;
  /** Corrige o nome de quem fala; se for contato guardado e a pessoa pediu, corrige lá também. */
  const renameSpeaker = (n: string, also: boolean) => {
    const id = talkingKnownId;
    setSpoken(n);
    if (also && id != null) void renamePersonAction(lead.id, id, n).then((r) => { if (r.ok) { setRenamed((m) => ({ ...m, [id]: n })); setSpoken(null); toast("ok", "Nome corrigido."); } else toast("bad", r.message ?? "Não foi possível corrigir."); }).catch(() => toast("bad", "Não foi possível corrigir."));
  };
  const facts = useLeadFacts({ leadId: lead.id, defs: knowledge.defs, initial: knowledge.facts, isTest: lead.isTest, personId: callPerson?.id ?? null });
  const vars = { meu_nome: myName.split(" ")[0], empresa: lead.tradeName ?? lead.company, cidade: lead.city, representante: lead.rep?.repName, contato: talkingTo.split(/\s+/)[0] || undefined };
  /** Guarda o andamento do roteiro no lead (em segundo plano, com pausa curta para não salvar a cada toque). */
  const runTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepRun = (r: ScriptRun) => {
    if (runTimer.current) clearTimeout(runTimer.current);
    runTimer.current = setTimeout(() => { void saveScriptRunAction(lead.id, { ...r, isTest: lead.isTest }, sales ? "vendas" : "sdr").catch(() => {}); }, r.finished ? 100 : 1200);
  };
  /** Respostas do roteiro que trazem anotação entram na observação, sem repetir. */
  /** Cada transferência traz uma pessoa nova: o campo esvazia para o nome dela e o de quem falou antes fica na observação. Voltar um passo devolve o nome. */
  const beforeTransfer = useRef<{ name: string; id: number | null }[]>([]);
  /** Resposta marcada no roteiro que diz como a ligação foi (caixa postal, número que não existe…): vale para o número em uso. */
  const scriptCalled = useRef(new Set<string>());
  useEffect(() => {
    const on = (e: Event) => {
      const label = String((e as CustomEvent<{ label: string }>).detail?.label ?? "");
      const r = /caixa\s*postal|correio de voz/i.test(label) ? "caixa_postal"
        : /n[úu]mero.*(n[ãa]o existe|inexistente|errado|inv[áa]lido|fora de servi)|n[ãa]o existe/i.test(label) ? "numero_errado"
        : /^(n[ãa]o atendeu|ningu[ée]m atendeu)/i.test(label) ? "nao_atendeu"
        : /ocupado|caiu/i.test(label) ? "ocupado" : null;
      if (!r || step !== 3) return;
      const ph = callPhone ?? (goodPhones.length === 1 ? goodPhones[0] : null);
      if (!ph) { toast("warn", "Escolha o número que está ligando para o roteiro marcar o resultado nele."); return; }
      const key = `${ph.id}:${r}`;
      if (scriptCalled.current.has(key)) return;
      scriptCalled.current.add(key);
      markSent("call", ph.value);
      void run(async () => { const t = await startTouchAction({ leadId: lead.id, channel: "call", target: ph.value, personId: ph.personId ?? null }); if (!t.ok) return { ok: false, message: "Não consegui registrar." }; return resolveTouchAction({ id: t.id, outcome: r }); }, r === "numero_errado" ? "Número marcado como inválido." : r === "caixa_postal" ? "Número marcado como caixa postal." : "Resultado registrado no número.");
    };
    window.addEventListener("fey:script-answer", on);
    return () => window.removeEventListener("fey:script-answer", on);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const onScriptStep = (nodeId: string, path: string[]) => {
    const n = path.filter((x) => x === "transferido").length; // quantas pessoas já foram passadas na linha
    const stack = beforeTransfer.current;
    if (nodeId === "transferido" && stack.length < n) {
      const prev = (spoken ?? callPerson?.name ?? "").trim();
      stack.push({ name: prev, id: talkingId });
      if (prev) addNote(`Falou antes com ${prev}`);
      setSpoken(""); setTalkingId(null);
    } else if (stack.length > n) {
      const b = stack[n]; stack.length = n;
      setSpoken(b.name || null); setTalkingId(b.id);
    }
  };
  const addNote = (t: string) => setNote((c) => (c.includes(t) ? c : `${c ? `${c.replace(/\s+$/, "")}\n` : ""}• ${t}`));
  /** Destinatários marcados (sem marcação, o primeiro e-mail válido). Vários vão no mesmo e-mail. */
  const emailTargets = (() => { const sel = emailSel.filter((v) => goodEmails.some((e) => e.value === v)); return sel.length ? sel : goodEmails[0] ? [goodEmails[0].value] : []; })();

  /** Copia o corpo formatado e abre o e-mail já com destinatário e assunto; só falta colar (Ctrl+V). */
  const copyAndOpen = async () => {
    await copyFormatted();
    for (const to of emailTargets) { markSent("email", to); void trackTouch({ leadId: lead.id, channel: "email", target: to, label: lead.tradeName ?? lead.company, defer: true }); }
    if (tpl && emailTargets.length) window.location.href = `mailto:${emailTargets.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(renderTemplate(tpl.subject, vars))}`;
  };

  /** Antes de salvar: encaminhar exige visita preenchida (o servidor confere de novo). */
  const linkOk = /^https:\/\/\S+$/i.test(visitLink.trim());
  const visitMissing = showVisit && !visitAlready && (!visit.trim() || !visitDate || !linkOk);
  const payload = () => ({ leadId: lead.id, channels: [...used], temperature, qualification, situations: [...situations], note, visitCode: showVisit && !visitAlready ? visit : null, visitAlready: showVisit && visitAlready, newAttendance, reviewDays: result === "salvo" ? reviewDays : null, visitDate: showVisit ? visitDate : null, visitLink: showVisit ? visitLink || null : null, visitPublic: showVisit ? visitPublic : false, handoff: { to: dest, sellerId: dest === "sellers" ? sellerId : null, note: null } });
  /** Salva e sorteia o próximo lead. */
  const askAlready = (go: () => void) => { ask({ title: "Visita já agendada?", body: "Você está encaminhando o lead SEM registrar código, data e link da visita. Confirme só se a visita realmente já foi marcada fora do sistema.", label: "Sim, já está agendada", tone: "warn", icon: CalendarCheck, onConfirm: go }); return true; };
  const blocked = () => {
    if (result === "qualificado" && dest === "none") { toast("warn", "Qualificado precisa de um destino: escolha para quem o lead vai."); return true; }
    if (!visitMissing) return false; toast("warn", "Para encaminhar o lead, preencha o código, a data e o link da visita no Salesforce (começando com https://)."); return true; };
  /** O objetivo é falar por telefone: só o resultado das LIGAÇÕES decide se houve contato. */
  const callReached = Object.entries(outcomes).some(([k, o]) => k.split(":")[0] === "call" && !!outcomeOf("call", o)?.reached);
  const callAttempt = Object.keys(outcomes).some((k) => k.split(":")[0] === "call") || used.has("ligacao");
  /** Nenhuma ligação foi atendida (ou não há contato válido): sugere "Sem contato" e nova tentativa, nunca descarte automático. A pessoa pode desmarcar. */
  const autoNoContact = !callReached && (callAttempt || (goodPhones.length === 0 && goodEmails.length === 0));
  const chooseResult = (v: FinalResult) => {
    setResult(v);
    if (v === "qualificado") { setDest((d) => (d === "none" ? (sales ? "visit" : "sellers") : d)); setQualification("qualificado"); }
    else { setDest("none"); if (qualification === "qualificado") setQualification(null); }
  };
  const noContactSet = useRef(false);
  useEffect(() => {
    if (step !== 4 || noContactSet.current || !groups.situacao?.tags.some((t) => t.key === "sem_contato")) return;
    noContactSet.current = true;
    if (autoNoContact && result !== "qualificado") setSituations((cur) => (cur.has("sem_contato") ? cur : new Set(cur).add("sem_contato")));
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => blocked() || (showVisit && visitAlready && askAlready(() => void doSave())) || doSave();
  const doSave = () => run(async () => {
    saving.current = true;
    const r = await saveThis(payload()).catch(() => ({ ok: false as const, message: "Não foi possível salvar." }));
    if (!r.ok) saving.current = false;
    if (r.ok) { if (burnRef.current) backToBurner(); else await nextLead(); }
    return r;
  });
  /** Salva, libera o lead e volta à tela do botão Shuffler (pausa: o lead não fica contando tempo). */
  const saveAndStop = () => blocked() || (showVisit && visitAlready && askAlready(() => void doStop())) || doStop();
  const doStop = () => run(async () => {
    saving.current = true;
    const r = await saveThis(payload()).catch(() => ({ ok: false as const, message: "Não foi possível salvar." }));
    if (!r.ok) saving.current = false;
    if (r.ok) { clearBurnSession(); router.replace(home); router.refresh(); }
    return r;
  });
  const copyFormatted = async () => {
    if (!tpl) return;
    const html = tpl.bodyHtml ? renderHtml(tpl.bodyHtml, vars) : null;
    try {
      if (html && typeof ClipboardItem !== "undefined") await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([htmlToText(html)], { type: "text/plain" }) })]);
      else await navigator.clipboard.writeText(html ? htmlToText(html) : renderTemplate(tpl.body, vars));
      for (const to of emailTargets) markSent("email", to);
      toast("ok", html ? "E-mail formatado copiado. Cole no corpo da mensagem (Ctrl+V)." : "Texto copiado.");
    } catch { toast("warn", "Não consegui copiar. Tente de novo."); }
  };
  const resetNow = () => run(async () => {
    const r = await resetLeadAction(lead.id);
    if (r.ok) { setUsed(new Set()); setTemperature(null); setQualification(null); setSituations(new Set()); setNote(""); setVisit(""); setVisitDate(""); setVisitLink(""); setVisitPublic(false); setDest("none"); setSellerId(null); setStep(0); router.refresh(); }
    return r;
  });
  const discardNow = () => run(() => leave(async () => { const r = await discardThis(); if (r.ok) { if (burnRef.current) backToBurner(); else await nextLead(); } return r; }));

  const resetDiscard = (
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
      <span className="mr-auto text-xs font-medium uppercase tracking-wide text-muted">Este lead não serve?</span>
      <button type="button" disabled={pending} className={btnGhost} onClick={() => ask({ title: "Resetar este lead?", body: "Apaga as tags, a observação e as interações deste atendimento. Os dados da empresa continuam.", label: "Sim, resetar", icon: RotateCcw, onConfirm: resetNow })}><RotateCcw size={16} aria-hidden /> Resetar lead</button>
      <button type="button" disabled={pending} className={`${btnGhost} text-danger`} onClick={() => ask({ title: "Descartar este lead?", body: "Ele sai do sorteio e você recebe o próximo.", label: "Sim, descartar", icon: X, onConfirm: discardNow })}><X size={16} aria-hidden /> Descartar lead</button>
    </div>
  );

  return (
    <div className="spawn-in space-y-5">
      {dayOpen && previous && (
        <Modal onClose={() => undefined} locked icon={History} title="Este lead já foi atendido hoje" size="sm"
          subtitle={<><b>{previous.by}</b> atendeu {lead.company} às {new Date(previous.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</>}>
          <div className="space-y-3 text-sm">
            <p className="text-muted">No mesmo dia, o atendimento vale como um só: salvar de novo atualiza o anterior e não conta outro na meta. O que {previous.by} registrou continua no perfil do lead.</p>
            <div className="grid gap-2">
              <button type="button" className={btnPrimary} onClick={() => setDayAck(lead.id)}>Continuar de onde parou</button>
              <button type="button" className={btnGhost} onClick={() => { clearSaved(); setStep(0); setUsed(new Set()); setNote(lead.notes ?? ""); setVisit(""); setVisitDate(""); setVisitLink(""); setVisitAlready(false); setDest("none"); setDayAck(lead.id); }}>Refazer o atendimento</button>
              <button type="button" className={btnGhost} onClick={() => { setNewAttendance(true); setDayAck(lead.id); }}>Novo atendimento (conta outro na meta)</button>
              <button type="button" className={btnGhost} disabled={pending} onClick={() => run(() => leave(releaseThis))}>Sair do atendimento</button>
            </div>
          </div>
        </Modal>
      )}
      <ConfirmDialog open={priorOpen} tone="warn" icon={History} busy={pending} title="Este lead já foi atendido" confirmLabel="Buscar outro lead" cancelLabel="Atender mesmo assim"
        onCancel={() => setPriorAck(lead.id)} onConfirm={seek}>
        {previous && (
          <div className="space-y-3">
            <p><b className="text-ink">{previous.by}</b> atendeu <b className="text-ink">{lead.company}</b> em <b className="text-ink">{fmtDateTime(previous.at)}</b>{previous.channels.length ? <> por <b className="text-ink">{previous.channels.map((k) => groups.meio?.tags.find((t) => t.key === k)?.label ?? k).join(", ")}</b></> : null}.</p>
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide">Resultado</p>
              {lead.tags.filter((t) => ["temperatura", "qualificacao", "situacao", "agenda"].includes(t.groupKey)).length
                ? <div className="flex flex-wrap gap-1.5">{lead.tags.filter((t) => ["temperatura", "qualificacao", "situacao", "agenda"].includes(t.groupKey)).map((t) => <TagChip key={t.id} label={t.label} color={t.color} />)}</div>
                : <p>Nenhuma tag de resultado foi marcada.</p>}
              {previous.note && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-sunk px-3 py-2 text-ink">{previous.note}</p>}
            </div>
            <p>Quer atender mesmo assim ou procurar um novo lead? Se buscar outro, este some só para você por 24 h e não conta na meta.</p>
          </div>
        )}
      </ConfirmDialog>
      <ConfirmDialog open={inactive} tone="warn" icon={TriangleAlert} busy={pending} title={`Situação cadastral: ${status}`} confirmLabel="Buscar outro lead" cancelLabel="Atender mesmo assim"
        onCancel={() => setStatusAck(lead.id)} onConfirm={seek}>
        <b className="text-ink">{lead.company}</b> não está com a situação ATIVA na Receita, então provavelmente não consegue negociar. Quer atender mesmo assim ou procurar um novo lead? Se buscar outro, este some só para você por 24 h e não conta na meta.
      </ConfirmDialog>
      {/* topo: empresa, metas do dia e passos */}
      <header className="fx-rise relative overflow-hidden rounded-3xl border-2 p-5 shadow-sm sm:p-6" style={{ background: stTint(STEP_HEX[step], 20, 4), borderColor: `color-mix(in srgb, ${STEP_HEX[step]} 45%, transparent)` }}>
        <Building2 aria-hidden size={170} strokeWidth={1.2} className="pointer-events-none absolute -bottom-8 -right-6 -rotate-12 opacity-[.08]" style={{ color: STEP_HEX[step] }} />
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full opacity-25 blur-3xl transition-colors duration-500" style={{ background: STEP_HEX[step] }} />
        {step !== 4 && <div className="relative flex flex-wrap items-start gap-x-8 gap-y-4">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent"><span className="inline-flex items-center gap-1.5"><Building2 size={14} aria-hidden /> Lead sorteado</span><span className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 normal-case tracking-normal" title="Tempo neste lead"><Timer size={12} aria-hidden /><Elapsed since={openedAt.current} /></span></p>
            <h1 className="display mt-1 text-2xl sm:text-3xl">{lead.tradeName ?? lead.company}</h1>
            <p className="mt-1 text-sm text-muted">{fmtCnpj(lead.cnpj)}{lead.city ? ` · ${lead.city}/${lead.uf}` : ""}{lead.isTest ? " · MODO TESTE" : ""}</p>
          </div>
          <div className="grid w-full max-w-sm gap-3 sm:w-72">
            {!sales && goals.attended.on && <GoalBar label="Atendidos hoje" value={doneToday} qty={goals.attended.qty} />}
            {!sales && goals.scheduled.on && <GoalBar label="Agendados hoje" value={scheduledToday} qty={goals.scheduled.qty} alt />}
          </div>
        </div>}
        <ol className={`relative flex items-center ${step !== 4 ? "mt-6" : ""}`} aria-label="Passos do atendimento">
          {order.map((i, pos) => { const st = STEPS[i]; const SI = STEP_ICON[i]; const cur = i === step; const done = burn && order.includes(step) ? pos < order.indexOf(step) : i < step; return (
            <li key={st} className={`flex items-center ${pos < order.length - 1 ? "flex-1" : ""}`}>
              <button type="button" onClick={() => go(i)} aria-current={cur ? "step" : undefined} className="group flex flex-col items-center gap-1.5">
                <span style={cur ? { background: stIcon(STEP_HEX[i]), boxShadow: `0 8px 20px -8px ${STEP_HEX[i]}` } : done ? { background: `color-mix(in srgb, ${STEP_HEX[i]} 22%, transparent)`, color: STEP_HEX[i] } : undefined} className={`relative grid size-11 place-items-center rounded-2xl text-sm font-bold transition-all duration-300 ${cur ? "-translate-y-0.5 scale-110 text-white" : done ? "" : "bg-sunk text-muted group-hover:-translate-y-0.5 group-hover:bg-line"}`}>
                  {cur && <span aria-hidden className="step-ping absolute inset-0 rounded-2xl" />}
                  {done ? <Check size={18} aria-hidden /> : <SI size={18} aria-hidden />}
                </span>
                <span className={`text-xs font-semibold transition-colors ${cur ? "text-ink" : "text-muted"}`}>{st}</span>
              </button>
              {pos < visible.length - 1 && <span aria-hidden className="relative mx-2 mb-5 h-1.5 flex-1 overflow-hidden rounded-full bg-line"><span className="absolute inset-y-0 left-0 rounded-full bg-grad transition-[width] duration-700 ease-out" style={{ width: i < step ? "100%" : "0%" }} /></span>}
            </li>
          ); })}
        </ol>
      </header>

      <div key={step} style={{ borderColor: `color-mix(in srgb, ${STEP_HEX[step]} 35%, var(--line))`, boxShadow: `inset 0 4px 0 ${STEP_HEX[step]}` }} className={`${panelCls} stagger p-5 sm:p-6 ${dir.current === "fwd" ? "step-fwd" : "step-back"}`}>
        {step === 0 && (
          <div className="space-y-6">
            <LeadInfoPanel lead={lead} wide showMap={showMap} autoSearch={!autoEnrichOn} />
            <ProductHints recos={recos} />
            <div className="grid gap-6 border-t border-line pt-5 lg:grid-cols-2">
            <section className="space-y-3">
              <h2 className="display flex items-center gap-2 text-xl"><Phone size={18} aria-hidden className="text-accent" /> Contatos <span className="figure rounded-full bg-sunk px-2 py-0.5 text-xs font-semibold text-muted">{phones.length + emails.length}</span></h2>
              <ul className="grid gap-2">
                {[...phones, ...emails].map((c) => {
                  const who = c.personId ? allPeople.find((x) => x.id === c.personId) : null;
                  return (
                    <li key={c.id} className={`lift flex items-center gap-3 rounded-2xl border border-line bg-sunk/50 px-3 py-2.5 ${c.wrong ? "opacity-60" : ""}`}>
                      <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-xl ${c.kind === "phone" ? "bg-accent/15 text-accent" : "bg-ok/15 text-ok"}`}>{c.kind === "phone" ? <Phone size={18} /> : <Mail size={18} />}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block break-all text-base font-semibold leading-tight ${c.wrong ? "line-through" : ""}`}>{c.kind === "phone" ? fmtPhone(c.value) : c.value}</span>
                        <span className="block text-xs text-muted">{c.wrong ? "Inválido · " : ""}{who ? who.name : c.origin === "import" ? "Cadastro" : c.origin}</span>
                      </span>
                      <button type="button" className={`${btnGhost} !px-2.5`} aria-label="Copiar" title="Copiar" onClick={() => copy(c.value, toast)}><Copy size={15} aria-hidden /></button>
                      <button type="button" className={`${btnGhost} !px-2.5`} aria-label={c.wrong ? "Desmarcar como inválido" : "Marcar como inválido"} title={c.wrong ? "Desmarcar como inválido" : "Marcar como inválido"} onClick={() => (c.wrong ? run(() => markWrongAction(lead.id, c.id, false)) : ask(invalidReq(c.kind === "phone" ? fmtPhone(c.value) : c.value, c.kind === "phone" ? "phone" : "email", () => run(() => markWrongAction(lead.id, c.id, true), "Marcado como inválido."))))}><Ban size={15} aria-hidden /></button>
                      <button type="button" className={`${btnGhost} !px-2.5 text-danger`} aria-label="Remover" title="Remover" onClick={() => ask({ title: "Remover este contato?", body: `${c.kind === "phone" ? fmtPhone(c.value) : c.value} será removido do cadastro do lead.`, label: "Sim, remover", icon: Trash2, onConfirm: () => run(() => removeChannelAction(lead.id, c.id), "Contato removido.") })}><Trash2 size={15} aria-hidden /></button>
                    </li>
                  );
                })}
                {phones.length + emails.length === 0 && <li className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">Nenhum contato ainda. Adicione abaixo ou use “Atualizar informações”.</li>}
              </ul>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = newValue.trim(); if (!v) return; run(() => addChannelAction(lead.id, v.includes("@") ? "email" : "phone", v)); setNewValue(""); }}>
                <input className={inputCls} placeholder="Novo telefone ou e-mail" value={newValue} onChange={(e) => setNewValue(e.target.value)} />
                <button type="submit" className={btnGhost} disabled={pending}><Plus size={15} aria-hidden /> Adicionar</button>
              </form>
            </section>
            <section className="space-y-2">
              <h2 className="display flex items-center gap-2 text-xl"><Tag size={18} aria-hidden className="text-accent" /> Tags do lead <span className="figure rounded-full bg-sunk px-2 py-0.5 text-xs font-semibold text-muted">{lead.tags.length}</span></h2>
              {lead.tags.length ? <div className="flex flex-wrap gap-1.5">{lead.tags.map((t) => <TagChip key={t.id} label={t.label} color={t.color} />)}</div> : <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">Nenhuma tag ainda.</p>}
            </section>
            </div>
            {resetDiscard}
          </div>
        )}

        {step > 0 && step !== 4 && step !== 3 && (
          <LeadGlance
            chips={[
              { k: "Empresa", v: <b>{lead.tradeName ?? lead.company}</b> },
              { k: "Situação", v: lead.registrationStatus ? <b className={lead.registrationStatus.toUpperCase() === "ATIVA" ? "text-ok" : "text-danger"}>{lead.registrationStatus.toUpperCase()}</b> : <span className="text-warn">Sem informação</span> },
              { k: "Cidade", v: lead.city ? `${lead.city}/${lead.uf}` : <span className="text-warn">Sem informação</span> },
              { k: "Contato", v: goodPhones[0] ? <CopyVal text={goodPhones[0].value}>{fmtPhone(goodPhones[0].value)}</CopyVal> : goodEmails[0] ? <CopyVal>{goodEmails[0].value}</CopyVal> : <span className="text-warn">Sem contato</span> },
            ]}>
<Info label="Empresa"><b>{lead.tradeName ?? lead.company}</b></Info>
            <Info label="CNPJ"><CopyVal text={lead.cnpj}>{fmtCnpj(lead.cnpj)}</CopyVal></Info>
            <Info label="Situação">{lead.registrationStatus ? <b className={lead.registrationStatus.toUpperCase() === "ATIVA" ? "text-ok" : "text-danger"}>{lead.registrationStatus.toUpperCase()}</b> : <span className="text-warn">Sem informação</span>}</Info>
            <Info label="Cidade">{lead.city ? (`${lead.city}/${lead.uf}`) : <span className="text-warn">Sem informação</span>}</Info>
            <Info label="Sócios" wide>{lead.info?.partners.length ? <ul className="space-y-0.5">{lead.info.partners.map((p, i) => <li key={i}><b>{p.name}</b>{cleanRole(p.role) ? <span className="text-muted"> · {cleanRole(p.role)}</span> : null}</li>)}</ul> : <span className="text-warn">Sem informação</span>}</Info>
            <Info label="Atividade" wide>{lead.info?.activity ? (`${lead.info.cnae ? `${lead.info.cnae} - ` : ""}${lead.info.activity}`) : <span className="text-warn">Sem informação</span>}</Info>
            <Info label="Representante">{lead.rep ? (`${lead.rep.repName ?? "—"} · ${lead.rep.km} km`) : <span className="text-warn">Sem informação</span>}</Info>
            <Info label="Contato principal">{goodPhones[0] ? <CopyVal text={goodPhones[0].value}>{fmtPhone(goodPhones[0].value)}</CopyVal> : goodEmails[0] ? <CopyVal>{goodEmails[0].value}</CopyVal> : <span className="text-warn">Sem contato</span>}</Info>
          </LeadGlance>
        )}

        {step === 1 && (
          <section className="space-y-4">
            <StepTitle i={1} />
            {goodEmails.length === 0 ? <p className="text-sm text-muted">Este lead não tem e-mail válido. Adicione em “Anotar contato” na etapa Ligação ou pule.</p> : (
              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
                <div className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">Para quem enviar <span className="font-normal normal-case tracking-normal">· marque um ou mais; vão no mesmo e-mail</span></p>
                  <ul className="grid gap-2" aria-label="Destinatários">
                    {goodEmails.map((e) => {
                      const on = emailTargets.includes(e.value);
                      return (
                        <li key={e.id} className={`lift relative rounded-2xl border-2 px-3 py-3 transition ${on ? "border-accent bg-accent/10" : "border-line bg-sunk/60"}`}>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-xl ${on ? "bg-accent text-on-accent" : "bg-accent/15 text-accent"}`}><Mail size={18} /></span>
                            <button type="button" role="checkbox" aria-checked={on} className="min-w-[10rem] flex-1 basis-0 text-left" onClick={() => setEmailSel(on ? emailTargets.filter((v) => v !== e.value) : [...emailTargets, e.value])}>
                              <span className="block break-all text-base font-semibold leading-tight">{e.value}</span>
                              <span className="block text-xs text-muted">{e.personId ? allPeople.find((x) => x.id === e.personId)?.name ?? "Contato" : e.origin === "import" ? "Cadastro" : e.origin}</span>
                            </button>
                            {(acted("email", e.value) || outcomes[outKey("email", e.value)]) && <ResultMenu channel="email" target={e.value} onInvalid={() => run(() => markWrongAction(lead.id, e.id, true), "E-mail marcado como inválido.")} people={allPeople.map((x) => ({ id: x.id, name: x.name, role: x.roleTitle }))} linkedId={e.personId ?? null} current={outcomes[outKey("email", e.value)]} pulse={acted("email", e.value) && !outcomes[outKey("email", e.value)]} onPick={(r) => pickResult("email", e.value, e.personId ?? null, r)} />}
                          </div>
                          {sentBy("email", e.value) && <SentTag>Enviado por {sentBy("email", e.value)}</SentTag>}
                        </li>
                      );
                    })}
                  </ul>
                  <label className="block text-sm font-medium">Modelo<Select className={inputCls} value={tplId} onChange={(e) => setTplId(Number(e.target.value))}>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btnPrimary} onClick={copyAndOpen}><Send size={16} aria-hidden /> Copiar e abrir e-mail</button>
                    <button type="button" className={btnGhost} onClick={copyFormatted}><Copy size={16} aria-hidden /> Só copiar</button>
                  </div>
                  <p className="text-xs text-muted">“Copiar e abrir e-mail” copia o corpo formatado (negrito, cores e imagens) e abre o e-mail com destinatário e assunto prontos: é só colar com Ctrl+V.</p>
                </div>
                {tpl && <EmailPreview subject={renderTemplate(tpl.subject, vars)} html={tpl.bodyHtml ? renderHtml(tpl.bodyHtml, vars) : null} text={renderTemplate(tpl.body, vars)} />}
              </div>
            )}
          </section>
        )}

        {step === 2 && (
          <section className="space-y-3">
            <StepTitle i={2} />
            <ul className="space-y-1.5">
              {goodPhones.filter((p) => p.noWhatsapp).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-2.5 opacity-70"><MessageCircle size={16} aria-hidden className="text-muted" /><span className="figure flex-1 line-through">{fmtPhone(p.value)}</span><span className="text-xs font-semibold text-muted">Sem WhatsApp (já registrado) · segue válido para ligar</span></li>
              ))}
              {goodPhones.filter((p) => !p.noWhatsapp).map((p) => (
                <li key={p.id} className="lift relative flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-sunk/60 px-4 py-3"><span aria-hidden className="grid size-10 place-items-center rounded-xl bg-ok/15 text-ok"><MessageCircle size={18} /></span>
                  <span className="flex-1"><CopyVal text={p.value}><span className="figure text-lg">{fmtPhone(p.value)}</span></CopyVal>{done.whatsapp?.has(keyOf("whatsapp", p.value)) && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 text-xs font-bold text-ok"><Check size={12} aria-hidden /> registrado</span>}</span>
                  {(acted("whatsapp", p.value) || outcomes[outKey("whatsapp", p.value)]) && <ResultMenu channel="whatsapp" target={fmtPhone(p.value)} onInvalid={() => run(() => markWrongAction(lead.id, p.id, true), "Número marcado como inválido.")} people={allPeople.map((x) => ({ id: x.id, name: x.name, role: x.roleTitle }))} linkedId={p.personId ?? null} current={outcomes[outKey("whatsapp", p.value)]} pulse={acted("whatsapp", p.value) && !outcomes[outKey("whatsapp", p.value)]} onPick={(r) => pickResult("whatsapp", p.value, p.personId ?? null, r)} />}
                  <a href={p.chatLink || chatproUrl(p.value)} target="_blank" rel="noreferrer" onClick={() => { markSent("whatsapp", p.value); void trackTouch({ leadId: lead.id, channel: "whatsapp", target: p.value, label: lead.tradeName ?? lead.company, personId: p.personId ?? null, defer: true }); }} className={btnPrimary}><MessageCircle size={16} aria-hidden /> Abrir no ChatPro</a>
                  {sentBy("whatsapp", p.value) && <SentTag>Enviado por {sentBy("whatsapp", p.value)}</SentTag>}
                  {(acted("whatsapp", p.value) || outcomes[outKey("whatsapp", p.value)]) && outcomes[outKey("whatsapp", p.value)] !== "sem_whatsapp" && <ChatLinkInput key={`${p.id}:${p.chatLink ?? ""}`} initial={p.chatLink ?? ""} onSave={(v) => run(() => setChatLinkAction(lead.id, p.id, v), v ? "Link do ChatPro salvo." : "Link apagado.")} />}
                </li>
              ))}
              {goodPhones.length === 0 && <li className="text-sm text-muted">Sem telefone válido.</li>}
            </ul>
          </section>
        )}

        {step === 3 && (
          <section className="space-y-4">
            <StepTitle i={3} />
            {/* Espaço de trabalho: tudo da ligação cabe numa tela, sem subir nem descer. À esquerda a ficha e os contatos; à direita o roteiro. */}
            <div className="grid gap-4 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:items-start">
              <div className="order-2 space-y-3 lg:order-1">
                <div className="mb-3"><LeadLinks lead={lead} /></div>
            <ul className="grid gap-2">
              {goodPhones.map((p) => {
                const who = p.personId ? allPeople.find((x) => x.id === p.personId) : null;
                const on = callPhone?.id === p.id;
                return (
                  <li key={p.id} className={`lift relative space-y-2.5 rounded-2xl border-2 px-3 py-3 transition ${on ? "border-accent bg-accent/10" : "border-line bg-sunk/60"}`}>
                    <div className="flex items-center gap-3">
                      <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-xl ${on ? "bg-accent text-on-accent" : "bg-accent/15 text-accent"}`}><Phone size={18} /></span>
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { setCallId(on ? null : p.id); setSpoken(null); if (!on && p.personId) setTalkingId(p.personId); }} title="Usar este número no roteiro" aria-pressed={on}>
                        <span className="figure block text-lg leading-tight">{fmtPhone(p.value)}</span>
                        <span className="block break-words text-xs text-muted">{who ? <><UserRound size={11} aria-hidden className="mr-0.5 inline" />{who.name}{who.roleTitle ? ` · ${who.roleTitle}` : ""}</> : "Sem contato indexado"}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(acted("call", p.value) || outcomes[outKey("call", p.value)]) && <ResultMenu channel="call" target={fmtPhone(p.value)} onCheck={() => run(() => markCheckAction(lead.id, p.id, !p.check), p.check ? "Marca de conferir removida." : "Número marcado para conferir.")} checked={!!p.check} people={allPeople.map((x) => ({ id: x.id, name: x.name, role: x.roleTitle }))} linkedId={p.personId ?? null} current={outcomes[outKey("call", p.value)]} pulse={acted("call", p.value) && !outcomes[outKey("call", p.value)]} suggest={touchHint("call", p.value)} onPick={(r) => pickResult("call", p.value, p.personId ?? null, r)} />}
                      <button type="button" disabled={vocall.configured && vocall.ready === false} className={`${btnPrimary} min-w-0 flex-1 !min-h-9 !gap-1 !px-2 !py-1 !text-xs disabled:opacity-50`} onClick={() => { setCallId(p.id); markSent("call", p.value); void callNumber(p.value, lead.tradeName ?? lead.company, toast, vocall, lead, p.personId ?? null); if (scripts.length) setTimeout(() => vocall.setPanel(false), 700); }}><Phone size={14} aria-hidden /> Ligar</button>
                      <button type="button" className={`${btnGhost} !min-h-9 shrink-0 !px-2`} aria-label="Copiar número" title="Copiar número" onClick={() => { void copy(p.value, toast); markSent("call", p.value); void trackTouch({ leadId: lead.id, channel: "call", target: p.value, label: lead.tradeName ?? lead.company, personId: p.personId ?? null, defer: true }); }}><Copy size={16} aria-hidden /></button>
                      <button type="button" className={`${btnGhost} !min-h-9 shrink-0 !px-2`} aria-label="Editar número" title="Editar" onClick={() => setEditPhone({ id: p.id, v: fmtPhone(p.value) })}><Pencil size={16} aria-hidden /></button>
                      <button type="button" className={`${btnGhost} !min-h-9 shrink-0 !px-2 text-danger`} aria-label="Apagar número" title="Apagar" onClick={() => ask({ title: "Remover este contato?", body: `${fmtPhone(p.value)} será removido do cadastro do lead.`, label: "Sim, remover", icon: Trash2, onConfirm: () => run(() => removeChannelAction(lead.id, p.id), "Contato removido.") })}><Trash2 size={16} aria-hidden /></button>
                    </div>
                    {editPhone?.id === p.id && (
                      <form className="flex gap-1.5 text-xs" onSubmit={(e) => { e.preventDefault(); const v = editPhone.v; setEditPhone(null); run(() => editChannelAction(lead.id, p.id, v), "Número corrigido."); }}>
                        <input className={`${inputCls} !py-1`} value={editPhone.v} autoFocus onChange={(e) => setEditPhone({ id: p.id, v: e.target.value })} aria-label="Corrigir número" />
                        <button type="submit" className={`${btnPrimary} !px-3 !py-1`}>Salvar</button>
                        <button type="button" className={`${btnGhost} !px-3 !py-1`} onClick={() => setEditPhone(null)}>Cancelar</button>
                      </form>
                    )}
                    {p.check && <SentTag><SearchCheck size={12} aria-hidden className="mr-1 inline text-warn" />Conferir número: pode haver algo errado com ele</SentTag>}
                    {sentBy("call", p.value) && <SentTag>Ligação feita por {sentBy("call", p.value)}</SentTag>}
                  </li>
                );
              })}
              {goodPhones.length === 0 && <li className="text-sm text-muted">Sem telefone válido.</li>}
            </ul>
                <div className="grid gap-x-5 gap-y-2 rounded-2xl bg-sunk p-3 text-sm sm:grid-cols-2 lg:grid-cols-1">
                  <Info label="Empresa"><b>{lead.tradeName ?? lead.company}</b>{lead.tradeName && lead.company !== lead.tradeName && <span className="block truncate text-[11px] text-muted">{lead.company}</span>}</Info>
                  <Info label="CNPJ"><CopyVal text={lead.cnpj}>{fmtCnpj(lead.cnpj)}</CopyVal></Info>
                  <Info label="Cidade">{lead.city ? `${lead.city}/${lead.uf}` : <span className="text-warn">Sem informação</span>}</Info>
                  <Info label="Situação">{lead.registrationStatus ? <b className={lead.registrationStatus.toUpperCase() === "ATIVA" ? "text-ok" : "text-danger"}>{lead.registrationStatus.toUpperCase()}</b> : <span className="text-warn">Sem informação</span>}</Info>
                  <Info label="Sócios" wide>{lead.info?.partners.length ? <ul className="flex flex-wrap gap-x-3 gap-y-0.5">{lead.info.partners.map((q, i) => <li key={i}><b>{q.name}</b>{cleanRole(q.role) ? <span className="text-muted"> · {cleanRole(q.role)}</span> : null}</li>)}</ul> : <span className="text-warn">Sem informação</span>}</Info>
                  <Info label="Atividade" wide>{lead.info?.activity ? `${lead.info.cnae ? `${lead.info.cnae} - ` : ""}${lead.info.activity}` : <span className="text-warn">Sem informação</span>}</Info>
                </div>
                <LiveContacts onNote={addNote} openSignal={contactSignal} leadId={lead.id} people={allPeople} channels={allChannels} talkingId={callPerson?.id ?? null} onTalking={(id) => { setTalkingId(id); setSpoken(null); }} onSaved={(p, ch) => { setExtraPeople((l) => [...l.filter((x) => x.id !== p.id), p]); setExtraChannels((l) => [...l, ...ch]); }} onEdited={(p) => { setRenamed((m) => ({ ...m, [p.id]: p.name })); setRoleOf((m) => ({ ...m, [p.id]: p.roleTitle })); setSpoken(null); }} onRemoved={(id) => { setGonePeople((g) => new Set(g).add(id)); if (talkingId === id) setTalkingId(null); }} onChannelRemoved={(id) => setGoneChannels((g) => new Set(g).add(id))} />
                <ProductHints recos={recos} />
              </div>
              <div className="order-1 space-y-3 lg:order-2">
                <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="O que mostrar na ligação">
                  <button type="button" role="tab" aria-selected={rightMode === "info"} onClick={() => setRightMode("info")} className={`${rightMode === "info" ? btnPrimary : btnGhost} !px-4`}><ClipboardList size={15} aria-hidden /> Informações</button>
                  {scripts.length > 0 && <button type="button" role="tab" aria-selected={rightMode === "script"} onClick={() => setRightMode("script")} className={`${rightMode === "script" ? btnPrimary : btnGhost} !px-4`}><ScrollText size={15} aria-hidden /> Roteiro</button>}
                  <span className="text-xs text-muted">{rightMode === "info" ? "Abra o bloco da informação que você tem e anote." : "Leia a fala, escute e toque no que o lead respondeu."}</span>
                </div>
                {rightMode === "info" && (
                  <div className="space-y-3">
                    <PostCallHint lead={{ id: lead.id, name: lead.tradeName ?? lead.company }} sales={!!sales} last={lastResult} onFacts={() => document.getElementById("lead-facts-blocks")?.scrollIntoView({ behavior: "smooth", block: "center" })} />
                    <div id="lead-facts-blocks"><EnrichBlocks facts={facts} goalIsSales={!!sales} /></div>
                    <QuickTasks lead={lead} sales={!!sales} personId={callPerson?.id ?? null} />
                    <div className="flex flex-wrap items-center gap-2"><ReviewToggle facts={facts} /></div>
                  </div>
                )}
                <div className={rightMode === "script" ? "space-y-3" : "hidden"}>
                {scripts.length > 0
                  ? <ScriptPicker persistKey={`${sales ? "v" : "s"}${lead.id}`} hideNoteBox key={lead.id} area={sales ? "vendas" : "sdr"} onRename={renameSpeaker} savedPerson={talkingKnownId != null} facts={facts} scripts={scripts} goal={scriptGoal ?? (sales ? "vendas" : "sdr")} segmentHint={guessSegment(lead.tradeName, lead.company, lead.info?.activity)} extra={(nid, pick) => (nid === "abertura" || nid === "nome" || nid === "transferido") ? (
                  <TalkingTo value={spoken ?? callPerson?.name ?? ""} people={allPeople} knownId={allPeople.find((x) => x.name.trim().toLowerCase() === talkingTo.toLowerCase())?.id ?? null} leadId={lead.id}
                  onChange={(v) => { setSpoken(v); const m = allPeople.find((x) => x.name.trim().toLowerCase() === v.trim().toLowerCase()); if (m) setTalkingId(m.id); }}
                  onEnter={() => pick(0)} onSaved={(p) => { setExtraPeople((l) => [...l.filter((x) => x.id !== p.id), p]); setTalkingId(p.id); setSpoken(null); }} />
                ) : null} vars={{ empresa: vars.empresa, contato: vars.contato, contatoCompleto: talkingTo || null, cidade: vars.cidade, meunome: vars.meu_nome }} onNote={addNote} onRun={keepRun} onStep={onScriptStep} endExtra={lead.isTest ? undefined : ({ runId }) => <RunTasks runId={runId} area={sales ? "vendas" : "sdr"} />} />
                  : <p className="text-sm text-muted">{roteiroOff ? "O roteiro está desligado para você (o Adm pode ligar em Ligações ou Permissões)." : "Ainda não há roteiros. O Adm pode criar em Scripts."}</p>}
                <LeadKnowledge facts={facts} units={knowledge.units} goalIsSales={!!sales} />
                </div>
              </div>
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="space-y-6">
            <StepTitle i={4} />
            {(() => {
              const decks = (
            [
              ["meio", "Meios de contato usados", "marque todos que usou", used.size, Phone, (g: TagCatalog[number]) => g.tags.filter((t) => !t.autoOnly).map((t) => { const c = t.key in CH_OF ? countOf(t.key) : null; return <FlashTag key={t.key} label={t.label} color={t.color} on={used.has(t.key) || (c?.n ?? 0) > 0} progress={c ?? undefined} onClick={() => { if ((c?.n ?? 0) > 0) return; toggleUsed(t.key); }} />; })],
              ["temperatura", "Temperatura do lead", "escolha 1", temperature ? 1 : 0, Flag, (g: TagCatalog[number]) => g.tags.map((t) => <FlashTag key={t.key} label={t.label} color={t.color} on={temperature === t.key} onClick={() => setTemperature(temperature === t.key ? null : t.key)} />)],
              ["qualificacao", "Qualificação", "escolha 1", qualification ? 1 : 0, Check, (g: TagCatalog[number]) => g.tags.map((t) => <FlashTag key={t.key} label={t.label} color={t.color} on={qualification === t.key} onClick={() => setQualification(qualification === t.key ? null : (t.key as "qualificado"))} />)],
              ["situacao", "Situação", "marque o que se aplica", situations.size, TriangleAlert, (g: TagCatalog[number]) => g.tags.filter((t) => !t.autoOnly && !HIDDEN_SITUATIONS.has(t.key)).map((t) => { const inv = t.key === "telefone_errado" ? { n: phones.filter((c) => c.wrong).length, total: phones.length } : t.key === "email_errado" ? { n: emails.filter((c) => c.wrong).length, total: emails.length } : null; return <FlashTag key={t.key} label={t.label} color={t.color} on={situations.has(t.key) || (inv?.n ?? 0) > 0} progress={inv && inv.total > 0 ? inv : undefined} onClick={() => { if ((inv?.n ?? 0) > 0) return; toggle(situations, t.key, setSituations); }} />; })],
              ] as const).filter(([k]) => groups[k]);
              const TAGS_OF = decks.length;
              const tagsDone = tagStep >= TAGS_OF;
              const cur = decks[Math.min(tagStep, TAGS_OF - 1)];
              return (<>
                {!tagsDone && cur && (() => {
                  const [k, title, hint, n, GI, render] = cur;
                  const g = groups[k]!;
                  const cards = render(g);
                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2" aria-label="Etapas das tags">
                        {decks.map(([dk, dt, , dn], di) => <button key={dk} type="button" onClick={() => setTagStep(di)} aria-current={di === tagStep ? "step" : undefined} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${di === tagStep ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:border-accent/50"}`}><span className="figure">{di + 1}</span> {groups[dk]?.name ?? dt}{dn > 0 && <Check size={12} aria-hidden className="text-ok" />}</button>)}
                      </div>
                      <TagDeck key={k} title={g.name ?? title} hint={hint} icon={GI} count={n} total={cards.length}>{cards}</TagDeck>
                      <div className="flex flex-wrap items-center gap-2">
                        {tagStep > 0 && <button type="button" className={btnGhost} onClick={() => setTagStep(tagStep - 1)}><ChevronLeft size={16} aria-hidden /> Voltar</button>}
                        <span className="flex-1 text-xs text-muted">Tags são opcionais: avance quando quiser.</span>
                        <button type="button" className={btnPrimary} onClick={() => setTagStep(tagStep + 1)}>{tagStep + 1 < TAGS_OF ? "Próximo" : "Concluir tags"} <ChevronRight size={16} aria-hidden /></button>
                      </div>
                    </div>
                  );
                })()}
                {tagsDone && (
                  <>
                    {TAGS_OF > 0 && <button type="button" className="text-xs font-semibold text-accent hover:underline" onClick={() => setTagStep(0)}>Rever as tags</button>}
            <div className="space-y-3">
                  <p className="text-sm font-semibold">Como termina este atendimento?</p>
                  <ResultPicker sales={!!sales} value={result} onChange={chooseResult} />
                  {autoNoContact && result !== "qualificado" && <p className="rounded-xl bg-sunk px-3 py-2 text-sm text-muted">Ninguém foi alcançado nos contatos: o lead fica como <b className="text-ink">Sem contato</b> e volta ao sorteio para uma nova tentativa em outro dia. Descartar só vale quando há motivo.{lead.timesWorked >= 3 && result !== "descartado" ? <> Já foram <b className="text-ink">{lead.timesWorked}</b> passagens por ele; se nunca respondeu, “Descartado → nunca respondeu” é o caminho.</> : null}</p>}
                </div>
                {result === "qualificado" && (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-sm font-semibold"><Send size={16} aria-hidden className="text-accent" /> {sales ? "O que fazer com este lead?" : "Encaminhar este lead"}</p>
                  <DestPicker value={dest} onChange={setDest} options={sales
                    ? ([["visit", "Agendar visita e levar ao meu painel", "A negociação abre no seu painel Novo; exige visita marcada"], ["sdr", "Devolver à fila dos SDR", "Volta a ser prospecção e entra no Shuffler dos SDR"]] as const)
                    : ([["sellers", "Vendedores SDR", "Negociação imediata; o vendedor entra na visita pelo Salesforce e confirma"], ["reps", "Representante", "Agenda uma visita (leva dias para confirmar)"]] as const)} />
                  {!sales && dest === "sellers" && <SellerQueue sellers={sellers} nextId={queue?.nextId ?? null} queueOn={!!queue?.on} value={sellerId} onChange={setSellerId} />}
                  {showVisit && <VisitFields code={visit} setCode={setVisit} date={visitDate} dateInput={<DateInput label="Data da visita" value={visitDate} onChange={setVisitDate} />} link={visitLink} setLink={setVisitLink} isPublic={visitPublic} setPublic={setVisitPublic} already={visitAlready} setAlready={setVisitAlready} />}
                  {showVisit && !sales && <p className="text-xs text-muted">{dest === "sellers" ? "Obrigatório: o lead só vai para os vendedores com a visita registrada (código, data e link do Salesforce)." : "Obrigatório: o lead só vai para o representante com a visita registrada (código, data e link). Agendar qualifica o lead e guarda o representante mais próximo e a distância."}</p>}
                </div>
                )}
                {result === "descartado" && <DiscardReasons value={discardWhy} onChange={setDiscardWhy} />}
                {result === "salvo" && <ReviewPicker value={reviewDays} onChange={setReviewDays} />}
                <label className="block text-sm font-medium">Observação<textarea className={`${inputCls} mt-1 min-h-24 font-normal`} value={note} onChange={(e) => setNote(e.target.value)} /></label>
                {result === "descartado"
                  ? <button type="button" disabled={pending || !discardWhy} onClick={() => ask({ title: "Descartar este lead?", body: `${discardLabel()}. Ele sai do sorteio e você recebe o próximo.`, label: "Sim, descartar", icon: X, onConfirm: discardNow })} className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl border-2 border-danger bg-danger/10 px-5 py-3.5 text-base font-extrabold uppercase tracking-wide text-danger transition hover:bg-danger/15 disabled:opacity-50"><Trash2 size={22} aria-hidden /> {discardWhy ? "Descartar lead" : "Escolha o motivo para descartar"}</button>
                  : <FinalActions pending={pending} onSave={save} onStop={saveAndStop} />}
                      </>
                )}
              </>);
            })()}
          </section>
        )}
      </div>

      <div className="sticky bottom-3 z-40 flex flex-wrap items-center gap-2 rounded-2xl card-edge card-surface/90 p-3 shadow-lg backdrop-blur lg:mx-[4.75rem]">
        {step < STEPS.length - 1 && <button type="button" className={`${btnPrimary} !bg-grad-danger !text-white`} disabled={pending} onClick={() => ask({ title: "Parar o atendimento?", body: "O lead volta para a fila e você sai desta tela.", label: "Sim, parar", tone: "warn", icon: Square, onConfirm: () => run(() => leave(async () => { clearBurnSession(); return releaseThis(); })) })}><Square size={15} aria-hidden /> Parar</button>}
        {step < STEPS.length - 1 && <button type="button" className={btnGhost} disabled={pending} title="Esconde este lead só de você por 24 h e não conta na meta" onClick={() => ask({ title: "Pular este lead?", body: "Ele fica escondido só de você por 24 h e não conta na meta. Você recebe o próximo.", label: "Sim, pular", tone: "warn", icon: SkipForward, onConfirm: seek })}><SkipForward size={16} aria-hidden /> Pular lead</button>}
        <span className="flex-1" />
        {prevStep(step) !== step && <button type="button" className={btnGhost} onClick={() => go(prevStep(step))}><ChevronLeft size={16} aria-hidden /> Voltar</button>}
        {nextStep(step) !== step && <button type="button" className={btnPrimary} onClick={() => go(nextStep(step))}>Avançar <ChevronRight size={16} aria-hidden /></button>}
      </div>
      {dialog}
    </div>
  );
}

/** Etiqueta na borda superior do bloco de um contato depois da ação (Enviado / Ligação feita). */
function SentTag({ children }: { children: React.ReactNode }) {
  return <span className="pointer-events-none absolute -top-2.5 left-4 z-10 inline-flex items-center gap-1 rounded-full bg-ok px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md ring-2 ring-panel"><Check size={11} aria-hidden /> {children}</span>;
}

function Info({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={wide ? "sm:col-span-2" : ""}><p className="text-xs text-muted">{label}</p><div className="mt-0.5">{children}</div></div>;
}


/** Prévia do e-mail: mostra só um pedaço e deixa expandir/minimizar com animação. */
const MAIL_COLLAPSED = 200;
function EmailPreview({ subject, html, text }: { subject: string; html: string | null; text: string }) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(0);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = inner.current; if (!el) return;
    const m = () => setFull(el.scrollHeight);
    m();
    const ro = new ResizeObserver(m); ro.observe(el);
    return () => ro.disconnect();
  }, [html, text]);
  useEffect(() => setOpen(false), [subject]);
  const big = full > MAIL_COLLAPSED + 40;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white text-sm text-neutral-900 shadow-sm dark:bg-neutral-900 dark:text-neutral-100">
      <p className="flex items-center gap-1.5 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 font-semibold dark:border-white/10 dark:bg-white/5"><FileText size={14} aria-hidden /> <span className="min-w-0 truncate">{subject}</span></p>
      <div className="relative">
        <div className="overflow-hidden transition-[max-height] duration-500 ease-out" style={{ maxHeight: big ? (open ? full : MAIL_COLLAPSED) : undefined }}>
          <div ref={inner} className="bg-white p-4 text-neutral-900 dark:[filter:invert(.92)_hue-rotate(180deg)] dark:[&_img]:[filter:invert(1)_hue-rotate(180deg)]">
            {html
              ? <div className="leading-relaxed [&_a]:text-blue-700 [&_a]:underline [&_img]:max-w-full" dangerouslySetInnerHTML={{ __html: html }} />
              : <p className="whitespace-pre-wrap leading-relaxed">{text}</p>}
          </div>
        </div>
        {big && <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent dark:from-neutral-900 transition-opacity duration-300 ${open ? "opacity-0" : "opacity-100"}`} />}
      </div>
      {big && (
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-center gap-1.5 border-t border-neutral-200 bg-neutral-50 py-2 text-xs font-bold text-neutral-700 transition hover:bg-neutral-100 dark:border-white/10 dark:bg-white/5 dark:text-neutral-200 dark:hover:bg-white/10">
          <ChevronDown size={14} className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} aria-hidden /> {open ? "Minimizar e-mail" : "Expandir e-mail completo"}
        </button>
      )}
    </div>
  );
}

/** Resumo do lead nas etapas: o essencial em bolhas e, se quiser, o cadastro completo (abre e fecha com animação). */
function LeadGlance({ chips, children }: { chips: { k: string; v: React.ReactNode }[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-5 overflow-hidden rounded-2xl border border-line bg-sunk/60">
      <div className="flex flex-wrap items-center gap-2 p-3">
        {chips.map((c) => <span key={c.k} className="inline-flex items-center gap-1.5 rounded-full bg-panel px-3 py-1 text-sm shadow-sm ring-1 ring-line"><span className="text-xs text-muted">{c.k}</span>{c.v}</span>)}
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold text-accent hover:bg-accent/10">
          {open ? "Ver menos" : "Ver tudo"} <ChevronDown size={13} className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </div>
      <div className={`grid transition-[grid-template-rows] duration-500 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="min-h-0 overflow-hidden"><div className="grid gap-x-6 gap-y-3 border-t border-line p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">{children}</div></div>
      </div>
    </div>
  );
}
