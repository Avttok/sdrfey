/** Textos da EOX (sem acento, minúsculos) para comparar nomes de listas. Puro: roda no navegador e nos testes. */
export const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Resultado da EOX -> resultado do toque no sistema (só os que não invalidam o contato). */
export function touchOutcomeFor(label: string): string | null {
  const t = norm(label);
  if (/caixa postal/.test(t)) return "caixa_postal";
  if (/nao atend|sem resposta|nao respond/.test(t)) return "nao_atendeu";
  if (/\bura\b|menu/.test(t)) return "ura";
  if (/ocupad|caiu/.test(t)) return "ocupado";
  if (/outra pessoa|recado|secretaria/.test(t)) return "recado";
  if (/erro|errad|inexistent|invalid|contabil/.test(t)) return null;
  return "atendeu";
}
