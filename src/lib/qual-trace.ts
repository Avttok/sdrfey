import { traceCallAction } from "@/modules/vocall/actions";

const KEY = "sdr_qtrace";
const MAX = 400;

/** Guarda o passo também neste navegador (últimos 400): a exportação de diagnóstico junta isso ao que o servidor sabe. */
function keep(step: string, detail: Record<string, unknown>): void {
  try {
    const cur = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown[];
    cur.push({ t: new Date().toISOString(), step, detail });
    localStorage.setItem(KEY, JSON.stringify(cur.slice(-MAX)));
  } catch { /* sem armazenamento: só o servidor guarda */ }
}

/** Passos guardados neste navegador (mais antigos primeiro). */
export function readLocalTrace(): unknown[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown[]; } catch { return []; }
}

/** Diagnóstico: anota um passo da ligação/qualificação no Registro (Admin) e neste navegador. Não bloqueia nada e ignora erros. */
export function qtrace(step: string, detail: Record<string, unknown> = {}): void {
  keep(step, detail);
  try { void traceCallAction(step, JSON.stringify(detail)).catch(() => null); } catch { /* sem rede */ }
}
