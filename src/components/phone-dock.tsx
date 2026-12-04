"use client";

import { WhatsAppIcon } from "@/components/brand-icons";
import { causeLabel } from "@/modules/vocall/call-info";
import { ChevronDown, Flame, Ban, TriangleAlert, ArrowLeft, Building2, CalendarClock, Clock, Delete, Eraser, History, Loader2, Mail, MapPin, Phone, PhoneCall, PhoneOff, PlugZap, ScrollText, UserRound, Voicemail, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FeyMark } from "@/components/logo";
import { MorphMark } from "@/components/logo-morph";
import { useCallback, useEffect, useRef, useState } from "react";
import { useBurner } from "@/lib/burner-store";
import { callNumber } from "@/components/call-number";
import { estadoLabel, Timer } from "@/components/call-ui";
import { LeadLinks } from "@/components/lead-links";
import { EoxInfoCard } from "@/components/eox-info";
import { useToast } from "@/components/toast";
import { OutcomeChip } from "@/components/touch-timeline";
import { useVocall } from "@/components/vocall-provider";
import { dueFromDays, toLocalInput } from "@/config/tasks";
import { CHANNELS, outcomeLabel } from "@/config/touches";
import { resolveTouchAction, startTouchAction } from "@/modules/touches/actions";
import { chatproUrl, fmtPhone } from "@/lib/format";
import { CallStage, initialsOf } from "@/components/call-stage";
import { logClaimAction } from "@/modules/vocall/actions";
import { touchOutcomeFor } from "@/config/eox-atendimento";
import { myAtendimentoOptionsAction, type AtendimentoOptions } from "@/modules/eox/user-actions";
import { qtrace } from "@/lib/qual-trace";
import { canQualifyHere, QuickQualifyForm, saveNoAnswer, settleBeforeSend, useAtendimentoOptions } from "@/components/quick-qualify";
import { Floating } from "@/components/floating";
import { AppCallFace, useAppCall } from "@/components/app-call-face";
import { menuItemCls, menuPanelCls } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { announceDone, lastCallTouch, settleTouch, touchFor, trackTouch } from "@/lib/touch-bus";
import { createTaskAction } from "@/modules/tasks/actions";
import { lookupPhoneAction, type PhoneLead } from "@/modules/vocall/lookup";

const KEYS: [string, string][] = [["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"], ["*", ""], ["0", "+"], ["#", ""]];
const STAGE: Record<string, string> = { novo: "Negociação nova", contato: "Em contato", cotacao: "Cotação enviada" };
const RECENT_KEY = "fey:phone-recent";
/** Máscara enquanto digita: (00) 0000-0000 ou (00) 00000-0000 (celular). Passou de 11 dígitos (com 55), mostra como veio. */
function maskDial(d: string): string {
  if (!d || d.length > 11) return d;
  const dd = d.slice(0, 2), rest = d.slice(2);
  if (d.length <= 2) return `(${dd}`;
  const cut = d.length === 11 ? 5 : 4;
  return `(${dd}) ${rest.slice(0, cut)}${rest.length > cut ? `-${rest.slice(cut)}` : ""}`;
}
type Recent = { digits: string; label: string; at?: string; dur?: number; leadId?: number; ficha?: string; outcome?: string };
const RESULT_OPTS = CHANNELS.call.outcomes;
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;
const agoShort = (iso: string) => { const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000); return m < 1 ? "agora" : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : ago(iso); };
type Tab = "dial" | "lead" | "recent";

const asEmbed = (u: string) => u + (u.includes("?") ? "&" : "?") + "embed=1";
const initials = (s: string) => s.replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "#";
const ago = (iso: string) => { const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000); return d <= 0 ? "hoje" : d === 1 ? "ontem" : `há ${d} dias`; };

/** Reconhece o lead pelo número: espera a pessoa parar de digitar, evita pedidos repetidos e descarta resposta velha. */
function useLead(digits: string) {
  const [state, setState] = useState<{ key: string; leads: PhoneLead[] } | null>(null);
  const seq = useRef(0);
  const key = digits.length >= 8 ? digits : "";
  useEffect(() => {
    if (!key) return;
    const n = ++seq.current;
    const t = setTimeout(() => { lookupPhoneAction(key).then((r) => { if (n === seq.current) setState({ key, leads: r }); }).catch(() => { if (n === seq.current) setState({ key, leads: [] }); }); }, 350);
    return () => clearTimeout(t);
  }, [key]);
  const ready = !!key && state?.key === key;
  return { leads: ready ? state!.leads : [], loading: !!key && !ready };
}

const Chip = ({ tone, children }: { tone: "accent" | "ok" | "danger" | "muted"; children: React.ReactNode }) => (
  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${{ accent: "bg-accent/12 text-accent", ok: "bg-ok/15 text-ok", danger: "bg-danger/15 text-danger", muted: "bg-sunk text-muted" }[tone]}`}>{children}</span>
);

/** Faixa compacta do lead reconhecido, na aba Discar. */
function LeadStrip({ lead, onOpen }: { lead: PhoneLead; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-sunk/60 p-2.5 text-left transition hover:border-accent">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-grad text-sm font-black text-on-accent">{initials(lead.tradeName ?? lead.company)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold leading-tight">{lead.tradeName ?? lead.company}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <Chip tone="accent">{lead.kind === "inativo" ? "Cliente" : "Prospecção"}</Chip>
          {lead.person && <Chip tone="ok">{lead.person.name.split(" ")[0]}{lead.person.role ? ` · ${lead.person.role}` : ""}</Chip>}
          {lead.touch && <span className="text-[11px] text-muted">{lead.touch.attempts}× · {lead.touch.lastOutcome ? "" : "sem resultado · "}{ago(lead.touch.lastAt)}</span>}
        </span>
      </span>
      <span className="text-xs font-semibold text-accent">Ficha</span>
    </button>
  );
}

/** Bloco da ficha: título pequeno + conteúdo em cartão. */
function Card({ title, Icon, children }: { title: string; Icon: typeof Phone; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-2xl border border-line bg-panel p-3">
      <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted"><Icon size={13} aria-hidden /> {title}</h3>
      {children}
    </section>
  );
}

/** Ficha do lead: cabeça com o essencial, ações rápidas, contatos, resumo e IDs, em cartões curtos. */
function LeadSheet({ lead, others, onPick, onDial, onScript, onLead }: { onScript: (url: string) => void; onLead: (id: number) => void; lead: PhoneLead; others: PhoneLead[]; onPick: (l: PhoneLead) => void; onDial: (digits: string, personName: string | null) => void }) {
  const { roteiroOn } = useVocall();
  const name = lead.tradeName ?? lead.company;
  const place = [lead.city, lead.uf].filter(Boolean).join(" / ");
  const phones = lead.channels.filter((c) => c.kind === "phone");
  const emails = lead.channels.filter((c) => c.kind === "email" && !c.wrong);
  const firstPhone = phones.find((p) => !p.wrong);
  const act = "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-sunk/60 text-xs font-bold transition hover:border-accent active:scale-95";
  const scriptUrl = `/roteiro/${lead.id}${lead.kind === "inativo" ? "?area=vendas" : "?area=sdr&goal=sdr"}`;
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-grad p-4 text-center text-on-accent">
        <span aria-hidden className="mx-auto grid size-14 place-items-center rounded-2xl bg-white/20 text-lg font-black ring-1 ring-white/30">{initials(name)}</span>
        <p className="mt-2 text-lg font-bold leading-tight">{name}</p>
        {lead.tradeName && <p className="truncate text-xs text-white/70" title={lead.company}>{lead.company}</p>}
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold">{lead.kind === "inativo" ? "Cliente (Vendas)" : "Prospecção"}</span>
          {lead.dealStage && <span className="rounded-full bg-emerald-400/30 px-2 py-0.5 text-[11px] font-semibold">{STAGE[lead.dealStage] ?? lead.dealStage}</span>}
          {place && <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold"><MapPin size={11} aria-hidden />{place}</span>}
        </div>
      </div>

      <div className={`grid gap-2 ${roteiroOn ? "grid-cols-4" : "grid-cols-3"}`}>
        <button type="button" disabled={!firstPhone} onClick={() => firstPhone && onDial(firstPhone.value, firstPhone.person)} className={`${act} disabled:opacity-40`}><Phone size={17} className="text-ok" aria-hidden />Ligar</button>
        {firstPhone ? <a href={chatproUrl(firstPhone.value)} target="_blank" rel="noreferrer" onClick={() => void trackTouch({ leadId: lead.id, channel: "whatsapp", target: firstPhone.value, label: name })} className={act}><WhatsAppIcon size={17} className="text-accent" aria-hidden />WhatsApp</a> : <span className={`${act} opacity-40`}><WhatsAppIcon size={17} aria-hidden />WhatsApp</span>}
        {roteiroOn && <button type="button" onClick={() => onScript(scriptUrl)} className={act}><ScrollText size={17} className="text-accent" aria-hidden />Roteiro</button>}
        <button type="button" onClick={() => onLead(lead.id)} className={act}><FeyMark size={17} />Lead</button>
      </div>

      {(lead.person || lead.touch) && (
        <Card title="Quem atende" Icon={UserRound}>
          {lead.person && <p className="text-sm"><b>{lead.person.name}</b>{lead.person.role && <span className="text-muted"> · {lead.person.role}</span>}<span className="block text-xs text-muted">costuma atender neste número</span></p>}
          {lead.touch && <p className="flex flex-wrap items-center gap-2 text-sm"><History size={14} className="shrink-0 text-muted" aria-hidden /><span><b>{lead.touch.attempts}</b> ligação(ões)</span><OutcomeChip channel="call" outcome={lead.touch.lastOutcome} /><span className="text-xs text-muted">{ago(lead.touch.lastAt)}</span></p>}
        </Card>
      )}

      {(phones.length > 0 || emails.length > 0) && (
        <Card title="Contatos" Icon={Phone}>
          {phones.map((p) => (
            <div key={p.value} className={`flex items-center gap-2 rounded-xl bg-sunk/60 px-2.5 py-1.5 ${p.wrong ? "opacity-50" : ""}`}>
              <span className="min-w-0 flex-1"><span className={`figure block text-sm font-semibold ${p.wrong ? "line-through" : ""}`}>{fmtPhone(p.value)}</span>{p.person && <span className="block truncate text-xs text-muted">{p.person}</span>}</span>
              {!p.wrong && <>
                <button type="button" onClick={() => onDial(p.value, p.person)} aria-label={`Ligar para ${fmtPhone(p.value)}`} className="grid size-8 place-items-center rounded-lg bg-ok/15 text-ok hover:brightness-110"><Phone size={15} aria-hidden /></button>
                <a href={chatproUrl(p.value)} target="_blank" rel="noreferrer" onClick={() => void trackTouch({ leadId: lead.id, channel: "whatsapp", target: p.value, label: name })} aria-label="WhatsApp" className="grid size-8 place-items-center rounded-lg bg-accent/12 text-accent hover:brightness-110"><WhatsAppIcon size={15} aria-hidden /></a>
              </>}
            </div>
          ))}
          {emails.map((m) => <a key={m.value} href={`mailto:${m.value}`} onClick={() => void trackTouch({ leadId: lead.id, channel: "email", target: m.value, label: name })} className="flex items-center gap-2 rounded-xl bg-sunk/60 px-2.5 py-2 text-sm hover:text-accent"><Mail size={15} className="shrink-0 text-muted" aria-hidden /><span className="truncate">{m.value}</span>{m.person && <span className="shrink-0 text-xs text-muted">· {m.person}</span>}</a>)}
        </Card>
      )}

      <Card title="Resumo" Icon={History}>
        {lead.contactName && <p className="flex items-center gap-2 text-sm"><UserRound size={14} className="shrink-0 text-muted" aria-hidden /><span>{lead.contactName}{lead.roleTitle && <span className="text-muted"> · {lead.roleTitle}</span>}</span></p>}
        <p className="text-sm text-muted">{lead.timesServed ? `Já atendido ${lead.timesServed}×` : "Ainda não atendido"}{lead.ownerName && ` · Responsável: ${lead.ownerName.split(" ")[0]}`}</p>
        {lead.notes && <p className="line-clamp-3 rounded-lg bg-sunk/60 px-2.5 py-2 text-xs italic text-muted">“{lead.notes}”</p>}
      </Card>

      {lead.eoxInfo && <EoxInfoCard info={lead.eoxInfo} compact />}

      {lead.tasks.length > 0 && (
        <Card title="Suas tarefas" Icon={CalendarClock}>
          {lead.tasks.map((t) => <p key={t.id} className="text-sm">{t.title}{t.dueAt && <span className="text-xs text-muted"> · {new Date(t.dueAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</span>}</p>)}
        </Card>
      )}

      <Card title="Identificação" Icon={Building2}>
        <LeadLinks lead={lead} />
      </Card>

      {others.length > 0 && (
        <Card title="Este número também está em" Icon={Building2}>
          {others.map((o) => <button key={o.id} type="button" onClick={() => onPick(o)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-accent/10"><Building2 size={14} className="shrink-0 text-muted" aria-hidden /><span className="truncate">{o.tradeName ?? o.company}</span></button>)}
        </Card>
      )}
    </div>
  );
}

/** Telefone do sistema: botão flutuante que abre o painel com teclado, ficha do lead reconhecido, ligação pelo VocallPhone e atalhos pós-chamada. */
export function PhoneDock() {
  const burner = useBurner();
  const [burnAsk, setBurnAsk] = useState(false);
  const vocall = useVocall();
  const toast = useToast();
  const [num, setNum] = useState("");
  const [dialing, setDialing] = useState(false);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [pinned, setPinned] = useState<PhoneLead | null>(null);
  const [tab, setTab] = useState<Tab>("dial");
  const [retried, setRetried] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pathname = usePathname();
  const [side, setSide] = useState<{ url: string; title: string } | null>(null);
  const { panel: open, setPanel: setOpen, call, prefix } = vocall;

  useEffect(() => { try { const r = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); if (Array.isArray(r)) setRecent(r.filter((x) => x && typeof x.digits === "string").slice(0, 20)); } catch { /* sem armazenamento */ } }, []);
  /** Com o telefone aberto, as abas laterais (CNPJ/EOX) ficam escondidas: senão aparecem por trás do painel. */
  useEffect(() => { document.body.toggleAttribute("data-phone-open", open); return () => document.body.removeAttribute("data-phone-open"); }, [open]);
  useEffect(() => { if (!open) return; const h = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [open, setOpen]);
  useEffect(() => { if (open && !call && tab === "dial") inputRef.current?.focus(); }, [open, call, tab]);
  const digits = num.replace(/\D/g, "");
  const inCall = !!call;
  const callDigits = call ? call.telefone.replace(/\D/g, "").replace(prefix ? new RegExp(`^${prefix.replace(/\D/g, "")}`) : /^$/, "") : "";
  const found = useLead(inCall ? callDigits : digits);
  const lead = pinned && found.leads.some((l) => l.id === pinned.id) ? pinned : found.leads[0] ?? null;
  const others = found.leads.filter((l) => l.id !== lead?.id);
  const ended = !!call?.endedAt;
  const live = inCall && !ended;
  const label = estadoLabel(call?.estado ?? null, ended);
  // terminou qualquer ligação: o número digitado sai da caixa
  useEffect(() => { if (ended) { setNum(""); setPinned(null); } }, [ended]);

  const press = useCallback((k: string) => { if (/\d/.test(k)) { setNum((n) => (n.replace(/\D/g, "").length >= 13 ? n : n.replace(/\D/g, "") + k)); setPinned(null); } }, []);
  const store = (next: Recent[]) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* ok */ } return next; };
  const remember = (d: string, l: string, extra: Partial<Recent> = {}) => setRecent((cur) => store([{ digits: d, label: l, at: new Date().toISOString(), ...extra }, ...cur.filter((r) => r.digits !== d)].slice(0, 20)));
  const patchRecent = (d: string, patch: Partial<Recent>) => setRecent((cur) => store(cur.map((r, i) => (i === cur.findIndex((x) => x.digits.slice(-8) === d.slice(-8)) ? { ...r, ...patch } : r))));
  const dialTo = async (d: string, personName?: string | null) => {
    if (d.length < 8 || dialing) return;
    setDialing(true);
    const l = lead && lead.channels.some((c) => c.value.replace(/\D/g, "").slice(-8) === d.slice(-8)) ? lead : null;
    const lbl = l ? (l.tradeName ?? l.company) : fmtPhone(d);
    const personId = null as number | null;
    void personName;
    try {
      await callNumber(d, lbl, toast, vocall, l ? { id: l.id, eoxUrl: l.eoxUrl, eoxInfo: l.eoxInfo } : undefined, personId);
      remember(d, lbl, { leadId: l?.id, ficha: l ? [l.company, l.city ? `${l.city}/${l.uf}` : null].filter(Boolean).join(" · ") : undefined });
    } finally { setDialing(false); }
  };
  const retry = async (days: number) => {
    if (!lead) return;
    const r = await createTaskAction({ area: lead.kind === "inativo" ? "vendas" : "sdr", kind: "ligar", title: `Ligar de novo: ${lead.tradeName ?? lead.company}`, due: toLocalInput(dueFromDays(days)), leadId: lead.id, ...(touchFor(lead.id, "call", callDigits)?.id ?? lastCallTouch() ? { touchId: (touchFor(lead.id, "call", callDigits)?.id ?? lastCallTouch())! } : {}) }).catch(() => ({ ok: false }));
    if (r.ok) { setRetried(days === 1 ? "amanhã" : `em ${days} dias`); toast("ok", "Tarefa de ligação criada."); } else toast("bad", "Não consegui criar a tarefa.");
  };
  const script = lead && vocall.roteiroOn ? `/roteiro/${lead.id}?${lead.kind === "inativo" ? "area=vendas" : "area=sdr&goal=sdr"}${lastCallTouch() ? `&evento=${lastCallTouch()}` : ""}` : null;
  const shownTab: Tab = inCall ? "lead" : tab;
  // roteiro dentro do próprio discador (painel se expande, discador à esquerda): não em páginas que já têm roteiro, nem em telas estreitas
  const onScriptPage = /^\/(roteiro|atender)(\/|$)/.test(pathname ?? "");
  const openSide = (url: string, title: string) => {
    if (onScriptPage || typeof window === "undefined" || window.innerWidth < 1100) { window.open(url, "_blank", "noopener"); return; }
    setSide({ url: asEmbed(url), title });
  };
  const openScript = (url: string) => openSide(url, "Roteiro");
  const openLead = (id: number) => openSide(`/leads/${id}`, "Lead");
  const wide = !!side && !onScriptPage;
  // pré-carrega o roteiro do lead reconhecido num quadro escondido: ao clicar, ele só aparece (sem esperar o carregamento)
  const [roomy, setRoomy] = useState(false);
  useEffect(() => { const f = () => setRoomy(window.innerWidth >= 1100); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const warm = open && roomy && !onScriptPage && script ? asEmbed(script) : null;
  const calling = dialing && !inCall;
  const [retryAdopt, setRetryAdopt] = useState(0);
  const app = useAppCall(true, call?.telefone ?? null); // a outra face: ligações feitas no VocallPhone do computador
  const appFace = !inCall && !calling && !!app.live;
  // ligação do app que acabou: pergunta à central/EOX se há qualificação pendente; só então mostra o Qualificar de sempre (até ~110 s: a central segura a pendência até alguém qualificar)
  const adoptTry = useRef<{ id: number; n: number } | null>(null);
  useEffect(() => {
    const e = app.ended;
    if (!e || inCall || calling || call) return;
    const cur = adoptTry.current?.id === e.id ? adoptTry.current : (adoptTry.current = { id: e.id, n: 0 });
    let off = false;
    const t = setTimeout(async () => {
      cur.n += 1;
      const ok = await vocall.adoptAppCall({ telefone: e.telefone, since: e.at, answered: e.answered, name: e.name }).catch(() => false);
      if (off) return;
      if (cur.n === 1 || cur.n % 5 === 0 || ok) qtrace("buscar pendência (ligação do app)", { tentativa: cur.n, achou: ok, aposFimMs: Date.now() - e.at - (e.talkSec ?? 0) * 1000 });
      if (ok || cur.n >= 32) app.settle(e.id); else setRetryAdopt((n) => n + 1);
    }, cur.n === 0 ? 1200 : cur.n < 8 ? 2000 : 4000);
    return () => { off = true; clearTimeout(t); };
  }, [app.ended?.id, retryAdopt, inCall, calling, !!call]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sheet, setSheet] = useState(false);
  const [qDone, setQDone] = useState<number | null>(null);
  const [releasing, setReleasing] = useState(false);
  useEffect(() => { if (!inCall) setSheet(false); }, [inCall]);
  // a ligação acabou: fecha o painel lateral (roteiro/lead) e volta ao tamanho normal
  useEffect(() => { if (ended) setSide(null); }, [ended]);
  const [eoxOpened, setEoxOpened] = useState(false);
  const checking = vocall.checking;
  // verde = conectado, amarelo = qualificação pendente, vermelho = em ligação, cinza = desconectado
  const status = appFace ? { dot: "bg-red-500 animate-pulse", text: "Em ligação · VocallPhone" }
    : live || calling ? { dot: "bg-red-500 animate-pulse", text: calling ? "Ligando…" : "Em ligação" }
    : checking || (ended && !!call?.qualUrl) ? { dot: "bg-yellow-400 animate-pulse", text: "Qualificação pendente" }
    : vocall.ready ? { dot: "bg-emerald-400", text: "Conectado" }
    : { dot: "bg-slate-400", text: vocall.fails >= 1 ? "Desconectado" : "Conectando…" };
  useEffect(() => { if (!open) setSide(null); }, [open]);
  useEffect(() => { if ((appFace || call?.fromApp) && !open) setOpen(true); }, [appFace, call?.fromApp]); // eslint-disable-line react-hooks/exhaustive-deps

  const broken = !vocall.ready && !checking && vocall.fails >= 1;
  const contactName = lead?.person?.name ?? null;
  const companyName = lead ? lead.company : call?.empresa ?? null; // razão social inteira
  const tradeLine = lead?.tradeName && lead.tradeName.trim().toLowerCase() !== lead.company.trim().toLowerCase() ? lead.tradeName : null;
  const qualified = !!call && qDone === call.since;
  const needQual = ended && !!call?.qualUrl && !qualified;
  const [res, setRes] = useState<{ since: number; key: string } | null>(null);
  const resRef = useRef(res); resRef.current = res;
  const autoTouch = useRef<{ since: number; id: number } | null>(null);
  const chosen = call && res?.since === call.since ? res.key : null;
  const durationSec = call?.endedAt ? Math.max(0, Math.round((call.endedAt - call.since) / 1000)) : null;
  const pickRes = async (key: string, origin: string | null = null) => {
    if (!call) return;
    setRes({ since: call.since, key });
    patchRecent(callDigits, { outcome: key, dur: durationSec ?? undefined });
    if (!lead) return;
    const open = touchFor(lead.id, "call", callDigits);
    let id = open?.id ?? (autoTouch.current?.since === call.since ? autoTouch.current.id : null);
    if (id == null) { const t = await startTouchAction({ leadId: lead.id, channel: "call", target: callDigits, personId: null }).catch(() => ({ ok: false as const })); if (!t.ok || !("id" in t)) { toast("bad", "Não consegui registrar o resultado."); return; } id = t.id; }
    const info = call.info;
    const r = await resolveTouchAction({ id, outcome: key, personId: null, note: origin, durationSec: info?.talkSec ? info.talkSec : durationSec, retryDays: null, ringSec: info?.ringSec ?? null, endCause: info?.cause ?? null, recording: info?.recording ?? null }).catch(() => ({ ok: false }));
    if (r.ok) { announceDone({ id, leadId: lead.id, channel: "call", target: callDigits, outcome: key }); settleTouch(id, false); toast("ok", "Resultado registrado."); } else toast("bad", "Não consegui registrar o resultado.");
  };
  // resultado marcado no Dial Burner para esta mesma ligação: o discador mostra como já resolvido (sem pedir de novo)
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ channel: string; target: string; outcome: string; by?: string }>).detail;
      if (!call || !d || d.by !== "burner" || d.channel !== "call" || d.target.replace(/\D/g, "").slice(-8) !== callDigits.slice(-8)) return;
      setRes({ since: call.since, key: d.outcome }); setQDone(call.since);
      patchRecent(callDigits, { outcome: d.outcome });
    };
    window.addEventListener("fey:touch-done", h); return () => window.removeEventListener("fey:touch-done", h);
  }, [call?.since, callDigits]); // eslint-disable-line react-hooks/exhaustive-deps
  // toda ligação com lead entra nas métricas: ao encerrar, registra um resultado provisório (a pessoa corrige depois em Qualificar/Resultado)
  useEffect(() => {
    if (!ended || !call || !lead || call.fromApp) return; // ligação do app: o app já registrou o resultado provisório
    const since = call.since, leadId = lead.id, digits = callDigits;
    const t = setTimeout(async () => {
      if (autoTouch.current?.since === since || resRef.current?.since === since) return;
      const talk = call.info?.talkSec ?? 0;
      const key = talk >= 20 ? "atendeu" : call.answered ? "caixa_postal" : "nao_atendeu";
      const open = touchFor(leadId, "call", digits);
      let id = open?.id ?? null;
      if (id == null) { const r = await startTouchAction({ leadId, channel: "call", target: digits, personId: null }).catch(() => ({ ok: false as const })); if (!r.ok || !("id" in r)) return; id = r.id; }
      autoTouch.current = { since, id };
      const r = await resolveTouchAction({ id, outcome: key, personId: null, note: "Registro automático ao encerrar a ligação", durationSec: talk || (call.endedAt ? Math.max(0, Math.round((call.endedAt - since) / 1000)) : null), retryDays: null, ringSec: call.info?.ringSec ?? null, endCause: call.info?.cause ?? null, recording: call.info?.recording ?? null }).catch(() => ({ ok: false }));
      if (r.ok) { announceDone({ id, leadId, channel: "call", target: digits, outcome: key }); settleTouch(id, false); patchRecent(digits, { outcome: key }); }
    }, 3000);
    return () => clearTimeout(t);
  }, [ended, call?.since, lead?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const newCall = async (result?: string) => {
    if (releasing) return;
    setReleasing(true);
    let ok = false;
    try { ok = await vocall.release(result); if (!ok) { await new Promise((r) => setTimeout(r, 2000)); ok = await vocall.release(result); } } finally { setReleasing(false); }
    if (!ok) toast("warn", "O VocallPhone não confirmou que está livre. Se continuar bloqueado, use o botão EOX no discador.");
    vocall.dismiss(); setPinned(null); setRetried(null); setNum(""); setTab("dial"); setSheet(false);
  };
  const qopts = useAtendimentoOptions(!!call);
  const hereOk = canQualifyHere(qopts, call?.qualUrl);
  const formOk = hereOk && qopts?.form !== false; // o Adm pode desligar o formulário (só Qualificar EOX e Não atendeu)
  const [qOpenFor, setQOpenFor] = useState<number | null>(null);
  const qOpen = !!call && (!call.qualUrl && !call.qualLooking ? true : qOpenFor === call.since);
  const [noAnsBusy, setNoAnsBusy] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const qualifying = formBusy || noAnsBusy || (releasing && qualified); // tela de transição "Qualificando…" até o discador ficar livre
  const [savedFor, setSavedFor] = useState<number | null>(null); // o formulário salvou na EOX nesta ligação
  /** Qualificou pelo formulário: registra o toque equivalente, manda o resultado à central e libera o ramal. */
  const onQualSaved = (val: string) => {
    if (!call) return;
    setQDone(call.since); setSavedFor(call.since); app.settlePhone(call.telefone);
    const lbl = qopts?.resultado?.find((p) => p.value === val)?.label ?? val;
    const k = touchOutcomeFor(lbl);
    const saved = k ? pickRes(k, "Qualificar") : Promise.resolve();
    void (async () => { await newCall(val); await saved; })();
  };
  /** Não atendeu em um clique (quase sempre é caixa postal): grava na EOX Resultado “Caixa Postal”, Motivo “Contato inicial”, Descrição “Ligação para [lead]”. */
  const [noAnsErr, setNoAnsErr] = useState<string | null>(null);
  useEffect(() => { setNoAnsErr(null); }, [call?.since]);
  const noAnsLock = useRef(false); // trava síncrona: dois cliques no mesmo instante não podem criar 2 Atendimentos
  const naoAtendeu = async () => {
    if (releasing || noAnsBusy || !call || noAnsLock.current) return;
    noAnsLock.current = true;
    try { await naoAtendeuGo(call); } finally { noAnsLock.current = false; }
  };
  const naoAtendeuGo = async (call: NonNullable<typeof vocall.call>) => {
    qtrace("clicou Não atendeu", { aposFimMs: call.endedAt ? Date.now() - call.endedAt : null, link: !!call.qualUrl, opcoes: qopts === null ? "carregando" : qopts.ok ? "ok" : (qopts.noKey ? "sem acesso" : qopts.off ? "módulo desligado" : "erro") });
    setNoAnsErr(null);
    if (call.qualUrl) {
      setNoAnsBusy(true);
      try {
        // as opções da EOX podem não ter carregado (ou falhado) ao discar: busca de novo na hora, sem liberar o ramal às cegas
        const opts = qopts?.ok ? qopts : await myAtendimentoOptionsAction().catch(() => ({ ok: false, message: "Não consegui falar com a EOX agora." } as AtendimentoOptions));
        if (opts.ok) {
          await settleBeforeSend(call.endedAt); // mesmo tempo de assentamento do formulário
          const r = await saveNoAnswer({ opts, qualUrl: call.qualUrl, telefone: call.telefone, nome: lead ? (lead.tradeName ?? lead.company) : companyName ?? fmtPhone(callDigits) });
          if (!r.ok) { setNoAnsErr(r.message ?? "A EOX não salvou o atendimento."); toast("bad", r.message ?? "A EOX não salvou o atendimento."); return; }
          setQDone(call.since); app.settlePhone(call.telefone); toast(r.warn ? "warn" : "ok", r.warn ?? "Atendimento salvo na EOX.");
          const saved = pickRes("nao_atendeu", "Botão Não atendeu");
          await newCall(r.resultado); await saved;
          return;
        }
        if (!opts.noKey && !opts.off) { setNoAnsErr(opts.message ?? "A EOX não respondeu. Tente de novo."); toast("bad", opts.message ?? "A EOX não respondeu."); return; }
      } finally { setNoAnsBusy(false); }
    }
    const saved = pickRes("nao_atendeu", "Botão Não atendeu");
    await newCall(); await saved;
  };
  const burnerPage = /^\/dial-burner/.test(pathname ?? "");
  // com o Dial Burner rodando (em qualquer tela) ele é o dono da ligação: o discador não aparece, só a barra do Burner
  const burnerOwns = burnerPage || burner.view.running;
  const [wrongAsk, setWrongAsk] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const claimNow = async () => {
    if (claiming) return;
    setClaiming(true);
    try { const ok = await vocall.claim(); void logClaimAction(ok).catch(() => null); toast(ok ? "ok" : "warn", ok ? "Ramal assumido por aqui." : "Não consegui entrar no VocallAgent. Feche as janelas da EOX e tente de novo."); } finally { setClaiming(false); }
  };
  // sem qualificação a fazer na EOX: o discador se libera sozinho (dá alguns segundos para escolher o resultado)
  // no Dial Burner o discador mora dentro da própria tela: este botão flutuante some e não libera nada sozinho
  const noQual = !burnerOwns && ended && !checking && !call?.qualUrl && !call?.qualLooking;
  const [autoLeft, setAutoLeft] = useState<number | null>(null);
  const freed = useRef<number | null>(null);
  useEffect(() => {
    if (!noQual || !call || freed.current === call.since) { setAutoLeft(null); return; }
    setAutoLeft(chosen ? 1 : 8);
    const t = setInterval(() => setAutoLeft((n) => (n == null ? n : n - 1)), 1000);
    return () => clearInterval(t);
  }, [noQual, call?.since, chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (autoLeft != null && autoLeft <= 0 && call && freed.current !== call.since) { freed.current = call.since; setAutoLeft(null); void newCall(); }
  }); // eslint-disable-line react-hooks/exhaustive-deps
  // ligação que não saiu do teclado do discador (Dial Burner, botões de ligar da ficha): entra nos recentes também
  const seenCall = useRef<number | null>(null);
  useEffect(() => {
    if (!call || callDigits.length < 8 || seenCall.current === call.since) return;
    seenCall.current = call.since;
    setRecent((cur) => {
      const top = cur[0];
      if (top && top.digits.slice(-8) === callDigits.slice(-8) && top.at && Date.now() - new Date(top.at).getTime() < 120_000) return cur;
      return store([{ digits: callDigits, label: call.empresa || fmtPhone(callDigits), at: new Date(call.since).toISOString() }, ...cur.filter((r) => r.digits.slice(-8) !== callDigits.slice(-8))].slice(0, 20));
    });
  }, [call?.since]); // eslint-disable-line react-hooks/exhaustive-deps
  // guarda a duração nos recentes quando a ligação acaba
  useEffect(() => { if (ended && call && durationSec != null) patchRecent(callDigits, { dur: durationSec, leadId: lead?.id, ficha: lead ? [lead.company, lead.city ? `${lead.city}/${lead.uf}` : null].filter(Boolean).join(" · ") : undefined }); }, [ended, call?.since]); // eslint-disable-line react-hooks/exhaustive-deps
  const tile = "flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl bg-sunk text-xs font-bold transition hover:bg-accent/10 active:scale-95";
  const ghostTile = "flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line text-xs text-muted";

  const resultGrid = (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-muted">{call?.qualUrl || call?.qualLooking ? "Resultado da ligação" : "Como foi a ligação?"}{!lead ? " (sem lead: fica só nos recentes)" : ""}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {RESULT_OPTS.map((o) => <button key={o.key} type="button" aria-pressed={chosen === o.key} onClick={() => (o.wrong && chosen !== o.key ? setWrongAsk(o.key) : void pickRes(o.key))} className={`min-h-10 rounded-xl px-2 text-xs font-semibold transition ${chosen === o.key ? "bg-accent text-on-accent" : "bg-sunk hover:bg-accent/10"}`}>{o.label}</button>)}
      </div>
    </div>
  );

  if (burnerOwns) return null;

  return (
    <div className="contents embed-hide">
      {!open && (
        <div className="fixed bottom-5 left-5 z-[64] flex max-w-[calc(100vw-6rem)] items-center gap-2">
          <button type="button" onClick={() => setOpen(true)} aria-label={inCall ? `Abrir o telefone: ${companyName ?? fmtPhone(callDigits)}, ${label}` : "Abrir o telefone"} aria-expanded={false} title="SDR Phone"
            className={`group relative flex h-14 min-w-14 items-center justify-center rounded-full text-white shadow-xl ring-1 ring-white/20 transition hover:shadow-2xl active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${inCall ? "gap-3 pl-4 pr-5" : "size-14 hover:scale-105"} ${!live && !inCall ? "bg-grad text-on-accent" : ""}`}
            style={live ? { background: "linear-gradient(135deg,#16a34a,#15803d)" } : inCall ? { background: "linear-gradient(135deg,#334155,#1e293b)" } : undefined}>
            {live && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/30" aria-hidden />}
            {inCall ? (ended ? <PhoneOff size={21} aria-hidden className="relative shrink-0" /> : <PhoneCall size={21} aria-hidden className="relative shrink-0 script-shake" />) : <Phone size={22} aria-hidden className="relative" />}
            {inCall && (
              <span className="relative min-w-0 text-left" role="status" aria-live="polite">
                <span className="block max-w-[16rem] truncate text-sm font-bold leading-tight">{companyName ?? fmtPhone(callDigits)}</span>
                <span className="block max-w-[16rem] truncate text-xs text-white/75">{companyName ? `${fmtPhone(callDigits)} · ` : ""}{label}</span>
              </span>
            )}
            {inCall && <span className="relative text-sm"><Timer since={call!.since} endedAt={call!.endedAt} /></span>}
          </button>
        </div>
      )}

      <ConfirmDialog open={burnAsk} tone="warn" icon={Flame} title="Ativar o Dial Burner?" confirmLabel="Sim, ativar" onCancel={() => setBurnAsk(false)} onConfirm={() => { setBurnAsk(false); burner.api.start(burner.view.areas.sdr ? "sdr" : "vendas"); }}><span className="block space-y-2"><span className="block">Ele sorteia leads e <b>liga em sequência, sozinho</b>, em segundo plano, em qualquer página.</span><span className="block">Só para quando você parar (botão da chama ou barra no rodapé) ou quando alguém atender.</span></span></ConfirmDialog>
      <ConfirmDialog open={!!wrongAsk} tone="warn" icon={Ban} title="Marcar o número como inválido?" confirmLabel="Sim, marcar como inválido" onCancel={() => setWrongAsk(null)} onConfirm={() => { const k = wrongAsk; setWrongAsk(null); if (k) void pickRes(k); }}><span className="block space-y-2"><b className="block text-ink">{fmtPhone(callDigits)}</b><span className="block">O número <b>não será excluído</b> do cadastro: ele só deixa de aparecer nas próximas interações (atendimentos, discador e Dial Burner).</span></span></ConfirmDialog>
      {open && (
        <section role="dialog" aria-label="SDR Phone" className={`card-in fixed z-[66] flex overflow-hidden rounded-[1.75rem] card-edge card-surface shadow-2xl ${wide ? "inset-x-5 bottom-5 top-5" : "bottom-5 left-5 max-h-[min(46rem,calc(100dvh-2.5rem))] w-[24rem] max-w-[calc(100vw-2.5rem)]"}`}>
          <div className={`flex min-h-0 max-w-full shrink-0 flex-col ${wide ? "w-[22rem]" : "w-[24rem]"}`}>
            <header className="bg-grad-soft px-4 pb-3 pt-4">
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-grad text-on-accent shadow-md"><MorphMark size={25} color="currentColor" /></span>
                <div className="min-w-0 flex-1">
                  <p className="display text-lg leading-tight">SDR Phone</p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-panel/80 px-2 py-0.5 text-xs font-semibold ring-1 ring-line" role="status"><span className={`size-2 rounded-full ${status.dot}`} />{status.text}</p>
                </div>
                {(burner.view.areas.sdr || burner.view.areas.vendas) && (
                  <button type="button" onClick={() => (burner.view.running ? burner.api.stop() : setBurnAsk(true))} aria-pressed={burner.view.running} aria-label={burner.view.running ? "Parar o Dial Burner" : "Ligar o Dial Burner"} title={burner.view.running ? "Dial Burner ligado: toque para parar (ele segue ligando em segundo plano até você parar)" : "Ligar o Dial Burner"} className={`grid size-9 place-items-center rounded-xl transition ${burner.view.running ? "bg-gradient-to-br from-orange-500 to-rose-600 text-white shadow" : "text-muted hover:bg-panel hover:text-orange-500"}`}><Flame size={18} aria-hidden className={burner.view.running ? "animate-pulse" : ""} /></button>
                )}
                <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-panel hover:text-ink"><X size={18} aria-hidden /></button>
              </div>
              {!inCall && !calling && !appFace && (
                <div className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-sunk/80 p-1" role="tablist">
                  {([["dial", "Discar"], ["lead", "Ficha"], ["recent", "Recentes"]] as [Tab, string][]).map(([k, l]) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} disabled={k === "lead" && !lead} onClick={() => setTab(k)} className={`min-h-9 rounded-xl text-xs font-bold transition disabled:opacity-40 ${tab === k ? "bg-panel text-accent shadow-sm" : "text-muted hover:text-ink"}`}>{l}{k === "recent" && recent.length ? ` · ${recent.length}` : ""}</button>
                  ))}
                </div>
              )}
            </header>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {inCall && sheet && lead && <LeadSheet lead={lead} others={others} onPick={(l) => setPinned(l)} onDial={() => toast("info", "Termine a ligação atual antes de ligar de novo.")} onScript={openScript} onLead={openLead} />}

              {inCall && !(sheet && lead) && (
                <div className="space-y-4">
                  {ended && (
                    <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-slate-600/90 to-slate-800/90 p-3 text-white shadow-lg ring-1 ring-white/10">
                      <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-white/15 text-base font-extrabold ring-1 ring-white/25">
                        {initialsOf(contactName ?? companyName) || <PhoneOff size={18} aria-hidden />}
                        <span aria-hidden className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-slate-500 ring-2 ring-slate-700"><PhoneOff size={10} /></span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold leading-tight" title={contactName ?? companyName ?? undefined}>{contactName ?? companyName ?? fmtPhone(callDigits)}</p>
                        <p className="figure truncate text-xs text-white/70">{[contactName && companyName ? companyName : null, fmtPhone(callDigits)].filter(Boolean).join(" · ")}</p>
                        {call!.info && <p className="truncate text-[11px] text-white/55">{[call!.info.ringSec != null ? `tocou ${call!.info.ringSec}s` : null, call!.info.talkSec ? `conversa ${mmss(call!.info.talkSec)}` : null, causeLabel(call!.info.cause)].filter(Boolean).join(" · ")}</p>}
                      </div>
                      <div className="shrink-0 text-right">
                        <Timer since={call!.since} endedAt={call!.endedAt} className="text-xl font-bold" />
                        <p className="text-[11px] text-white/55">Encerrada</p>
                      </div>
                    </div>
                  )}
                  {!ended && (
                  <CallStage state={ended ? "ended" : call!.answered ? "talking" : "ringing"} seed={contactName ?? companyName} status={ended ? (label || "Ligação encerrada") : call!.answered ? "Em chamada" : "Chamando…"}>
                    <div className="w-full space-y-0.5 text-center">
                      {contactName && <p className="break-words text-xl font-bold leading-tight">{contactName}</p>}
                      {companyName && <p className={`break-words leading-snug ${contactName ? "text-sm font-semibold text-white/80" : "text-xl font-bold"}`}>{companyName}</p>}
                      {tradeLine && <p className="break-words text-xs font-semibold text-white/65">{tradeLine}</p>}
                      <p className="figure break-words text-sm text-white/75">{fmtPhone(callDigits)}</p>
                    </div>
                    <Timer since={call!.since} endedAt={call!.endedAt} className="text-4xl font-bold" />
                  </CallStage>
                  )}

                  {live && (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        {!vocall.roteiroOn ? null : script ? <button type="button" onClick={() => openScript(script)} className={tile}><ScrollText size={18} className="text-accent" aria-hidden />Roteiro</button> : <span className={ghostTile}><ScrollText size={18} aria-hidden />Roteiro</span>}
                        {lead ? <button type="button" onClick={() => openLead(lead.id)} className={tile}><FeyMark size={18} />Lead</button> : <span className={ghostTile}><FeyMark size={18} color="currentColor" />Lead</span>}
                        {lead ? <button type="button" onClick={() => setSheet(true)} className={tile}><UserRound size={18} className="text-accent" aria-hidden />Ficha</button> : <span className={ghostTile}><UserRound size={18} aria-hidden />Ficha</span>}
                      </div>
                      <button type="button" onClick={() => { void vocall.hangupCall(); toast("info", "Pedido de desligar enviado."); }} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-danger text-base font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]"><PhoneOff size={18} aria-hidden /> Desligar</button>
                    </>
                  )}

                  {ended && qualifying && (
                    <div role="status" className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-sunk px-4 py-14 text-center">
                      <Loader2 size={30} className="animate-spin text-accent" aria-hidden />
                      <p className="text-base font-bold text-ink">Qualificando…</p>
                    </div>
                  )}
                  {ended && (
                    <div className={qualifying ? "hidden" : "space-y-3"}>
                      {checking && !call!.qualUrl ? (
                        <p className="flex items-center justify-center gap-2 rounded-2xl bg-sunk px-3 py-5 text-sm text-muted"><Loader2 size={16} className="animate-spin" aria-hidden /> Conferindo a qualificação…</p>
                      ) : call!.qualUrl ? (
                        <>
                          <div className={`grid gap-2 ${qopts?.noAnswer === false ? "grid-cols-1" : "grid-cols-2"}`}>
                            <QualifySplit qualUrl={call!.qualUrl} looking={false} loading={qopts === null} here={formOk} done={qualified} open={qOpen} onToggle={() => setQOpenFor(qOpen ? null : call!.since)} onEox={() => setQDone(call!.since)} />
                            {qopts?.noAnswer !== false && <button type="button" disabled={releasing || noAnsBusy} onClick={() => void naoAtendeu()} title="Registra “Caixa postal” na EOX (Motivo: Contato inicial) e libera o ramal" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-slate-700 text-sm font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:shadow-none">
                              {noAnsBusy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <PhoneOff size={16} aria-hidden />} Não atendeu
                            </button>}
                          </div>
                          {noAnsErr && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs text-danger">{noAnsErr}</p>}
                          {qopts && !qopts.ok && !qopts.noKey && !qopts.off && <p role="status" className="rounded-xl bg-amber-500/10 px-3 py-2 text-center text-xs font-semibold text-amber-600">A EOX não respondeu. Tentando de novo; o Qualificar volta quando ela responder.</p>}
                          {qOpen && formOk && qopts && !qualified && <QuickQualifyForm endedAt={call!.endedAt} qualUrl={call!.qualUrl} telefone={call!.telefone} empresa={companyName} opts={qopts} onSaved={onQualSaved} onBusy={setFormBusy} />}
                          {savedFor === call!.since && <p className="rounded-xl bg-ok/10 px-3 py-2 text-center text-xs font-semibold text-ok">Atendimento salvo na EOX.</p>}
                          {qOpen && !formOk && !qualified && qopts !== null && resultGrid}
                        </>
                      ) : resultGrid}
                      {autoLeft != null && !checking && <p className="text-center text-xs text-muted">Sem qualificação na EOX: libero o discador em {autoLeft}s{chosen ? "" : " (escolha o resultado antes)"}.</p>}
                      {!checking && !needQual && !releasing && (
                        <button type="button" onClick={() => void newCall()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:shadow-none" style={{ background: "linear-gradient(135deg,#16a34a,#15803d)" }}>
                          <Phone size={18} aria-hidden /> Nova ligação
                        </button>
                      )}
                      {lead && (
                        <div className="flex items-center gap-2 border-t border-line pt-3">
                          <p className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted"><Clock size={13} aria-hidden /> Ligar de novo</p>
                          {retried ? <p className="min-w-0 flex-1 truncate rounded-xl bg-ok/10 px-3 py-1.5 text-xs text-ok">Tarefa criada para {retried}.</p>
                            : <div className="grid min-w-0 flex-1 grid-cols-3 gap-1">{[[1, "Amanhã"], [3, "3 dias"], [7, "1 sem."]].map(([d, l]) => <button key={d} type="button" onClick={() => void retry(d as number)} className="min-h-9 rounded-lg bg-sunk text-[11px] font-semibold transition hover:bg-accent/10">{l}</button>)}</div>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {appFace && app.live && <AppCallFace live={app.live} onLead={openLead} />}

              {calling && (
                <CallStage state="idle" seed={null} status="Conectando ao VocallPhone…">
                  <div className="text-center"><p className="text-xl font-bold">Ligando<span className="inline-flex w-6 justify-start"><span className="animate-pulse">.</span><span className="animate-pulse [animation-delay:.2s]">.</span><span className="animate-pulse [animation-delay:.4s]">.</span></span></p><p className="figure text-sm text-white/75">{fmtPhone(digits)}</p></div>
                </CallStage>
              )}

              {!inCall && !calling && !appFace && shownTab === "dial" && (
                <>
                {broken && (
                  <div role="alert" className="space-y-2.5 rounded-2xl border border-warn/40 bg-warn/10 p-3.5 text-ink">
                    <p className="flex items-center gap-2 text-base font-bold"><TriangleAlert size={18} aria-hidden className="shrink-0 text-warn" /> Não consegui conectar ao VocallPhone</p>
                    <ol className="space-y-2 text-sm leading-snug text-muted">
                      {["Feche todas as janelas do EOX no seu navegador.", "Certifique-se de que o VocallPhone esteja com a cor verde e disponível.", "Caso esteja aguardando qualificação, aperte no botão EOX abaixo e feche quando o VocallPhone ficar verde e disponível."].map((t, n) => (
                        <li key={n} className="flex gap-2.5"><span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-warn text-[11px] font-bold text-white">{n + 1}</span><span>{t}</span></li>
                      ))}
                    </ol>
                  </div>
                )}
                  {!broken && <div className="relative flex items-center justify-center rounded-3xl bg-sunk px-3 py-3 text-center">
                    <input ref={inputRef} aria-label="Número para ligar" type="tel" inputMode="numeric" autoComplete="off" placeholder="(00) 0000-0000" style={{ outline: "none", boxShadow: "none", border: 0 }} value={maskDial(digits)}
                      onChange={(e) => { setNum(e.target.value.replace(/\D/g, "").slice(0, 13)); setPinned(null); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void dialTo(digits); } }}
                      onPaste={(e) => { e.preventDefault(); const t = e.clipboardData.getData("text").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").slice(0, 13); setNum(t); setPinned(null); }}
                      className="figure h-14 w-full appearance-none rounded-none border-0 bg-transparent px-11 py-0 text-center align-middle text-[1.75rem] font-bold leading-[3.5rem] tracking-wide caret-transparent shadow-none outline-none ring-0 focus:border-0 focus:shadow-none focus:outline-none focus:ring-0 focus-visible:outline-none placeholder:text-center placeholder:text-2xl placeholder:font-bold placeholder:tracking-normal placeholder:text-muted/60" />
                    {digits && <button type="button" onClick={() => { setNum(""); setPinned(null); inputRef.current?.focus(); }} aria-label="Apagar o número todo" title="Apagar tudo" className="absolute left-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-xl text-muted transition hover:bg-danger/10 hover:text-danger"><Eraser size={18} aria-hidden /></button>}
                    {digits && <button type="button" onClick={() => { setNum(digits.slice(0, -1)); setPinned(null); }} aria-label="Apagar último dígito" className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-xl text-muted transition hover:bg-accent/10 hover:text-ink"><Delete size={18} aria-hidden /></button>}
                  </div>}
                  {!broken && digits.length >= 8 && (found.loading
                    ? <p className="flex items-center justify-center gap-2 py-1 text-xs text-muted"><Loader2 size={13} className="animate-spin" aria-hidden /> Procurando o lead…</p>
                    : lead ? <div className="space-y-1.5"><LeadStrip lead={lead} onOpen={() => setTab("lead")} /></div>
                    : <p className="rounded-xl border border-dashed border-line px-3 py-2 text-center text-xs text-muted">Número sem lead cadastrado. A ligação sai, sem ficha.</p>)}
                  {!broken && <div className="grid grid-cols-3 gap-2" role="group" aria-label="Teclado">
                    {KEYS.map(([k, sub]) => (
                      <button key={k} type="button" onClick={() => press(k)} aria-label={k} className="flex h-14 flex-col items-center justify-center rounded-2xl bg-sunk transition hover:bg-accent/10 active:scale-95 active:bg-accent/20">
                        <span className="text-xl font-semibold leading-none">{k}</span>{sub && <span className="mt-0.5 text-[9px] font-bold tracking-widest text-muted">{sub}</span>}
                      </button>
                    ))}
                  </div>}
                </>
              )}

              {!inCall && !calling && !appFace && shownTab === "lead" && !lead && (found.loading ? <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted"><Loader2 size={15} className="animate-spin" aria-hidden /> Procurando a ficha…</p> : <p className="py-8 text-center text-sm text-muted">Nenhum lead encontrado para este número.</p>)}
              {!inCall && !calling && !appFace && shownTab === "lead" && lead && <LeadSheet lead={lead} others={others} onPick={(l) => { setPinned(l); }} onDial={(d, p) => { setNum(d); setTab("dial"); void dialTo(d, p); }} onScript={openScript} onLead={openLead} />}

              {!inCall && !calling && !appFace && shownTab === "recent" && (
                recent.length === 0 ? <p className="py-8 text-center text-sm text-muted">As ligações que você fizer por aqui aparecem aqui.</p>
                  : <div className="space-y-1.5">{recent.map((r) => (
                    <button key={r.digits} type="button" onClick={() => { setNum(r.digits); setPinned(null); setTab("dial"); }} className="block w-full rounded-2xl bg-sunk px-3.5 py-3 text-left text-sm transition hover:bg-accent/10">
                      <span className="flex items-center justify-between gap-2"><span className="break-words font-medium">{r.label}</span><span className="figure shrink-0 text-xs text-muted">{fmtPhone(r.digits)}</span></span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                        {r.at && <span>{agoShort(r.at)}</span>}
                        {r.dur != null && <span className="inline-flex items-center gap-0.5"><Clock size={11} aria-hidden /> {mmss(r.dur)}</span>}
                        {r.outcome && <span className="rounded-full bg-accent/12 px-1.5 py-0.5 font-semibold text-accent">{outcomeLabel("call", r.outcome)}</span>}
                        {r.ficha && r.ficha !== r.label && <span className="inline-flex items-center gap-0.5"><Building2 size={11} aria-hidden /> {r.ficha}</span>}
                        {r.leadId && <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); setNum(r.digits); setPinned(null); setTab("lead"); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setNum(r.digits); setPinned(null); setTab("lead"); } }} className="inline-flex items-center gap-0.5 rounded-md bg-accent/12 px-1.5 py-0.5 font-semibold text-accent hover:bg-accent/20"><Building2 size={11} aria-hidden /> Ver ficha</span>}
                        {r.leadId && <Link href={`/leads/${r.leadId}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-accent hover:underline">abrir página</Link>}
                      </span>
                    </button>))}</div>
              )}
            </div>

            {inCall && sheet && lead && (
              <footer className="flex items-center gap-3 border-t border-line bg-panel p-3">
                <span className={`relative grid size-10 shrink-0 place-items-center rounded-full text-white ${ended ? "bg-slate-500" : "bg-emerald-600"}`}>{ended ? <PhoneOff size={17} aria-hidden /> : <PhoneCall size={17} aria-hidden className="script-shake" />}</span>
                <span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold leading-tight">{contactName ?? companyName}</span><span className="block text-xs font-semibold text-muted"><Timer since={call!.since} endedAt={call!.endedAt} className="text-xs font-semibold" /></span></span>
                <button type="button" onClick={() => setSheet(false)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sunk px-3 text-sm font-semibold transition hover:bg-accent/10"><ArrowLeft size={15} aria-hidden /> Voltar</button>
              </footer>
            )}

            {!inCall && !calling && !appFace && shownTab === "dial" && (
              <footer className="shrink-0 space-y-2 border-t border-line bg-panel p-3">
                {broken ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" disabled={claiming} onClick={() => void claimNow()} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-sm font-bold text-on-accent shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40">
                    {claiming ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <PlugZap size={16} aria-hidden />} Assumir o ramal
                  </button>
                    <a href={vocall.eoxBase || "https://fey.vocallcontact.com.br/"} target="_blank" rel="noopener noreferrer" onClick={() => setEoxOpened(true)} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]" style={{ background: "linear-gradient(135deg,#7a3a94,#692e81)" }}><span className="grid size-6 place-items-center rounded-md bg-white/20"><EoxMark size={16} /></span> EOX</a>
                  </div>
                ) : (                <button type="button" onClick={() => void dialTo(digits)} disabled={digits.length < 8 || dialing || !vocall.ready || checking} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:shadow-none" style={{ background: "linear-gradient(135deg,#16a34a,#15803d)" }}>
                  {dialing || !vocall.ready ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <Phone size={20} aria-hidden />} {dialing ? "Ligando…" : !vocall.ready ? "Conectando…" : "Ligar"}
                </button>)}
                {broken && eoxOpened && <p className="rounded-xl bg-sunk px-3 py-2 text-center text-xs text-muted">Quando aparecer <b>“Livre 00:01”</b> no canto superior direito do site da EOX, feche a aba da EOX.</p>}
              </footer>
            )}
          </div>

          {(side || warm) && (
            <div className={wide ? "relative hidden min-w-0 flex-1 flex-col border-l border-line bg-bg lg:flex" : "hidden"}>
              <div className="flex items-center gap-2 border-b border-line px-3 py-2">{side?.title === "Lead" ? <FeyMark size={16} /> : <ScrollText size={16} className="text-accent" aria-hidden />}<p className="flex-1 text-sm font-bold">{side?.title}</p><button type="button" onClick={() => setSide(null)} aria-label="Fechar painel lateral" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-accent/10"><X size={16} aria-hidden /></button></div>
              <iframe src={side?.url ?? warm!} title={side?.title ?? "Roteiro"} className="min-h-0 w-full flex-1 border-0" />
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** Logo "E" da EOX (só a letra, em traço grosso) para o botão de qualificar. */
function EoxMark({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="square" strokeLinejoin="miter"><path d="M18 4.5H7v15h11M7 12h9" /></svg>;
}

/** Botão “Qualificar” com menu: Qualificar (aqui no sistema) e Qualificar EOX (abre a página da EOX com a chamada). */
function QualifySplit({ qualUrl, looking, loading = false, here, done, open, onToggle, onEox }: { qualUrl: string | null; looking: boolean; loading?: boolean; here: boolean; done: boolean; open: boolean; onToggle: () => void; onEox: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState(false);
  if (!qualUrl) return <span aria-disabled title={looking ? "Procurando a qualificação…" : "Número sem cadastro na EOX"} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-sunk text-sm font-bold text-muted opacity-60">{looking ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <EoxMark size={16} />} Qualificar</span>;
  const openEox = () => { setMenu(false); onEox(); window.open(qualUrl, "_blank", "noopener,noreferrer"); };
  const bg = { background: done ? "linear-gradient(135deg,#475569,#334155)" : "linear-gradient(135deg,#7c3a97,#692e81)" };
  return (
    <div ref={box} className="flex min-h-12 w-full items-stretch overflow-hidden rounded-2xl text-white shadow-lg" style={bg}>
      <button type="button" disabled={loading} onClick={here ? onToggle : openEox} aria-expanded={here ? open : undefined} className="flex min-w-0 flex-1 disabled:opacity-70 items-center justify-center gap-2 text-sm font-bold transition hover:brightness-110 active:scale-[0.98]">
        <span className="grid size-6 place-items-center rounded-md bg-white/20"><EoxMark size={18} /></span> {loading ? <><Loader2 size={14} className="animate-spin" aria-hidden /> Qualificar</> : here ? "Qualificar" : done ? "EOX aberta" : "Qualificar EOX"}
      </button>
      {here && (<button type="button" onClick={() => setMenu((v) => !v)} aria-label="Mais opções de qualificação" aria-haspopup="menu" aria-expanded={menu} className="grid w-9 place-items-center border-l border-white/25 transition hover:bg-white/15">
        <ChevronDown size={16} aria-hidden className={`transition ${menu ? "rotate-180" : ""}`} />
      </button>)}
      <Floating anchor={box} open={menu} onClose={() => setMenu(false)} matchWidth role="menu" label="Qualificar" className={menuPanelCls}>
        {here && <button type="button" role="menuitem" onClick={() => { setMenu(false); if (!open) onToggle(); }} className={menuItemCls}>Qualificar</button>}
        <button type="button" role="menuitem" onClick={openEox} className={menuItemCls}>Qualificar EOX</button>
      </Floating>
    </div>
  );
}

/** Abre a qualificação da ligação na EOX (nova aba). Roxo da EOX; depois do primeiro clique fica cinza. */
function QualifyLink({ href, done, onOpen }: { href: string; done: boolean; onOpen: () => void }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={onOpen} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]" style={{ background: done ? "linear-gradient(135deg,#64748b,#475569)" : "linear-gradient(135deg,#7a3a94,#692e81)" }}>
      <span className="grid size-6 place-items-center rounded-md bg-white/20"><EoxMark size={18} /></span> {done ? "EOX aberta" : "Qualificar EOX"}
    </a>
  );
}
