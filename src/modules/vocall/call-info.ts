/** Dados da chamada que o VocallAgent devolve em `qualificacao.php` (vistos no HAR de 27/11). Puro: o navegador e o servidor usam. */
export type CallInfo = {
  /** Segundos tocando até atender (ou até desistir, se ninguém atendeu). */
  ringSec: number | null;
  /** Segundos de conversa; 0 = ninguém atendeu. */
  talkSec: number | null;
  /** NORMAL, NO_ANSWER, BUSY… como a central informa. */
  cause: string | null;
  /** Caminho da gravação na central (ex.: 2026-11-27/vc_record_545385.mp3). */
  recording: string | null;
  direction: "realizada" | "recebida" | null;
};

const num = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** `inicio`, `atendimento` e `fim` vêm em segundos (epoch); `atendimento` vazio/0 = não atendeu. */
export function parseCallInfo(j: Record<string, unknown> | null | undefined): CallInfo | null {
  if (!j || typeof j !== "object") return null;
  const ini = num(j.inicio), ans = num(j.atendimento), end = num(j.fim);
  if (!ini && !end && !j.gravacao && !j.motivo_desligamento) return null;
  const cause = typeof j.motivo_desligamento === "string" && /^[A-Z_ ]{2,40}$/i.test(j.motivo_desligamento.trim()) ? j.motivo_desligamento.trim().toUpperCase() : null;
  const rec = typeof j.gravacao === "string" && /^[\w./-]{3,160}$/.test(j.gravacao) && !j.gravacao.includes("..") ? j.gravacao : null;
  const dir = j.direcao === "realizada" || j.direcao === "recebida" ? j.direcao : null;
  const cap = (n: number) => Math.min(Math.max(0, Math.round(n)), 6 * 3600);
  return {
    ringSec: ini && ans && ans >= ini ? cap(ans - ini) : ini && end && !ans && end >= ini ? cap(end - ini) : null,
    talkSec: ans && end && end >= ans ? cap(end - ans) : ini ? 0 : null,
    cause,
    recording: rec,
    direction: dir,
  };
}

const CAUSES: Record<string, string> = { NORMAL: "Desligada normalmente", NO_ANSWER: "Não atendeu", USER_BUSY: "Ocupado", BUSY: "Ocupado", CALL_REJECTED: "Recusada", UNALLOCATED_NUMBER: "Número inexistente", NORMAL_TEMPORARY_FAILURE: "Falha temporária", NO_USER_RESPONSE: "Sem resposta" };
export const causeLabel = (c: string | null | undefined) => (c ? CAUSES[c.replace(/ /g, "_")] ?? c : null);
