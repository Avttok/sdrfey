import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { EX_DATASETS } from "@/config/export-spec";
import { parseCsv } from "@/modules/import/csv";
import { parseLeadRows } from "@/modules/import/leads-parse";

describe("exportação: toda base roda no banco com todas as colunas e filtros vazios", async () => {
  const { db } = await import("@/db");
  const { conditions, selectSql, countRows } = await import("@/modules/export/sql");
  for (const d of EX_DATASETS) {
    it(d.key, async () => {
      const { where } = conditions(d.key, {});
      const rows = await db.execute(selectSql(d.key, d.columns.map((c) => c.key), where, { limit: 5 }));
      expect(Array.isArray(rows)).toBe(true);
      expect(await countRows(d.key, where)).toBeGreaterThanOrEqual(0);
      void sql;
    });
  }
});

describe("importação de leads: endereço, internet e identificação", () => {
  it("lê fantasia, endereço, CEP, cidade, UF, IE, site e redes", () => {
    const csv = "CNPJ,Razão Social,Fantasia,Endereço,Bairro,CEP,Cidade,UF,IE,Site,Instagram,Facebook,LinkedIn\n11222333000181,ACME,Acme Ltda,Rua A 10,Centro,01310100,São Paulo,sp,123,acme.com.br,@acme,fb.com/acme,linkedin.com/company/acme";
    const r = parseCsv(csv);
    const { drafts } = parseLeadRows(r.headers, r.rows);
    expect(drafts[0]).toMatchObject({ tradeName: "Acme Ltda", address: "Rua A 10", neighborhood: "Centro", zip: "01310-100", city: "São Paulo", uf: "SP", stateReg: "123", site: "acme.com.br", instagram: "@acme", facebook: "fb.com/acme", linkedin: "linkedin.com/company/acme" });
  });
});

describe("exportação CSV: texto que viraria fórmula no Excel", async () => {
  const { defuseFormula } = await import("@/modules/export/run");
  it("põe aspa na frente de =, +, -, @ em texto, mas não mexe em números e telefones", () => {
    expect(defuseFormula("=HYPERLINK(\"http://x\")")).toBe("'=HYPERLINK(\"http://x\")");
    expect(defuseFormula("@cmd")).toBe("'@cmd");
    expect(defuseFormula("-1,5")).toBe("-1,5");
    expect(defuseFormula("+5547999990000")).toBe("+5547999990000");
    expect(defuseFormula("ACME")).toBe("ACME");
  });
});
