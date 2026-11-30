"use client";

import { WhatsAppIcon } from "@/components/brand-icons";
import { Link2, Mail, Phone } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChatLinkInput } from "@/components/attend-final";
import { setChatLinkAction } from "@/modules/leads/actions";
import { callNumber } from "@/components/call-number";
import { useToast } from "@/components/toast";
import { useVocall } from "@/components/vocall-provider";
import { trackTouch } from "@/lib/touch-bus";
import { chatproUrl, fmtPhone } from "@/lib/format";

type LeadRef = { id: number; eoxUrl: string | null; eoxInfo?: Record<string, string> | null };

/** Um telefone com os dois jeitos de falar: ligar (VocallPhone) e WhatsApp. Cada clique vira um registro e o resultado é perguntado depois. */
export function PhoneActions({ lead, value, label, personId, chat }: { lead: LeadRef; value: string; label: string; personId?: number | null; /** Link do chat já salvo (abre direto a conversa que existe) e o contato dono dele; com isso dá para colar ou trocar o link aqui mesmo */ chat?: { channelId: number; link: string | null } }) {
  const toast = useToast();
  const vocall = useVocall();
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const saveLink = async (v: string) => {
    if (!chat) return;
    const r = await setChatLinkAction(lead.id, chat.channelId, v);
    toast(r.ok ? "ok" : "warn", r.message ?? (r.ok ? (v ? "Link do chat salvo." : "Link do chat removido.") : "Não consegui salvar."));
    if (r.ok) { setEdit(false); router.refresh(); }
  };
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="figure font-medium">{fmtPhone(value)}</span>
      <button type="button" disabled={vocall.configured && vocall.ready === false} onClick={() => void callNumber(value.replace(/\D/g, ""), label, toast, vocall, lead, personId ?? null)} className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 text-xs font-semibold text-accent hover:brightness-110"><Phone size={12} aria-hidden /> Ligar</button>
      <a href={chat?.link || chatproUrl(value)} target="_blank" rel="noreferrer" onClick={() => void trackTouch({ leadId: lead.id, channel: "whatsapp", target: value, label, personId: personId ?? null })} title={chat?.link ? "Abre a conversa que já existe no ChatPro" : undefined} className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 text-xs font-semibold text-ok hover:brightness-110"><WhatsAppIcon size={12} aria-hidden /> WhatsApp</a>
      {chat && <button type="button" aria-expanded={edit} onClick={() => setEdit(!edit)} title={chat.link ? "Trocar ou apagar o link do chat" : "Colar o link de um chat que já existe"} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-muted hover:bg-sunk hover:text-ink"><Link2 size={12} aria-hidden />{chat.link ? "Chat salvo" : "Adicionar link do chat"}</button>}
      {chat && edit && <span className="block w-full"><ChatLinkInput initial={chat.link ?? ""} onSave={(v) => void saveLink(v)} /></span>}
    </span>
  );
}

export function MailAction({ leadId, email, label }: { leadId: number; email: string; label: string }) {
  return (
    <a href={`mailto:${email}`} onClick={() => void trackTouch({ leadId, channel: "email", target: email, label })} className="inline-flex min-w-0 items-center gap-2 hover:text-accent"><Mail size={14} className="shrink-0 text-muted" aria-hidden /><span className="truncate">{email}</span></a>
  );
}
