import { describe, expect, it } from "vitest";
import { parseQualRules, QUAL_DEFAULT, resolveQualFields } from "@/config/eox-qualify-fields";

describe("campos enviados na qualificação", () => {
  it("padrão = 3 obrigatórios + motivo", () => {
    expect(resolveQualFields({}, ["user"], 1)).toEqual(QUAL_DEFAULT);
  });
  it("pessoa vence cargo, cargo vence global; obrigatórios nunca saem", () => {
    const r = parseQualRules({ global: ["telefone"], roles: { user: [] }, users: { "7": ["telefone", "motivo"] } });
    expect(resolveQualFields(r, ["manager"], 1)).toContain("telefone");
    expect(resolveQualFields(r, ["user"], 1)).toEqual(["summary", "resultado", "origem_atendimento"]);
    expect(resolveQualFields(r, ["user"], 7)).toContain("motivo");
    expect(resolveQualFields(r, ["user"], 1)).toContain("summary");
  });
  it("ignora lixo", () => {
    expect(parseQualRules({ global: ["x"], roles: { "a b": ["motivo"] } })).toEqual({ global: ["summary", "resultado", "origem_atendimento"] });
  });
});

import { isBlocked, parseBlockRules, resolveBlocked } from "@/config/eox-qualify-fields";
describe("valores bloqueados", () => {
  it("pessoa > cargo > global; compara sem diferenciar maiúsculas", () => {
    const r = parseBlockRules({ global: { resultado: ["Caixa postal"] }, roles: { user: { resultado: ["Ocupado"] } }, users: { "5": { resultado: [] } } });
    expect(isBlocked(resolveBlocked(r, ["manager"], 1), "resultado", "caixa postal")).toBe(true);
    expect(isBlocked(resolveBlocked(r, ["user"], 1), "resultado", "Caixa postal")).toBe(false);
    expect(isBlocked(resolveBlocked(r, ["user"], 1), "resultado", "Ocupado")).toBe(true);
    expect(isBlocked(resolveBlocked(r, ["user"], 5), "resultado", "Ocupado")).toBe(false);
  });
});
