import { Ban } from "lucide-react";
import type { AskReq } from "@/components/confirm-dialog";

/** Texto da confirmação ao marcar um telefone ou e-mail como inválido: deixa claro que NADA é excluído. */
export function invalidReq(valor: string, kind: "phone" | "email", onConfirm: () => void): AskReq {
  return {
    title: `Marcar ${kind === "email" ? "o e-mail" : "o número"} como inválido?`, tone: "warn", icon: Ban, label: "Sim, marcar como inválido", onConfirm,
    body: <span className="block space-y-2"><b className="block text-ink">{valor}</b><span className="block">{kind === "email" ? "O e-mail" : "O número"} <b>não será excluído</b> do cadastro: ele só deixa de aparecer nas próximas interações (atendimentos, discador e Dial Burner).</span><span className="block">Dá para desmarcar depois na ficha do lead.</span></span>,
  };
}
