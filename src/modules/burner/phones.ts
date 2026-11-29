/** Escolha e ordem dos números de um lead no Dial Burner. Puro (sem banco): servidor e testes usam. */
export type BurnPhone = { value: string; label: string | null; person: string | null; check: boolean };
type Ch = { value: string; label?: string | null; person?: string | null; wrong?: boolean; check?: boolean };

/** Só dígitos, sem o 55 do país; devolve null se não parecer um telefone brasileiro (DDD + 8 ou 9 dígitos). */
export const burnDigits = (raw: string): string | null => {
  const d = String(raw ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  return d.length === 10 || d.length === 11 ? d : null;
};

/**
 * Números que valem uma tentativa: sem os marcados como inválidos, sem repetidos (os 8 últimos dígitos são a chave, como no resto do app),
 * celular (9 dígitos) antes de fixo e "Conferir número" por último. Sem canais cadastrados, usa a lista simples de telefones do lead.
 */
export function burnPhones(channels: Ch[], fallback: string[] = []): BurnPhone[] {
  const src: Ch[] = channels.length ? channels : fallback.map((value) => ({ value }));
  const seen = new Set<string>();
  const out: (BurnPhone & { mobile: boolean; i: number })[] = [];
  src.forEach((c, i) => {
    if (c.wrong) return;
    const d = burnDigits(c.value);
    if (!d || seen.has(d.slice(-8))) return;
    seen.add(d.slice(-8));
    out.push({ value: d, label: c.label ?? null, person: c.person ?? null, check: !!c.check, mobile: d.length === 11 && d[2] === "9", i });
  });
  out.sort((a, b) => Number(a.check) - Number(b.check) || Number(b.mobile) - Number(a.mobile) || a.i - b.i);
  return out.map(({ value, label, person, check }) => ({ value, label, person, check }));
}
