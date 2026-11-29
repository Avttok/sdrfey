"use client";

import { ListPlus, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Portal } from "@/components/portal";
import { useToast } from "@/components/toast";
import { btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { TASK_KEYS, TASK_KINDS, dueFromDays, toLocalInput, type TaskArea, type TaskKind } from "@/config/tasks";
import { createTaskAction, taskLinkOptionsAction, type TaskLinkOptions } from "@/modules/tasks/actions";

const WHEN = [[0, "Hoje"], [1, "Amanhã"], [3, "3 dias"], [7, "1 semana"]] as const;

/**
 * Botão "Criar tarefa" para qualquer tela que mostre um lead (ficha, negociação, Dial Burner…).
 * Abre uma janela pequena: tipo, o que fazer e quando. `onDone` avisa a tela (para atualizar listas).
 */
export function TaskForLead({ lead, area, kind: kind0 = "ligar", title: title0, note, links, label = "Criar tarefa", className = btnGhost, onDone }: { lead: { id: number; name: string }; area: TaskArea; kind?: TaskKind; title?: string; note?: string; links?: { dealId?: number; quoteId?: number; visitId?: number; personId?: number; touchId?: number }; label?: string; className?: string; onDone?: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<TaskKind>(kind0);
  const [title, setTitle] = useState(title0 ?? "");
  const [due, setDue] = useState(toLocalInput(dueFromDays(1)));
  const [pending, run] = useTransition();
  const [opts, setOpts] = useState<TaskLinkOptions | null>(null);
  const [pick, setPick] = useState<{ personId: string; dealId: string; visitId: string }>({ personId: "", dealId: links?.dealId ? String(links.dealId) : "", visitId: "" });
  useEffect(() => { if (open && !opts) void taskLinkOptionsAction(lead.id).then(setOpts).catch(() => setOpts({ people: [], deals: [], visits: [] })); }, [open, opts, lead.id]);
  const shown = title || `${TASK_KINDS[kind].short}: ${lead.name}`;
  const save = () => run(async () => {
    const r = await createTaskAction({ area, kind, title: title.trim() || shown, due: due || null, leadId: lead.id, note: note ?? null, ...(links ?? {}), ...(pick.personId ? { personId: Number(pick.personId) } : {}), ...(pick.dealId ? { dealId: Number(pick.dealId) } : {}), ...(pick.visitId ? { visitId: Number(pick.visitId) } : {}) }).catch(() => ({ ok: false, message: "Não consegui criar a tarefa." }));
    if (!r.ok) { toast("bad", r.message ?? "Não consegui criar a tarefa."); return; }
    toast("ok", "Tarefa criada."); setOpen(false); setTitle(title0 ?? ""); onDone?.();
  });
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><ListPlus size={16} aria-hidden /> {label}</button>
      {open && (
        <Portal>
          <div className="fixed inset-0 z-[80] grid place-items-center bg-black/45 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
            <form role="dialog" aria-label="Criar tarefa" className="card-in w-full max-w-md space-y-3 rounded-3xl bg-panel p-5 shadow-2xl ring-1 ring-line" onSubmit={(e) => { e.preventDefault(); save(); }}>
              <div className="flex items-start justify-between gap-3"><div><p className="display text-lg leading-tight">Nova tarefa</p><p className="text-sm text-muted">{lead.name}</p></div><button type="button" aria-label="Fechar" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-sunk"><X size={18} aria-hidden /></button></div>
              <label className="block text-sm font-medium">Tipo<select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as TaskKind)}>{TASK_KEYS.map((k) => <option key={k} value={k}>{TASK_KINDS[k].label}</option>)}</select></label>
              <label className="block text-sm font-medium">O que fazer<input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={shown} maxLength={120} /></label>
              {opts && (opts.people.length > 0 || opts.deals.length > 0 || opts.visits.length > 0) && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {opts.people.length > 0 && <label className="block text-sm font-medium">Pessoa<select className={inputCls} value={pick.personId} onChange={(e) => setPick({ ...pick, personId: e.target.value })}><option value="">—</option>{opts.people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.role ? ` · ${p.role}` : ""}</option>)}</select></label>}
                  {opts.deals.length > 0 && <label className="block text-sm font-medium">Negociação<select className={inputCls} value={pick.dealId} onChange={(e) => setPick({ ...pick, dealId: e.target.value })}><option value="">—</option>{opts.deals.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>}
                  {opts.visits.length > 0 && <label className="block text-sm font-medium">Visita<select className={inputCls} value={pick.visitId} onChange={(e) => setPick({ ...pick, visitId: e.target.value })}><option value="">—</option>{opts.visits.map((v) => <option key={v.id} value={v.id}>{v.code}{v.date ? ` · ${v.date}` : ""}</option>)}</select></label>}
                </div>
              )}
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Quando</p>
                <div className="flex flex-wrap gap-1.5">{WHEN.map(([d, l]) => <button key={d} type="button" onClick={() => setDue(toLocalInput(dueFromDays(d)))} className="min-h-9 rounded-xl bg-sunk px-3 text-xs font-semibold hover:bg-accent/10">{l}</button>)}</div>
                <input type="datetime-local" className={inputCls} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Data e hora" />
              </div>
              <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancelar</button><button type="submit" className={btnPrimary} disabled={pending}>Criar tarefa</button></div>
            </form>
          </div>
        </Portal>
      )}
    </>
  );
}
