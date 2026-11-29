"use client";

import { Select } from "@/components/select";
import { useEffect, useState } from "react";
import { inputCls } from "@/components/ui";
import { taskLinkOptionsAction, type TaskLinkOptions } from "@/modules/tasks/actions";

export type LinkPick = { personId: string; dealId: string; visitId: string };
export const NO_PICK: LinkPick = { personId: "", dealId: "", visitId: "" };
/** Converte a escolha nos campos que createTaskAction espera. */
export const picksToLinks = (p: LinkPick) => ({ ...(p.personId ? { personId: Number(p.personId) } : {}), ...(p.dealId ? { dealId: Number(p.dealId) } : {}), ...(p.visitId ? { visitId: Number(p.visitId) } : {}) });

/** Escolha de pessoa, negociação e visita do lead (só mostra o que existe). `active` adia a busca até a janela abrir. */
export function TaskLinkPickers({ leadId, value, onChange, active = true }: { leadId: number | null; value: LinkPick; onChange: (v: LinkPick) => void; active?: boolean }) {
  const [opts, setOpts] = useState<{ leadId: number; o: TaskLinkOptions } | null>(null);
  useEffect(() => {
    if (!active || leadId == null || opts?.leadId === leadId) return;
    let live = true;
    void taskLinkOptionsAction(leadId).then((o) => { if (live) setOpts({ leadId, o }); }).catch(() => { if (live) setOpts({ leadId, o: { people: [], deals: [], visits: [] } }); });
    return () => { live = false; };
  }, [active, leadId, opts?.leadId]);
  const o = opts && opts.leadId === leadId ? opts.o : null;
  if (!o || (!o.people.length && !o.deals.length && !o.visits.length)) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {o.people.length > 0 && <label className="block text-sm font-medium">Pessoa<Select className={inputCls} value={value.personId} onChange={(e) => onChange({ ...value, personId: e.target.value })}><option value="">—</option>{o.people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.role ? ` · ${p.role}` : ""}</option>)}</Select></label>}
      {o.deals.length > 0 && <label className="block text-sm font-medium">Negociação<Select className={inputCls} value={value.dealId} onChange={(e) => onChange({ ...value, dealId: e.target.value })}><option value="">—</option>{o.deals.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</Select></label>}
      {o.visits.length > 0 && <label className="block text-sm font-medium">Visita<Select className={inputCls} value={value.visitId} onChange={(e) => onChange({ ...value, visitId: e.target.value })}><option value="">—</option>{o.visits.map((v) => <option key={v.id} value={v.id}>{v.code}{v.date ? ` · ${v.date}` : ""}</option>)}</Select></label>}
    </div>
  );
}
