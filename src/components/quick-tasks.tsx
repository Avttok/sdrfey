"use client";

import { Clock } from "lucide-react";
import { useState } from "react";
import { NO_PICK, picksToLinks, TaskLinkPickers, type LinkPick } from "@/components/task-link-pickers";
import { useToast } from "@/components/toast";
import { dueFromDays, toLocalInput } from "@/config/tasks";
import { createTaskAction } from "@/modules/tasks/actions";

const KINDS = [["ligar", "Ligar"], ["whatsapp", "WhatsApp"], ["email", "E-mail"], ["visita", "Visita"], ["conferir", "Conferir"], ["negociacao", "Negociação"]] as const;
const WHEN = [[1, "amanhã"], [3, "3 dias"], [7, "1 semana"]] as const;

/** Cria uma tarefa para este lead sem sair da ligação: o que fazer e quando. */
export function QuickTasks({ lead, sales, personId = null }: { lead: { id: number; tradeName: string | null; company: string }; sales: boolean; /** Quem está na ligação: a tarefa já sai ligada a essa pessoa. */ personId?: number | null }) {
  const toast = useToast();
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("ligar");
  const [pick, setPick] = useState<LinkPick>(NO_PICK);
  const [made, setMade] = useState<string | null>(null);
  const make = async (days: number, label: string) => {
    const k = KINDS.find((x) => x[0] === kind)![1];
    const r = await createTaskAction({ area: sales ? "vendas" : "sdr", kind, title: `${k}${kind === "ligar" || kind === "whatsapp" || kind === "email" ? " de novo" : ""}: ${lead.tradeName ?? lead.company}`, due: toLocalInput(dueFromDays(days)), leadId: lead.id, ...(personId ? { personId } : {}), ...picksToLinks({ ...pick, personId: pick.personId || "" }) }).catch(() => ({ ok: false }));
    if (r.ok) { setMade(`${k} ${label}`); toast("ok", "Tarefa criada."); } else toast("bad", "Não consegui criar a tarefa.");
  };
  return (
    <div className="space-y-2 rounded-2xl border border-line p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Clock size={13} aria-hidden /> Criar tarefa para este lead</p>
      <div className="flex flex-wrap gap-1.5">{KINDS.map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-9 rounded-xl px-3 text-xs font-semibold ${kind === k ? "bg-accent text-on-accent" : "bg-sunk hover:bg-accent/10"}`}>{l}</button>)}</div>
      <div className="flex flex-wrap gap-1.5">{WHEN.map(([d, l]) => <button key={d} type="button" onClick={() => void make(d, l)} className="min-h-9 rounded-xl bg-sunk px-3 text-xs font-semibold hover:bg-accent/10">{l}</button>)}</div>
      <TaskLinkPickers leadId={lead.id} value={pick} onChange={setPick} />
      {made && <p className="text-xs text-ok">Tarefa criada: {made}.</p>}
    </div>
  );
}
