import { traceCallAction } from "@/modules/vocall/actions";

/** Diagnóstico: anota um passo da ligação/qualificação no Registro (Admin). Não bloqueia nada e ignora erros. */
export function qtrace(step: string, detail: Record<string, unknown> = {}): void {
  try { void traceCallAction(step, JSON.stringify(detail)).catch(() => null); } catch { /* sem rede */ }
}
