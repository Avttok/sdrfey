import { describe, expect, it } from "vitest";
import { estimateFreight } from "@/config/carriers";
import { parseCarrierRows } from "@/modules/carriers/parse";

describe("transportadoras", () => {
  it("lê CSV brasileiro com % e vírgula", () => {
    const r = parseCarrierRows(["UF", "Tipo", "Transportadora", "% Capital", "% Interior", "Dias Capital", "Frete mínimo"], [
      { UF: "sp", Tipo: "cif", Transportadora: "Rápido Sul", "% Capital": "3,5%", "% Interior": "5,2", "Dias Capital": "2 dias", "Frete mínimo": "80,00" },
      { UF: "XX", Tipo: "CIF", Transportadora: "Ruim", "% Capital": "", "% Interior": "", "Dias Capital": "", "Frete mínimo": "" },
      { UF: "BA", Tipo: "Redespacho", Transportadora: "Bahia", "% Capital": "5", "% Interior": "8", "Dias Capital": "", "Frete mínimo": "" },
    ]);
    expect(r.drafts).toHaveLength(2);
    expect(r.drafts[0]).toMatchObject({ uf: "SP", mode: "CIF", capitalPct: 3.5, interiorPct: 5.2, capitalDays: 2, minCents: 8000 });
    expect(r.drafts[1].mode).toBe("RED");
    expect(r.warnings.join()).toMatch(/UF "XX"/);
  });
  it("uma linha com vários estados vira um cadastro por estado", () => {
    const r = parseCarrierRows(["UF", "Tipo", "Transportadora", "% Redondezas"], [{ UF: "SP, MG; RJ e SE", Tipo: "CIF", Transportadora: "Multi", "% Redondezas": "4,5" }, { UF: "TODOS", Tipo: "FOB", Transportadora: "Nacional", "% Redondezas": "" }]);
    expect(r.drafts.filter((d) => d.name === "Multi").map((d) => d.uf).sort()).toEqual(["MG", "RJ", "SE", "SP"]);
    expect(r.drafts.filter((d) => d.name === "Nacional")).toHaveLength(27);
    expect(r.drafts[0].aroundPct).toBe(4.5);
  });
  it("pede as colunas que faltam", () => {
    expect(parseCarrierRows(["UF"], []).missing).toEqual(["Tipo (CIF/FOB/RED)", "Transportadora"]);
  });
  it("estima frete respeitando o mínimo", () => {
    const c = { capitalPct: 3, aroundPct: 4, interiorPct: 5, capitalDays: 2, aroundDays: 3, interiorDays: 4, minCents: 8000 };
    expect(estimateFreight(c, "interior", 100000)).toEqual({ cents: 5000 < 8000 ? 8000 : 5000, days: 4 });
    expect(estimateFreight(c, "capital", 1_000_000)).toEqual({ cents: 30000, days: 2 });
    expect(estimateFreight(c, "redondezas", 1_000_000)).toEqual({ cents: 40000, days: 3 });
    expect(estimateFreight({ ...c, capitalPct: null }, "capital", 1000)).toBeNull();
  });
});
