"use client";

import { Select } from "@/components/select";
import { AlarmClock, CalendarClock, Check, ChevronDown, ExternalLink, Link2, ListChecks, Phone, Plus, RotateCcw, Trash2, UserRound, X } from "lucide-react";
import { RoteiroLink } from "@/components/roteiro-link";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { TASK_KEYS, TASK_KINDS, dueBucket, dueFromDays, fromLocalInput, toLocalInput, type TaskArea, type TaskKind } from "@/config/tasks";
import { fmtPhone } from "@/lib/format";
import { searchTaskLeadsAction, createTaskAction, deleteTaskAction, snoozeTaskAction, updateTaskAction } from "@/modules/tasks/actions";
import type { TaskLeadHit } from "@/modules/tasks/actions";
import { NO_PICK, picksToLinks, TaskLinkPickers, type LinkPick } from "@/components/task-link-pickers";
import type { TaskRow } from "@/modules/tasks/queries";
import { btnGhost, btnPrimary, inputCls, panelCls } from "@/components/ui";
import { useConfirm } from "@/components/confirm-dialog";
import { Pill } from "@/components/filter-ui";
import { Block, Modal } from "@/components/modal";
import { Mark, Tile, glass } from "@/components/theme-kit";
import { useToast } from "./toast";
import { DueChip, KindBadge, TASK_HEX, TASK_ICON } from "./task-ui";

type Bucket = ReturnType<typeof dueBucket>;
const GROUPS: { k: Bucket; label: string; hex: string }[] = [
  { k: "atrasada", label: "Atrasadas", hex: "#ef4444" },
  { k: "hoje", label: "Hoje", hex: "#f59e0b" },
  { k: "amanha", label: "Amanhã", hex: "#0ea5e9" },
  { k: "semana", label: "Esta semana", hex: "#8b5cf6" },
  { k: "depois", label: "Mais pra frente", hex: "#64748b" },
  { k: "sem_data", label: "Sem data", hex: "#94a3b8" },
];

/** O quadro de tarefas: atrasadas, hoje, próximas e concluídas. Concluir, adiar, remover e criar à mão. */
export function TaskBoard({ area, open, done, people, viewing, meId, otherName }: { area: TaskArea; open: TaskRow[]; done: TaskRow[]; people: { id: number; name: string }[]; viewing: number; meId: number; otherName: string | null }) {
  const router = useRouter(); const toast = useToast();
  const [openRows, setOpen] = useState(open); const [doneRows, setDone] = useState(done);
  const [kind, setKind] = useState<TaskKind | "todas">("todas");
  const [bucket, setBucket] = useState<Bucket | "todas">("todas");
  const [pending, start] = useTransition();
  const mine = viewing === meId;
  // volta a copiar quando o servidor manda dados novos
  const [seen, setSeen] = useState({ open, done });
  if (seen.open !== open || seen.done !== done) { setSeen({ open, done }); setOpen(open); setDone(done); }

  const now = new Date();
  const rows = useMemo(() => openRows.filter((t) => (kind === "todas" || t.kind === kind) && (bucket === "todas" || dueBucket(t.dueAt, now) === bucket)), [openRows, kind, bucket]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = (b: Bucket) => openRows.filter((t) => dueBucket(t.dueAt, now) === b).length;
  const kindsUsed = TASK_KEYS.filter((k) => openRows.some((t) => t.kind === k));

  const finish = (t: TaskRow) => { setOpen((l) => l.filter((x) => x.id !== t.id)); setDone((l) => [{ ...t, doneAt: new Date().toISOString() }, ...l]); start(async () => { const r = await updateTaskAction(t.id, { done: true }); if (!r.ok) { toast("bad", r.message ?? "Não consegui concluir."); router.refresh(); } }); };
  const reopen = (t: TaskRow) => { setDone((l) => l.filter((x) => x.id !== t.id)); setOpen((l) => [...l, { ...t, doneAt: null }]); start(async () => { await updateTaskAction(t.id, { done: false }); router.refresh(); }); };
  const remove = (t: TaskRow) => { setOpen((l) => l.filter((x) => x.id !== t.id)); setDone((l) => l.filter((x) => x.id !== t.id)); start(async () => { await deleteTaskAction(t.id); toast("ok", "Tarefa removida."); }); };
  const snooze = (t: TaskRow, days: number) => { setOpen((l) => l.map((x) => (x.id === t.id ? { ...x, dueAt: dueFromDays(days).toISOString() } : x))); start(async () => { await snoozeTaskAction(t.id, days); router.refresh(); }); };
  const setDue = (t: TaskRow, v: string) => { const d = fromLocalInput(v); if (!d) return; setOpen((l) => l.map((x) => (x.id === t.id ? { ...x, dueAt: d.toISOString() } : x))); start(async () => { await updateTaskAction(t.id, { due: v }); router.refresh(); }); };

  return (
    <div className="space-y-4">
      {people.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-sm"><UserRound size={16} aria-hidden className="text-muted" /> <span className="font-medium">Tarefas de</span>
          <Select className={`${inputCls} !w-auto`} value={viewing} onChange={(e) => router.push(`?u=${e.target.value}`)}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.id === meId ? `${p.name} (você)` : p.name}</option>)}
          </Select>
        </label>
      )}
      {otherName && <p className="rounded-xl bg-sunk px-3 py-2 text-sm text-muted">Você está vendo as tarefas de <b className="text-ink">{otherName}</b>. Só quem criou consegue concluir ou mudar.</p>}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-panel p-3">
        {mine && <button type="button" className={`${btnPrimary} !min-h-9 !px-3 !py-1.5 !text-sm`} onClick={() => window.dispatchEvent(new Event("task:new"))}><Plus size={15} aria-hidden /> Nova tarefa</button>}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-muted">Prazo</span>
          <Pill on={bucket === "todas"} onClick={() => setBucket("todas")} count={openRows.length}>Todas</Pill>
          {GROUPS.map((g) => { const n = count(g.k); return n || bucket === g.k ? <Pill key={g.k} on={bucket === g.k} onClick={() => setBucket(bucket === g.k ? "todas" : g.k)} color={g.hex} count={n}>{g.label}</Pill> : null; })}
        </div>
        {kindsUsed.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-muted">Tipo</span>
            {(["todas", ...kindsUsed] as const).map((k) => <Pill key={k} on={kind === k} onClick={() => setKind(k)} color={k === "todas" ? undefined : TASK_HEX[k]}>{k === "todas" ? "Todos" : TASK_KINDS[k].short}</Pill>)}
          </div>
        )}
      </div>
      {mine && <NewTask area={area} />}

      {openRows.length === 0 && (
        <div className="relative grid place-items-center gap-2 overflow-hidden rounded-3xl border-[1.5px] px-6 py-12 text-center" style={glass("#f59e0b", 12, 3)}>
          <Mark icon={ListChecks} hex="#f59e0b" size={160} />
          <span className="relative"><Tile icon={ListChecks} hex="#f59e0b" size="lg" /></span>
          <p className="relative text-lg font-bold">Nenhuma tarefa em aberto</p>
          <p className="relative max-w-md text-sm text-muted">Crie uma em “Nova tarefa”, no atendimento ou na ficha do lead. Quando uma ligação com roteiro terminar com “ligar de novo” ou “enviar a cotação”, a tarefa também aparece aqui.</p>
        </div>
      )}

      {GROUPS.map((g) => {
        const list = rows.filter((t) => dueBucket(t.dueAt, now) === g.k);
        if (!list.length) return null;
        return (
          <section key={g.k} className="space-y-2" aria-label={g.label}>
            <h2 className="flex items-center gap-2.5 text-sm font-bold uppercase tracking-wider" style={{ color: g.hex }}><span className="h-5 w-1.5 rounded-full" style={{ background: g.hex }} /> {g.label} <span className="figure rounded-full px-2 py-0.5 text-xs" style={{ background: `color-mix(in srgb, ${g.hex} 16%, transparent)` }}>{list.length}</span></h2>
            <ul className="space-y-2">
              {list.map((t) => <TaskCard key={t.id} t={t} mine={mine} pending={pending} onDone={() => finish(t)} onRemove={() => remove(t)} onSnooze={(d) => snooze(t, d)} onDue={(v) => setDue(t, v)} />)}
            </ul>
          </section>
        );
      })}

      {doneRows.length > 0 && <DoneList rows={doneRows} mine={mine} onReopen={reopen} onRemove={remove} />}
    </div>
  );
}

function leadLine(t: TaskRow) {
  if (!t.lead) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted">
      <Link href={`/leads/${t.lead.id}`} className="inline-flex items-center gap-1 font-semibold text-ink underline-offset-2 hover:text-accent hover:underline">{t.lead.name}<ExternalLink size={12} aria-hidden /></Link>
      <RoteiroLink leadId={t.lead.id} area={t.area} compact />
      {t.lead.city && <span>{t.lead.city}</span>}
      {t.lead.contact && <span>· {t.lead.contact}</span>}
      {t.links.person && <span className="inline-flex items-center gap-1"><UserRound size={12} aria-hidden />{t.links.person.name}</span>}
      {t.links.dealId && <Link href={`/negociacoes/${t.links.dealId}`} className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 text-xs font-semibold text-accent hover:underline">Negociação{t.links.quote ? ` · cotação ${t.links.quote.number ?? t.links.quote.id}` : ""}</Link>}
      {t.links.visit && <Link href={`/leads/${t.lead.id}`} className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 text-xs font-semibold text-accent hover:underline">Visita {t.links.visit.code}</Link>}
      {t.lead.phone && t.kind === "ligar" && <a href={`tel:+55${t.lead.phone}`} className="inline-flex items-center gap-1 font-semibold text-accent"><Phone size={12} aria-hidden />{fmtPhone(t.lead.phone)}</a>}
    </p>
  );
}

function TaskCard({ t, mine, pending, onDone, onRemove, onSnooze, onDue }: { t: TaskRow; mine: boolean; pending: boolean; onDone: () => void; onRemove: () => void; onSnooze: (d: number) => void; onDue: (v: string) => void }) {
  const [menu, setMenu] = useState(false); const { ask, dialog } = useConfirm();
  const late = dueBucket(t.dueAt) === "atrasada";
  return (
    <li className="card-in group relative overflow-hidden rounded-2xl border-[1.5px] p-3.5 shadow-[0_8px_24px_-18px_rgb(0_0_0/0.4)] transition hover:-translate-y-0.5 hover:shadow-lg" style={glass(late ? "#ef4444" : TASK_HEX[t.kind], 9, 2)}>
      <Mark icon={TASK_ICON[t.kind]} hex={TASK_HEX[t.kind]} size={96} className="opacity-[.07]" />
      <div className="relative flex items-start gap-3">
        {mine ? <button type="button" onClick={onDone} disabled={pending} aria-label={`Concluir: ${t.title}`} title="Concluir" className="group mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border-2 border-line text-transparent transition hover:border-ok hover:bg-ok/10 hover:text-ok active:scale-90"><Check size={18} aria-hidden /></button> : <KindBadge kind={t.kind} />}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2"><p className="font-semibold leading-snug">{t.title}</p><DueChip due={t.dueAt} />{t.fromScript && <span className="rounded-full bg-sunk px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">do script</span>}</div>
          {leadLine(t)}
          {t.note && <p className="text-sm text-muted">{t.note}</p>}
        </div>
        {mine && <KindBadge kind={t.kind} />}
      </div>
      {mine && (
        <div className="relative mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2.5 pl-12">
          <button type="button" className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold transition hover:bg-sunk" aria-expanded={menu} onClick={() => setMenu(!menu)}><AlarmClock size={14} aria-hidden /> Adiar <ChevronDown size={12} aria-hidden className={menu ? "rotate-180" : ""} /></button>
          {menu && <>
            <button type="button" className="rounded-lg bg-sunk px-2.5 py-1.5 text-xs font-semibold hover:brightness-95" onClick={() => { onSnooze(1); setMenu(false); }}>Amanhã</button>
            <button type="button" className="rounded-lg bg-sunk px-2.5 py-1.5 text-xs font-semibold hover:brightness-95" onClick={() => { onSnooze(2); setMenu(false); }}>Em 2 dias</button>
            <button type="button" className="rounded-lg bg-sunk px-2.5 py-1.5 text-xs font-semibold hover:brightness-95" onClick={() => { onSnooze(7); setMenu(false); }}>Em 1 semana</button>
            <label className="flex items-center gap-1 text-xs text-muted"><CalendarClock size={14} aria-hidden /><span className="sr-only">Escolher data e hora</span><input type="datetime-local" className={`${inputCls} !min-h-8 !w-auto !py-0.5 !text-xs`} defaultValue={toLocalInput(t.dueAt)} onChange={(e) => onDue(e.target.value)} /></label>
          </>}
          <span className="flex-1" />
          <button type="button" aria-label={`Remover a tarefa ${t.title}`} title="Remover" className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger" onClick={() => ask({ title: "Remover tarefa?", body: t.title, label: "Sim, remover", icon: Trash2, onConfirm: onRemove })}><Trash2 size={15} aria-hidden /></button>
        </div>
      )}
      {dialog}
    </li>
  );
}

function DoneList({ rows, mine, onReopen, onRemove }: { rows: TaskRow[]; mine: boolean; onReopen: (t: TaskRow) => void; onRemove: (t: TaskRow) => void }) {
  const [show, setShow] = useState(false);
  return (
    <section className="space-y-2" aria-label="Concluídas">
      <button type="button" aria-expanded={show} onClick={() => setShow(!show)} className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-ok"><Check size={15} aria-hidden /> Concluídas nos últimos 7 dias <span className="figure rounded-full bg-sunk px-2 py-0.5 text-xs text-muted">{rows.length}</span><ChevronDown size={14} aria-hidden className={show ? "rotate-180" : ""} /></button>
      {show && <ul className="space-y-1.5">
        {rows.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line/60 bg-sunk/40 px-3 py-2 text-sm">
            <Check size={15} aria-hidden className="shrink-0 text-ok" />
            <span className="min-w-0 flex-1 text-muted line-through decoration-muted/50">{t.title}{t.lead ? ` · ${t.lead.name}` : ""}</span>
            {mine && <><button type="button" className={`${btnGhost} !min-h-8 !px-2.5 !py-1 !text-xs`} onClick={() => onReopen(t)}><RotateCcw size={13} aria-hidden /> Reabrir</button>
              <button type="button" aria-label={`Remover ${t.title}`} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger" onClick={() => onRemove(t)}><Trash2 size={14} aria-hidden /></button></>}
          </li>
        ))}
      </ul>}
    </section>
  );
}

function NewTask({ area }: { area: TaskArea }) {
  const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [title, setTitle] = useState(""); const [kind, setKind] = useState<TaskKind>("ligar"); const [due, setDue] = useState(toLocalInput(dueFromDays(1)));
  const [pick, setPick] = useState<LinkPick>(NO_PICK); const [lead, setLead] = useState<TaskLeadHit | null>(null); const [q, setQ] = useState(""); const [hits, setHits] = useState<TaskLeadHit[]>([]);
  useEffect(() => { const o = () => setOpen(true); window.addEventListener("task:new", o); return () => window.removeEventListener("task:new", o); }, []);
  useEffect(() => { if (lead || q.trim().length < 2) { setHits([]); return; } const t = setTimeout(() => { void searchTaskLeadsAction(q).then(setHits).catch(() => setHits([])); }, 250); return () => clearTimeout(t); }, [q, lead]);
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    const r = await createTaskAction({ area, kind, title, due: due || null, leadId: lead?.id ?? null, ...picksToLinks(pick) });
    if (!r.ok) { toast("bad", r.message ?? "Não consegui criar."); return; }
    toast("ok", "Tarefa criada."); setTitle(""); setLead(null); setQ(""); setPick(NO_PICK); setOpen(false); router.refresh();
  });
  if (!open) return null;
  const WHEN = [[0, "Hoje"], [1, "Amanhã"], [3, "3 dias"], [7, "1 semana"]] as const;
  return (
    <Modal onClose={() => setOpen(false)} locked={pending} size="md" icon={ListChecks} title="Nova tarefa" subtitle="O que precisa ser feito, quando e com quem"
      footer={<><span className="flex-1" /><button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancelar</button><button type="button" className={btnPrimary} disabled={pending || title.trim().length < 2} onClick={save}>Criar tarefa</button></>}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 2) save(); }}>
        <Block title="O que fazer" icon={ListChecks}>
          <div className="flex flex-wrap gap-1.5">{TASK_KEYS.map((k) => <Pill key={k} on={kind === k} onClick={() => setKind(k)} color={TASK_HEX[k]}>{TASK_KINDS[k].label}</Pill>)}</div>
          <input className={`${inputCls} mt-3`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Ligar para a Rondo e confirmar o pedido" maxLength={120} autoFocus aria-label="O que fazer" />
        </Block>
        <Block title="Quando" icon={CalendarClock}>
          <div className="flex flex-wrap items-center gap-1.5">{WHEN.map(([d, l]) => <button key={d} type="button" onClick={() => setDue(toLocalInput(dueFromDays(d)))} className="min-h-9 rounded-xl bg-sunk px-3 text-xs font-semibold hover:bg-accent/10">{l}</button>)}<input type="datetime-local" className={`${inputCls} !w-auto`} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Data e hora" /></div>
        </Block>
        <Block title="Ligar a um lead (opcional)" icon={Link2}>
          {lead ? <div className={`${inputCls} flex items-center justify-between gap-2`}><span className="truncate">{lead.name}{lead.city ? ` · ${lead.city}/${lead.uf}` : ""}</span><button type="button" aria-label="Tirar o lead" className="text-muted hover:text-danger" onClick={() => { setLead(null); setQ(""); setPick(NO_PICK); }}><X size={16} aria-hidden /></button></div>
            : <input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, CNPJ ou telefone" aria-label="Buscar lead" />}
          {hits.length > 0 && <ul className="mt-1 max-h-48 overflow-y-auto rounded-xl bg-sunk p-1">{hits.map((h) => <li key={h.id}><button type="button" className="block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-accent/10" onClick={() => { setLead(h); setPick(NO_PICK); setHits([]); if (!title.trim()) setTitle(`${TASK_KINDS[kind].short}: ${h.name}`); }}>{h.name}{h.city ? ` · ${h.city}/${h.uf}` : ""}</button></li>)}</ul>}
          {lead && <div className="mt-3"><TaskLinkPickers leadId={lead.id} value={pick} onChange={setPick} /></div>}
        </Block>
      </form>
    </Modal>
  );
}
