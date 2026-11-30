"use client";

import { WhatsAppIcon } from "@/components/brand-icons";
import { Select } from "@/components/select";
import { ArrowDown, ArrowUp, ArrowUpDown, CalendarClock, ChevronDown, ExternalLink, Link2, Mail, Phone, StickyNote, UserPlus } from "lucide-react";
import Link from "next/link";
import { Fragment, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { callNumber } from "@/components/call-number";
import { ChatLinkInput } from "@/components/attend-final";
import { Floating } from "@/components/floating";
import { useToast } from "@/components/toast";
import { useVocall } from "@/components/vocall-provider";
import { trackTouch } from "@/lib/touch-bus";
import { setChatLinkAction } from "@/modules/leads/actions";
import { useRun } from "@/components/use-run";
import { btnGhost, btnPrimary, inputCls, panelCls } from "@/components/ui";
import { fmtBRL, OPEN_STAGES, STAGE_META } from "@/config/deals";
import type { DealStage } from "@/db/schema";
import { chatproUrl, fmtDate, fmtPhone } from "@/lib/format";
import { claimDealAction, logContactAction, setStageAction } from "@/modules/deals/actions";
import type { DealWithExtra } from "@/modules/deals/extras";
import { AlertChip, StageChip } from "./deal-ui";
import { isOpenDeal, lastTouch } from "./deal-filters";

type Kind = "ligacao" | "whatsapp" | "email" | "nota";
const KINDS: [Kind, string, typeof Phone][] = [["ligacao", "Ligação", Phone], ["whatsapp", "WhatsApp", WhatsAppIcon], ["email", "E-mail", Mail], ["nota", "Nota", StickyNote]];
type SortKey = "company" | "stage" | "seller" | "value" | "forecast" | "days" | "touch" | "next" | "alerts";

const DAY = 86400_000;
const daysIn = (d: DealWithExtra) => Math.max(0, Math.floor((Date.now() - new Date(d.stageSince).getTime()) / DAY));
const ago = (iso: string) => { const h = (Date.now() - new Date(iso).getTime()) / 3600_000; return h < 1 ? "agora" : h < 24 ? `${Math.floor(h)} h` : h < 48 ? "ontem" : `${Math.floor(h / 24)} d`; };

/** Botão verde do contato: abre um menu com WhatsApp (no chat que já existe, se houver link salvo), Ligar, E-mail e o link do chat. */
function ContactMenu({ d }: { d: DealWithExtra }) {
  const [open, setOpen] = useState(false);
  const [editLink, setEditLink] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const toast = useToast();
  const vocall = useVocall();
  const router = useRouter();
  const digits = d.phone?.replace(/\D/g, "") ?? "";
  const close = () => { setOpen(false); setEditLink(false); };
  const saveLink = async (v: string) => {
    if (d.chatChannelId == null) return;
    const r = await setChatLinkAction(d.leadId, d.chatChannelId, v);
    toast(r.ok ? "ok" : "warn", r.message ?? (r.ok ? (v ? "Link do chat salvo." : "Link do chat removido.") : "Não consegui salvar."));
    if (r.ok) { close(); router.refresh(); }
  };
  const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition hover:bg-accent/10";
  return (
    <>
      <button ref={btn} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Falar com ${d.company}`} title="Falar com o cliente" onClick={() => setOpen(!open)} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-white shadow-sm transition hover:brightness-110" style={{ background: "#25D366" }}><WhatsAppIcon size={14} aria-hidden /><ChevronDown size={12} aria-hidden className={`transition ${open ? "rotate-180" : ""}`} /></button>
      <Floating anchor={btn} open={open} onClose={close} align="right" width={288} role="menu" label={`Falar com ${d.company}`} className="card-surface rounded-xl border border-line p-1.5 text-ink shadow-xl">
        {digits.length >= 10 && <a role="menuitem" href={d.chatLink || chatproUrl(digits)} target="_blank" rel="noreferrer" onClick={() => { void trackTouch({ leadId: d.leadId, channel: "whatsapp", target: digits, label: d.company }); close(); }} className={item}><WhatsAppIcon size={16} aria-hidden className="text-ok" /><span className="min-w-0 flex-1">Enviar WhatsApp<span className="block truncate text-xs font-normal text-muted">{d.chatLink ? "Abre o chat que já existe" : fmtPhone(d.phone ?? "")}</span></span></a>}
        {digits.length >= 10 && <button role="menuitem" type="button" disabled={vocall.configured && vocall.ready === false} onClick={() => { void callNumber(digits, d.company, toast, vocall, { id: d.leadId, eoxUrl: d.eoxUrl }, null); close(); }} className={item}><Phone size={16} aria-hidden className="text-accent" /><span className="min-w-0 flex-1">Ligar<span className="block truncate text-xs font-normal text-muted">{fmtPhone(d.phone ?? "")}</span></span></button>}
        {d.email && <a role="menuitem" href={`mailto:${d.email}`} onClick={() => { void trackTouch({ leadId: d.leadId, channel: "email", target: d.email!, label: d.company }); close(); }} className={item}><Mail size={16} aria-hidden className="text-muted" /><span className="min-w-0 flex-1">Enviar e-mail<span className="block truncate text-xs font-normal text-muted">{d.email}</span></span></a>}
        {d.chatChannelId != null && (editLink
          ? <div className="p-2"><ChatLinkInput initial={d.chatLink ?? ""} onSave={(v) => void saveLink(v)} /></div>
          : <button role="menuitem" type="button" onClick={() => setEditLink(true)} className={item}><Link2 size={16} aria-hidden className="text-muted" /><span className="min-w-0 flex-1">{d.chatLink ? "Trocar link do chat" : "Adicionar link do chat"}<span className="block text-xs font-normal text-muted">Conversa já aberta no ChatPro</span></span></button>)}
        {digits.length < 10 && !d.email && <p className="px-3 py-2 text-xs text-muted">Sem telefone nem e-mail neste cliente.</p>}
      </Floating>
    </>
  );
}

function Line({ d, meId, canClaim, probs, staleDays }: { d: DealWithExtra; meId: number; canClaim: boolean; probs: Record<string, number>; staleDays: number }) {
  const { run, pending } = useRun();
  const [open, setOpen] = useState(false);
  const [kinds, setKinds] = useState<Kind[]>(["ligacao"]);
  const [note, setNote] = useState("");
  const [next, setNext] = useState("");
  const editable = isOpenDeal(d);
  const stageList: DealStage[] = OPEN_STAGES.includes(d.stage) ? OPEN_STAGES : [...OPEN_STAGES, d.stage];
  const digits = d.phone?.replace(/\D/g, "") ?? "";
  const dIn = daysIn(d);
  const tone = !editable ? "" : dIn >= staleDays * 2 ? "font-bold text-danger" : dIn >= staleDays ? "font-semibold text-warn" : "text-muted";
  const late = !!d.nextActionAt && editable && new Date(d.nextActionAt).getTime() <= Date.now();
  const send = () => run(() => logContactAction(d.id, { kinds, note, nextAt: next || null, nextNote: null }), undefined, () => { setOpen(false); setNote(""); setNext(""); });
  const hasDanger = d.alerts.some((a) => a.tone === "danger");
  return (
    <Fragment>
      <tr className="group border-t border-line/60 align-middle transition hover:bg-accent/5" style={d.color ? { background: `color-mix(in srgb, ${d.color} 9%, transparent)` } : undefined}>
        <td className="sticky left-0 z-10 min-w-56 max-w-72 bg-panel py-2 pl-3 pr-3 group-hover:bg-panel" style={{ boxShadow: `inset 4px 0 0 ${d.color ?? STAGE_META[d.stage].color}` }}>
          <Link href={`/negociacoes/${d.id}`} className="block truncate font-semibold hover:text-accent hover:underline" title={d.company}>{d.company}</Link>
          <p className="truncate text-xs text-muted">{[d.city && `${d.city}/${d.uf}`, d.contactName, d.phone && fmtPhone(d.phone)].filter(Boolean).join(" · ") || "Sem dados de contato"}</p>
        </td>
        <td className="px-2 py-2">{editable ? <Select aria-label={`Etapa de ${d.company}`} disabled={pending || !d.sellerId} value={d.stage} onChange={(e) => run(() => setStageAction(d.id, e.target.value as DealStage))} className={`${inputCls} !w-auto !py-1 !text-xs font-semibold`} style={{ borderColor: STAGE_META[d.stage].color }}>{stageList.map((s) => <option key={s} value={s}>{STAGE_META[s].label}</option>)}</Select> : <StageChip stage={d.stage} />}</td>
        <td className="whitespace-nowrap px-2 py-2 text-xs">{d.sellerName ? <b className="font-semibold">{d.sellerId === meId ? "Você" : d.sellerName}</b> : canClaim && editable ? <button type="button" disabled={pending} onClick={() => run(() => claimDealAction(d.id))} className={`${btnPrimary} !px-2.5 !py-1 !text-xs`}><UserPlus size={12} aria-hidden /> Assumir</button> : <span className="text-muted">Sem vendedor</span>}</td>
        <td className="figure whitespace-nowrap px-2 py-2 text-right font-bold">{d.mainCents ? fmtBRL(d.mainCents) : <span className="font-normal text-muted">—</span>}</td>
        <td className="figure whitespace-nowrap px-2 py-2 text-right text-xs text-muted">{editable && d.mainCents ? fmtBRL(Math.round(d.mainCents * ((probs[d.stage] ?? 0) / 100))) : "—"}</td>
        <td className={`figure whitespace-nowrap px-2 py-2 text-right text-xs ${tone}`}>{editable ? (dIn === 0 ? "hoje" : `${dIn} d`) : "—"}</td>
        <td className="figure whitespace-nowrap px-2 py-2 text-xs text-muted">{ago(lastTouch(d))}</td>
        <td className={`whitespace-nowrap px-2 py-2 text-xs ${late ? "font-bold text-danger" : "text-muted"}`} title={d.nextActionNote ?? undefined}>{d.nextActionAt && editable ? <span className="inline-flex items-center gap-1"><CalendarClock size={12} aria-hidden />{fmtDate(d.nextActionAt)}</span> : editable && d.noNext ? <span className="text-warn">Sem próxima ação</span> : "—"}</td>
        <td className="min-w-44 px-2 py-2">{d.alerts.length ? <span className="flex flex-wrap gap-1">{d.alerts.slice(0, 2).map((a) => <AlertChip key={a.kind} a={a} />)}</span> : <span className="text-xs text-muted">{editable ? "Em dia" : d.stage === "perdido" && d.lostReason ? d.lostReason : "—"}</span>}</td>
        <td className="whitespace-nowrap px-2 py-2 pr-3">
          <span className="flex items-center justify-end gap-1">
            {(digits.length >= 10 || d.email) && editable && <ContactMenu d={d} />}
            {editable && d.sellerId && <button type="button" aria-expanded={open} aria-label={`Registrar contato com ${d.company}`} title="Registrar contato" onClick={() => setOpen(!open)} className={`${btnGhost} !min-h-8 !px-2 !py-1`}><StickyNote size={14} aria-hidden /><ChevronDown size={12} aria-hidden className={`transition ${open ? "rotate-180" : ""}`} /></button>}
            <Link href={`/negociacoes/${d.id}`} aria-label={`Abrir negociação de ${d.company}`} title="Abrir negociação" className={`${hasDanger ? btnPrimary : btnGhost} !min-h-8 !px-2 !py-1`}><ExternalLink size={14} aria-hidden /></Link>
          </span>
        </td>
      </tr>
      {open && (
        <tr className="bg-sunk/40"><td colSpan={10} className="card-in px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {KINDS.map(([k, l, Icon]) => <button key={k} type="button" aria-pressed={kinds.includes(k)} onClick={() => setKinds(kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k])} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${kinds.includes(k) ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel text-muted"}`}><Icon size={13} aria-hidden />{l}</button>)}
            <input aria-label="Anotação" className={`${inputCls} !w-auto min-w-48 flex-1`} placeholder="O que foi falado?" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
            <input aria-label="Próximo passo em" type="date" className={`${inputCls} !w-auto`} value={next} onChange={(e) => setNext(e.target.value)} />
            <button type="button" className={btnPrimary} disabled={pending || kinds.length === 0} onClick={send}>Registrar</button>
          </div>
        </td></tr>
      )}
    </Fragment>
  );
}

const COLS: { key: SortKey; label: string; right?: boolean; hint?: string }[] = [
  { key: "company", label: "Cliente" }, { key: "stage", label: "Etapa" }, { key: "seller", label: "Vendedor" },
  { key: "value", label: "Valor", right: true }, { key: "forecast", label: "Previsto", right: true, hint: "Valor × chance de fechar da etapa" },
  { key: "days", label: "Na etapa", right: true, hint: "Dias na etapa atual" }, { key: "touch", label: "Último contato" }, { key: "next", label: "Próximo passo" }, { key: "alerts", label: "Situação" },
];
const STAGE_ORDER: Record<string, number> = { novo: 0, contato: 1, cotacao: 2, negociacao: 3, ganho: 4, perdido: 5 };

/** Planilha: uma linha por negociação, cabeçalho fixo, colunas que ordenam e totais no rodapé. Etapa e contato se editam na própria linha. */
export function DealSheet({ deals, meId, canClaim, probs, staleDays }: { deals: DealWithExtra[]; meId: number; canClaim: boolean; probs: Record<string, number>; staleDays: number }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);
  const rows = useMemo(() => {
    if (!sort) return deals;
    const v = (d: DealWithExtra): number | string => {
      switch (sort.key) {
        case "company": return d.company.toLocaleLowerCase("pt-BR");
        case "stage": return STAGE_ORDER[d.stage];
        case "seller": return (d.sellerName ?? "￿").toLocaleLowerCase("pt-BR");
        case "value": return d.mainCents ?? -1;
        case "forecast": return isOpenDeal(d) ? (d.mainCents ?? 0) * ((probs[d.stage] ?? 0) / 100) : -1;
        case "days": return isOpenDeal(d) ? daysIn(d) : -1;
        case "touch": return new Date(lastTouch(d)).getTime();
        case "next": return d.nextActionAt ? new Date(d.nextActionAt).getTime() : Infinity;
        case "alerts": return d.alerts.reduce((a, x) => a + (x.tone === "danger" ? 10 : x.tone === "warn" ? 3 : 1), 0);
      }
    };
    return [...deals].sort((a, b) => { const x = v(a), y = v(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  }, [deals, sort, probs]);
  if (!deals.length) return <p className={`${panelCls} p-8 text-center text-sm text-muted`}>Nenhuma negociação nesta visão.</p>;
  const open = deals.filter(isOpenDeal);
  const total = open.reduce((a, d) => a + (d.mainCents ?? 0), 0);
  const expected = open.reduce((a, d) => a + Math.round((d.mainCents ?? 0) * ((probs[d.stage] ?? 0) / 100)), 0);
  const click = (key: SortKey) => setSort((s) => (s?.key !== key ? { key, dir: key === "value" || key === "forecast" || key === "days" || key === "alerts" ? -1 : 1 } : s.dir === 1 && (key === "company" || key === "stage" || key === "seller" || key === "next" || key === "touch") ? { key, dir: -1 } : s.dir === -1 && !(key === "company" || key === "stage" || key === "seller" || key === "next" || key === "touch") ? { key, dir: 1 } : null));
  return (
    <div className={`${panelCls} overflow-hidden p-0`}>
      <div className="max-h-[75dvh] overflow-auto">
        <table className="w-full min-w-[68rem] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              {COLS.map((c, i) => {
                const on = sort?.key === c.key; const Icon = !on ? ArrowUpDown : sort!.dir === 1 ? ArrowUp : ArrowDown;
                return (
                  <th key={c.key} scope="col" aria-sort={on ? (sort!.dir === 1 ? "ascending" : "descending") : "none"} title={c.hint} className={`sticky top-0 border-b border-line bg-panel px-2 py-2 font-semibold ${i === 0 ? "left-0 z-30 pl-3" : "z-20"} ${c.right ? "text-right" : ""}`}>
                    <button type="button" onClick={() => click(c.key)} className={`inline-flex items-center gap-1 whitespace-nowrap rounded font-semibold transition hover:text-ink ${on ? "text-accent" : ""}`}>{c.label}<Icon size={11} aria-hidden className={on ? "" : "opacity-50"} /></button>
                  </th>
                );
              })}
              <th scope="col" className="sticky top-0 z-20 border-b border-line bg-panel px-2 py-2 pr-3 text-right font-semibold"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>{rows.map((d) => <Line key={d.id} d={d} meId={meId} canClaim={canClaim} probs={probs} staleDays={staleDays} />)}</tbody>
          <tfoot>
            <tr className="text-xs font-semibold">
              <td className="sticky bottom-0 left-0 z-20 border-t border-line bg-panel py-2 pl-3">{deals.length} {deals.length === 1 ? "negociação" : "negociações"} · {open.length} em aberto</td>
              <td className="sticky bottom-0 z-10 border-t border-line bg-panel" colSpan={2} />
              <td className="figure sticky bottom-0 z-10 whitespace-nowrap border-t border-line bg-panel px-2 py-2 text-right">{fmtBRL(total)}</td>
              <td className="figure sticky bottom-0 z-10 whitespace-nowrap border-t border-line bg-panel px-2 py-2 text-right text-muted">{fmtBRL(expected)}</td>
              <td className="sticky bottom-0 z-10 border-t border-line bg-panel" colSpan={5} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
