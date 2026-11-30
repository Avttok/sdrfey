import { describe, expect, it } from "vitest";
import { touchOutcomeFor } from "@/config/eox-atendimento";

describe("resultado da EOX -> resultado do toque", () => {
  it("mapeia os resultados de ligação sem invalidar contatos", () => {
    expect(touchOutcomeFor("Caixa Postal")).toBe("caixa_postal");
    expect(touchOutcomeFor("Não atendeu")).toBe("nao_atendeu");
    expect(touchOutcomeFor("URA / Menu")).toBe("ura");
    expect(touchOutcomeFor("Ocupado")).toBe("ocupado");
    expect(touchOutcomeFor("Outra pessoa atendeu")).toBe("recado");
    expect(touchOutcomeFor("Orçamento solicitado")).toBe("atendeu");
    expect(touchOutcomeFor("Número errado")).toBeNull();
    expect(touchOutcomeFor("Contabilidade")).toBeNull();
  });
});
