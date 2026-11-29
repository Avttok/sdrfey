"use client";

import { Lightbulb, NotebookPen, X } from "lucide-react";
import { useState } from "react";
import { TaskForLead } from "@/components/task-for-lead";
import { btnGhost } from "@/components/ui";
import type { TaskKind } from "@/config/tasks";

type Sug = { text: string; kind: TaskKind; days: number; label: string; fact?: boolean };

/** O que vale sugerir depois do resultado de um contato (sem roteiro). Nada é criado sozinho: a pessoa confirma na janela. */
export function suggestionFor(channel: "call" | "whatsapp" | "email", outcome: string): Sug | null {
  if (channel === "call") {
    if (outcome === "atendeu" || outcome === "recado") return { text: "Combinou algo com o lead?", kind: "ligar", days: 1, label: "Criar tarefa", fact: true };
    if (["nao_atendeu", "caixa_postal", "ocupado", "ura"].includes(outcome)) return { text: "Quer tentar de novo mais tarde?", kind: "ligar", days: 1, label: "Agendar nova ligação" };
    return null;
  }
  if (channel === "whatsapp") {
    if (outcome === "respondeu") return { text: "O lead respondeu. Combinou um próximo passo?", kind: "whatsapp", days: 1, label: "Criar tarefa", fact: true };
    if (outcome === "recebida" || outcome === "ignorada") return { text: "Sem resposta por enquanto. Cobrar de novo?", kind: "whatsapp", days: 2, label: "Agendar novo WhatsApp" };
    return null;
  }
  if (outcome === "respondeu") return { text: "O lead respondeu. Combinou um próximo passo?", kind: "email", days: 1, label: "Criar tarefa", fact: true };
  if (outcome === "recebido" || outcome === "ignorado") return { text: "Sem resposta por enquanto. Cobrar de novo?", kind: "email", days: 3, label: "Agendar novo e-mail" };
  return null;
}

/** Faixa que aparece depois que o resultado é marcado: sugere uma tarefa (e registrar o que descobriu) e deixa a pessoa decidir. */
export function PostCallHint({ lead, sales, last, onFacts }: { lead: { id: number; name: string }; sales: boolean; last: { id: string; channel: "call" | "whatsapp" | "email"; outcome: string; retried?: boolean } | null; onFacts?: () => void }) {
  const [gone, setGone] = useState<string[]>([]);
  if (!last || gone.includes(last.id)) return null;
  const s = suggestionFor(last.channel, last.outcome);
  if (!s || (last.retried && !s.fact)) return null; // já escolheu "tentar de novo" no menu de resultado
  const hide = () => setGone((g) => [...g, last.id]);
  return (
    <div role="status" className="card-in flex flex-wrap items-center gap-2 rounded-2xl border border-accent/30 bg-accent/8 p-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-grad-soft text-accent"><Lightbulb size={16} aria-hidden /></span>
      <p className="min-w-0 flex-1 text-sm font-medium">{s.text}</p>
      <TaskForLead lead={lead} area={sales ? "vendas" : "sdr"} kind={s.kind} days={s.days} label={s.label} className={`${btnGhost} !min-h-9 !px-3 !py-1.5 !text-sm`} onDone={hide} />
      {s.fact && onFacts && <button type="button" className={`${btnGhost} !min-h-9 !px-3 !py-1.5 !text-sm`} onClick={() => { onFacts(); hide(); }}><NotebookPen size={15} aria-hidden /> Registrar um dado</button>}
      <button type="button" aria-label="Dispensar sugestão" title="Agora não" className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-sunk hover:text-ink" onClick={hide}><X size={16} aria-hidden /></button>
    </div>
  );
}
