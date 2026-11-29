"use client";

import { Select } from "@/components/select";
import { invalidReq } from "@/components/invalid-confirm";
import { Ban, Copy, Mail, Phone, Plus, SearchCheck, Trash2, UserRound, Users } from "lucide-react";
import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { StatLine } from "@/components/touch-timeline";
import { useToast } from "@/components/toast";
import { useRun } from "@/components/use-run";
import { btnGhost, inputCls } from "@/components/ui";
import { fmtPhone } from "@/lib/format";
import { addChannelAction, markCheckAction, markWrongAction, removeChannelAction } from "@/modules/leads/actions";
import { captureContactAction } from "@/modules/leads/capture";
import { removePersonAction, setChannelPersonAction, setPersonStatusAction } from "@/modules/leads/edit";
import type { LeadView } from "@/modules/leads/view";

type Ch = LeadView["channels"][number];
const STATUS: Record<string, string> = { saiu: "Não trabalha mais lá", invalido: "Contato inválido" };

/**
 * Contatos e pessoas num lugar só: cada pessoa mostra os seus telefones e e-mails; o que ainda não tem dono fica em "Sem pessoa" e
 * pode ser ligado a alguém. Telefone/e-mail novo entra direto na pessoa (ou solto).
 */
export function LeadContacts({ lead, canEdit }: { lead: LeadView; canEdit: boolean }) {
  const toast = useToast();
  const { run, pending } = useRun();
  const { ask, dialog } = useConfirm(pending);
  const [np, setNp] = useState({ name: "", roleTitle: "", contact: "" });
  const [adding, setAdding] = useState<Record<string, string>>({});
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast("info", `Copiado: ${t}`); } catch { toast("warn", "Não consegui copiar."); } };
  const stats = (c: Ch) => lead.touches.stats.filter((x) => x.target === (c.kind === "phone" ? c.value.replace(/\D/g, "") : c.value.toLowerCase()) && (c.kind === "email") === (x.channel === "email"));
  const solo = lead.channels.filter((c) => c.personId == null || !lead.people.some((p) => p.id === c.personId));

  const row = (c: Ch) => (
    <li key={c.id} className={`flex items-start gap-2 rounded-lg bg-sunk px-3 py-2 text-sm ${c.wrong ? "opacity-60" : ""}`}>
      <span aria-hidden className="mt-0.5 text-muted">{c.kind === "phone" ? <Phone size={14} /> : <Mail size={14} />}</span>
      <span className="min-w-0 flex-1 break-all">
        <span className={c.wrong ? "line-through" : ""}>{c.kind === "phone" ? fmtPhone(c.value) : c.value}</span>{" "}
        {c.check && !c.wrong && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-semibold text-warn">Conferir número</span>}
        {c.wrong && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[11px] font-semibold text-danger">Inválido</span>}
        {c.origin !== "import" && <span className="ml-1 text-xs text-muted">{c.origin}</span>}
        <span className="block">{stats(c).map((x) => <span key={x.channel} className="mr-2"><StatLine stat={x} /></span>)}</span>
      </span>
      <button type="button" aria-label="Copiar" title="Copiar" onClick={() => copy(c.value)}><Copy size={15} /></button>
      {canEdit && <>
        {c.kind === "phone" && !c.wrong && <button type="button" aria-label={c.check ? "Tirar marca de conferir" : "Conferir número"} title={c.check ? "Tirar marca de conferir" : "Conferir número"} className={c.check ? "text-warn" : ""} onClick={() => run(() => markCheckAction(lead.id, c.id, !c.check))}><SearchCheck size={15} /></button>}
        <button type="button" aria-label={c.wrong ? "Desmarcar como inválido" : "Marcar como inválido"} title={c.wrong ? "Desmarcar como inválido" : "Marcar como inválido"} onClick={() => (c.wrong ? run(() => markWrongAction(lead.id, c.id, false)) : ask(invalidReq(c.kind === "phone" ? fmtPhone(c.value) : c.value, c.kind === "phone" ? "phone" : "email", () => run(() => markWrongAction(lead.id, c.id, true), "Marcado como inválido."))))}><Ban size={15} /></button>
        <button type="button" aria-label="Remover" title="Remover" onClick={() => ask({ title: "Remover este contato?", body: `${c.kind === "phone" ? fmtPhone(c.value) : c.value} será removido do cadastro do lead.`, label: "Sim, remover", icon: Trash2, onConfirm: () => run(() => removeChannelAction(lead.id, c.id), "Contato removido.") })}><Trash2 size={15} /></button>
      </>}
    </li>
  );

  /** "(28) 99934-7314" ou "a@b.com" → telefone ou e-mail, ligado à pessoa (ou solto). */
  const addContact = (value: string, personId: number | null, done: () => void) => {
    const v = value.trim();
    if (!v) return;
    if (personId != null) run(() => captureContactAction(lead.id, v.includes("@") ? { personId, email: v } : { personId, phones: [v] }), undefined, done);
    else run(() => addChannelAction(lead.id, v.includes("@") ? "email" : "phone", v), undefined, done);
  };

  return (
    <div className="space-y-4">
      {dialog}
      {lead.people.map((x) => {
        const mine = lead.channels.filter((c) => c.personId === x.id);
        const k = `p${x.id}`;
        return (
          <div key={x.id} className="space-y-1.5 rounded-2xl border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <UserRound size={16} aria-hidden className="text-accent" />
              <span className="min-w-0 flex-1 text-sm font-bold">{x.name}{x.roleTitle ? <span className="font-normal text-muted"> · {x.roleTitle}</span> : null}{x.status !== "ativo" && <span className="ml-2 rounded-full bg-warn/15 px-2 py-0.5 text-xs font-semibold">{STATUS[x.status]}</span>}</span>
              {canEdit && <>
                <Select aria-label={`Situação de ${x.name}`} className="rounded-lg border border-line bg-surface px-2 py-1 text-xs" value={x.status} onChange={(e) => run(() => setPersonStatusAction(lead.id, x.id, e.target.value as "ativo" | "saiu" | "invalido"))}><option value="ativo">Ativo</option><option value="saiu">Não trabalha mais lá</option><option value="invalido">Contato inválido</option></Select>
                <button type="button" aria-label="Remover pessoa" title="Remover pessoa" onClick={() => ask({ title: "Remover esta pessoa?", body: `${x.name} será removida deste lead. Os telefones e e-mails dela continuam no lead, sem pessoa.`, label: "Sim, remover", icon: Trash2, onConfirm: () => run(() => removePersonAction(lead.id, x.id)) })}><Trash2 size={15} /></button>
              </>}
            </div>
            <ul className="space-y-1.5">{mine.map(row)}{mine.length === 0 && <li className="text-xs text-muted">Sem telefone nem e-mail desta pessoa.</li>}</ul>
            {canEdit && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addContact(adding[k] ?? "", x.id, () => setAdding((a) => ({ ...a, [k]: "" }))); }}><input className={inputCls} aria-label={`Novo telefone ou e-mail de ${x.name}`} placeholder="Telefone ou e-mail desta pessoa" value={adding[k] ?? ""} onChange={(e) => setAdding((a) => ({ ...a, [k]: e.target.value }))} /><button type="submit" className={btnGhost} disabled={pending}><Plus size={15} aria-hidden /> Adicionar</button></form>}
          </div>
        );
      })}

      <div className="space-y-1.5 rounded-2xl border border-dashed border-line p-3">
        <p className="flex items-center gap-1.5 text-sm font-bold"><Users size={15} aria-hidden className="text-muted" /> Sem pessoa vinculada</p>
        <ul className="space-y-1.5">
          {solo.map((c) => (
            <div key={c.id} className="space-y-1">
              {row(c)}
              {canEdit && lead.people.length > 0 && <label className="flex items-center gap-2 pl-7 text-xs text-muted">Pertence a<Select aria-label="Ligar a uma pessoa" className="rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink" value="" onChange={(e) => e.target.value && run(() => setChannelPersonAction(lead.id, c.id, Number(e.target.value)))}><option value="">escolher pessoa…</option>{lead.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></label>}
            </div>
          ))}
          {solo.length === 0 && <li className="text-xs text-muted">Todos os contatos já têm dono.</li>}
        </ul>
        {canEdit && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addContact(adding.solo ?? "", null, () => setAdding((a) => ({ ...a, solo: "" }))); }}><input className={inputCls} aria-label="Novo telefone ou e-mail" placeholder="Novo telefone ou e-mail (sem pessoa)" value={adding.solo ?? ""} onChange={(e) => setAdding((a) => ({ ...a, solo: e.target.value }))} /><button type="submit" className={btnGhost} disabled={pending}><Plus size={15} aria-hidden /> Adicionar</button></form>}
      </div>

      {canEdit && (
        <form className="grid gap-2 rounded-2xl bg-sunk/60 p-3 sm:grid-cols-[1fr_1fr_1.4fr_auto]" onSubmit={(e) => { e.preventDefault(); const c = np.contact.trim(); run(() => captureContactAction(lead.id, { name: np.name, roleTitle: np.roleTitle, ...(c.includes("@") ? { email: c } : c ? { phones: [c] } : {}) }), "Pessoa adicionada.", () => setNp({ name: "", roleTitle: "", contact: "" })); }}>
          <input className={inputCls} aria-label="Nome da nova pessoa" placeholder="Nova pessoa: nome" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
          <input className={inputCls} aria-label="Cargo" placeholder="Cargo" value={np.roleTitle} onChange={(e) => setNp({ ...np, roleTitle: e.target.value })} />
          <input className={inputCls} aria-label="Telefone ou e-mail da pessoa" placeholder="Telefone ou e-mail (opcional)" value={np.contact} onChange={(e) => setNp({ ...np, contact: e.target.value })} />
          <button type="submit" className={btnGhost} disabled={pending || !np.name.trim()}><Plus size={15} aria-hidden /> Pessoa</button>
        </form>
      )}
    </div>
  );
}
