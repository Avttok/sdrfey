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
