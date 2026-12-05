/** Só caminhos do próprio site (nada de //outro.com, \ ou /api). */
export const safeTo = (to: string | null) => (to && /^\/(?![/\\])[^\s]*$/.test(to) && !to.startsWith("/api/") ? to : "/");
/** O app VocallPhone SDR se anuncia no User-Agent; ele mesmo tem o telefone, então o site não monta discador/Dial Burner. */
export const isPhoneApp = (ua: string | null | undefined) => /VocallPhoneSDR\//.test(ua ?? "");
