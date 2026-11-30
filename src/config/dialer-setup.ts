/** O que a pessoa precisa ter preenchido em Minha conta para usar o discador e o Dial Burner. Puro: roda no servidor e no navegador. */
export type SetupItem = "agent" | "ramal" | "eox";

export const SETUP_TEXT: Record<SetupItem, { label: string; hint: string }> = {
  agent: { label: "Agente (VocallAgent)", hint: "O ID do seu agente, em Minha conta → Discador." },
  ramal: { label: "Ramal", hint: "O número do seu ramal, em Minha conta → Discador." },
  eox: { label: "Acesso à EOX (usuário e chave de acesso)", hint: "Seu login da EOX e a chave de acesso, em Minha conta → Acesso à EOX. É com ele que os atendimentos são salvos no seu nome." },
};

/** O que falta. O acesso à EOX só é exigido quando o endereço da EOX está configurado. */
export function missingSetup(i: { agent: boolean; ramal: boolean; eox: boolean; eoxNeeded: boolean }): SetupItem[] {
  return [...(i.agent ? [] : ["agent" as const]), ...(i.ramal ? [] : ["ramal" as const]), ...(i.eox || !i.eoxNeeded ? [] : ["eox" as const])];
}
