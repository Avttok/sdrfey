/** Passagem do Dial Burner para o atendimento: "Atendeu" abre o atendimento já na etapa de Ligação, com o número que atendeu. */
const KEY = "fey:burn-start";
export type BurnStart = { leadId: number; area: "sdr" | "vendas"; phone: string };

export function setBurnStart(b: BurnStart): void {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...b, at: Date.now() })); } catch { /* sem armazenamento: o atendimento abre na etapa 1 */ }
}

/** Lê e apaga o aviso (vale uma vez só, por até 2 minutos, e só para o mesmo lead e a mesma área). */
export function takeBurnStart(leadId: number, area: "sdr" | "vendas"): { phone: string } | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const j = JSON.parse(raw) as BurnStart & { at: number };
    if (j.leadId !== leadId || j.area !== area) return null; // outro lead: deixa para quem é
    sessionStorage.removeItem(KEY);
    return Date.now() - j.at < 120_000 ? { phone: String(j.phone ?? "").replace(/\D/g, "") } : null;
  } catch { return null; }
}

/* ───── Volta ao Dial Burner depois do atendimento ───── */
const SKEY = "fey:burn-session";
export type BurnTally = { leads: number; calls: number; bites: number; none: number; voicemail: number; ura: number; wrong: number };
type Session = { area: "sdr" | "vendas"; tally: BurnTally; resume: boolean; at: number };

/** Guarda a rodada do Dial Burner (placar) quando "Atendeu" leva ao atendimento. */
export function setBurnSession(area: "sdr" | "vendas", tally: BurnTally): void {
  try { sessionStorage.setItem(SKEY, JSON.stringify({ area, tally, resume: false, at: Date.now() } satisfies Session)); } catch { /* sem armazenamento */ }
}
const readSession = (area: "sdr" | "vendas"): Session | null => {
  try {
    const j = JSON.parse(sessionStorage.getItem(SKEY) ?? "null") as Session | null;
    return j && j.area === area && Date.now() - j.at < 12 * 3_600_000 ? j : null;
  } catch { return null; }
};
/** O atendimento veio do Dial Burner (há rodada guardada)? */
export const hasBurnSession = (area: "sdr" | "vendas"): boolean => !!readSession(area);
/** Atendimento terminado: marca para o Dial Burner retomar de onde parou. */
export function markBurnResume(area: "sdr" | "vendas"): void {
  const s = readSession(area); if (!s) return;
  try { sessionStorage.setItem(SKEY, JSON.stringify({ ...s, resume: true })); } catch { /* sem armazenamento */ }
}
/** Lê e apaga: devolve o placar se for para retomar a rodada sozinho. */
export function takeBurnResume(area: "sdr" | "vendas"): BurnTally | null {
  const s = readSession(area);
  if (!s?.resume) return null;
  try { sessionStorage.removeItem(SKEY); } catch { /* sem armazenamento */ }
  return s.tally;
}
/** Saiu de propósito (Parar, Sair, Salvar e parar): a rodada acaba. */
export function clearBurnSession(): void { try { sessionStorage.removeItem(SKEY); } catch { /* sem armazenamento */ } }
