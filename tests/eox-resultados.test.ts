import { describe, expect, it } from "vitest";
import { eoxResultadoRule } from "@/config/eox-resultados";

describe("regras dos Resultados da EOX", () => {
  it("acha por nome sem ligar para caixa/espaços", () => {
    expect(eoxResultadoRule(" caixa postal ")?.acao).toBe("Delay");
    expect(eoxResultadoRule("Rediscar 5 minutos")).toMatchObject({ id: "65352", acao: "Agendamento" });
    expect(eoxResultadoRule("Comprador Ausente")?.id).toBe("32665");
  });
  it("desconhecido não tem regra", () => expect(eoxResultadoRule("xyz")).toBeUndefined());
});
