"use client";

import { CalendarClock, ListChecks, ListPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { Block, Modal } from "@/components/modal";
import { Pill } from "@/components/filter-ui";
import { TASK_HEX } from "@/components/task-ui";
import { useToast } from "@/components/toast";
import { btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { TASK_KEYS, TASK_KINDS, dueFromDays, toLocalInput, type TaskArea, type TaskKind } from "@/config/tasks";
import { NO_PICK, picksToLinks, TaskLinkPickers, type LinkPick } from "@/components/task-link-pickers";
import { createTaskAction } from "@/modules/tasks/actions";

const WHEN = [[0, "Hoje"], [1, "Amanhã"], [3, "3 dias"], [7, "1 semana"]] as const;

/**
 * Botão "Criar tarefa" para qualquer tela que mostre um lead (ficha, negociação, Dial Burner…).
 * Abre uma janela pequena: tipo, o que fazer e quando. `onDone` avisa a tela (para atualizar listas).
 */
export function TaskForLead({ lead, area, kind: kind0 = "ligar", days = 1, title: title0, note, links, label = "Criar tarefa", className = btnGhost, onDone }: { lead: { id: number; name: string }; area: TaskArea; kind?: TaskKind; /** Prazo sugerido, em dias (a pessoa muda se quiser). */ days?: number; title?: string; note?: string; links?: { dealId?: number; quoteId?: number; visitId?: number; personId?: number; touchId?: number }; label?: string; className?: string; onDone?: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<TaskKind>(kind0);
  const [title, setTitle] = useState(title0 ?? "");
  const [due, setDue] = useState(toLocalInput(dueFromDays(days)));
  const [pending, run] = useTransition();
  const [pick, setPick] = useState<LinkPick>({ ...NO_PICK, dealId: links?.dealId ? String(links.dealId) : "" });
  const shown = title || `${TASK_KINDS[kind].short}: ${lead.name}`;
  const save = () => run(async () => {
    const r = await createTaskAction({ area, kind, title: title.trim() || shown, due: due || null, leadId: lead.id, note: note ?? null, ...(links ?? {}), ...picksToLinks(pick) }).catch(() => ({ ok: false, message: "Não consegui criar a tarefa." }));
    if (!r.ok) { toast("bad", r.message ?? "Não consegui criar a tarefa."); return; }
    toast("ok", "Tarefa criada."); setOpen(false); setTitle(title0 ?? ""); onDone?.();
  });
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><ListPlus size={16} aria-hidden /> {label}</button>
      {open && (
        <Modal onClose={() => setOpen(false)} locked={pending} size="md" icon={ListChecks} title="Nova tarefa" subtitle={lead.name}
          footer={<><span className="flex-1" /><button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancelar</button><button type="button" className={btnPrimary} disabled={pending} onClick={save}>Criar tarefa</button></>}>
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <Block title="O que fazer" icon={ListChecks}>
              <div className="flex flex-wrap gap-1.5">{TASK_KEYS.map((k) => <Pill key={k} on={kind === k} onClick={() => setKind(k)} color={TASK_HEX[k]}>{TASK_KINDS[k].label}</Pill>)}</div>
              <input className={`${inputCls} mt-3`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={shown} maxLength={120} aria-label="O que fazer" />
            </Block>
            <TaskLinkPickers leadId={lead.id} value={pick} onChange={setPick} active={open} />
            <Block title="Quando" icon={CalendarClock}>
              <div className="flex flex-wrap items-center gap-1.5">{WHEN.map(([d, l]) => <button key={d} type="button" onClick={() => setDue(toLocalInput(dueFromDays(d)))} className="min-h-9 rounded-xl bg-sunk px-3 text-xs font-semibold hover:bg-accent/10">{l}</button>)}<input type="datetime-local" className={`${inputCls} !w-auto`} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Data e hora" /></div>
            </Block>
          </form>
        </Modal>
      )}
    </>
  );
}
