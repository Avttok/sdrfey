"use client";

import { Clock } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { dueFromDays, toLocalInput } from "@/config/tasks";
import { createTaskAction } from "@/modules/tasks/actions";

const KINDS = [["ligar", "Ligar"], ["whatsapp", "WhatsApp"], ["email", "E-mail"]] as const;
const WHEN = [[1, "amanhã"], [3, "3 dias"], [7, "1 semana"]] as const;

/** Cria uma tarefa para este lead sem sair da ligação: o que fazer e quando. */
export function QuickTasks({ lead, sales }: { lead: { id: number; tradeName: string | null; company: string }; sales: boolean }) {
  const toast = useToast();
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("ligar");
  const [made, setMade] = useState<string | null>(null);
  const make = async (days: number, label: string) => {
    const k = KINDS.find((x) => x[0] === kind)![1];
    const r = await createTaskAction({ area: sales ? "vendas" : "sdr", kind, title: `${k} de novo: ${lead.tradeName ?? lead.company}`, due: toLocalInput(dueFromDays(days)), leadId: lead.id }).catch(() => ({ ok: false }));
    if (r.ok) { setMade(`${k} ${label}`); toast("ok", "Tarefa criada."); } else toast("bad", "Não consegui criar a tarefa.");
  };
  return (
    <div className="space-y-2 rounded-2xl border border-line p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Clock size={13} aria-hidden /> Criar tarefa para este lead</p>
      <div className="flex flex-wrap gap-1.5">{KINDS.map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-9 rounded-xl px-3 text-xs font-semibold ${kind === k ? "bg-accent text-on-accent" : "bg-sunk hover:bg-accent/10"}`}>{l}</button>)}</div>
      <div className="flex flex-wrap gap-1.5">{WHEN.map(([d, l]) => <button key={d} type="button" onClick={() => void make(d, l)} className="min-h-9 rounded-xl bg-sunk px-3 text-xs font-semibold hover:bg-accent/10">{l}</button>)}</div>
      {made && <p className="text-xs text-ok">Tarefa criada: {made}.</p>}
    </div>
  );
}
