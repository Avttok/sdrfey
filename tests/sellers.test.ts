import { describe, expect, it } from "vitest";
import { hasRole, isSellerOnly } from "@/config/roles";
import { parseMoneyToCents } from "@/config/deals";
import { resolvePermissions } from "@/modules/permissions/resolve";
import { dealAlerts } from "@/modules/deals/queries";

const H = 3600_000;
const base = { stage: "novo" as const, sellerId: 5, createdAt: "", claimedAt: null, quoteSentAt: null, lastContactAt: null, nextActionAt: null, nextActionNote: null };

describe("cargo vendedor", () => {
  it("vendedor não herda poderes de SDR nem de gestão", () => {
    expect(hasRole(["seller"], "user")).toBe(false);
    expect(hasRole(["seller"], "manager")).toBe(false);
    expect(hasRole(["manager"], "seller")).toBe(true);
    expect(hasRole(["user"], "seller")).toBe(false);
    expect(isSellerOnly(["seller"])).toBe(true);
    expect(isSellerOnly(["seller", "manager"])).toBe(false);
  });
  it("vendedor só vê as abas de Vendas, Leads, Dashboard e Opções", () => {
    const p = resolvePermissions(["seller"]);
    const tabs = Object.entries(p).filter(([k, v]) => k.startsWith("tab.") && v).map(([k]) => k).sort();
    expect(tabs).toEqual(["tab.desempenho_vendas", "tab.dial_burner_vendas", "tab.email", "tab.historico_vendas", "tab.leads", "tab.lista_flow_vendas", "tab.metas_vendas", "tab.negociacoes", "tab.painel", "tab.scripts", "tab.shuffler_vendas", "tab.tarefas_vendas", "tab.transportadoras"]);
    expect(p["tab.comecar"]).toBe(false);
    expect(p["tab.visitas"]).toBe(false);
    expect(p["deals.team"]).toBe(false);
  });
});

describe("valores em reais", () => {
  it("entende formatos brasileiros", () => {
    expect(parseMoneyToCents("12.500,00")).toBe(1250000);
    expect(parseMoneyToCents("R$ 1.234,56")).toBe(123456);
    expect(parseMoneyToCents("1500")).toBe(150000);
    expect(parseMoneyToCents("99,9")).toBe(9990);
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("")).toBeNull();
  });
});

describe("avisos das negociações", () => {
  const now = Date.now();
  const ago = (h: number) => new Date(now - h * H).toISOString();
  it("sem vendedor vira aviso do grupo, vermelho após 1 h", () => {
    expect(dealAlerts({ ...base, sellerId: null, createdAt: ago(0.2) }, now)[0]).toMatchObject({ kind: "pool", tone: "info" });
    expect(dealAlerts({ ...base, sellerId: null, createdAt: ago(3) }, now)[0]).toMatchObject({ kind: "pool", tone: "danger" });
  });
  it("novo sem contato há 2 h manda ligar agora", () => {
    expect(dealAlerts({ ...base, createdAt: ago(3), claimedAt: ago(3) }, now)[0]?.kind).toBe("novo");
    expect(dealAlerts({ ...base, createdAt: ago(3), claimedAt: ago(0.5) }, now)).toEqual([]);
  });
  it("cotação sem resposta há 2 dias manda cobrar; retorno vencido tem prioridade", () => {
    const q = { ...base, stage: "cotacao" as const, createdAt: ago(100), quoteSentAt: ago(50), lastContactAt: ago(50) };
    expect(dealAlerts(q, now)[0]?.kind).toBe("cobrar");
    expect(dealAlerts({ ...q, nextActionAt: ago(1) }, now).map((a) => a.kind)).toEqual(["retorno"]);
    expect(dealAlerts({ ...q, quoteSentAt: ago(10), lastContactAt: ago(10) }, now)).toEqual([]);
  });
  it("em contato parado há 3 dias avisa; encerrada não avisa", () => {
    expect(dealAlerts({ ...base, stage: "contato", createdAt: ago(200), lastContactAt: ago(80) }, now)[0]?.kind).toBe("parado");
    expect(dealAlerts({ ...base, stage: "ganho", createdAt: ago(200) }, now)).toEqual([]);
  });
});

describe("padrões por cargo", () => {
  it("vendedor nunca herda permissões de SDR e SDR nunca herda as de Vendas", async () => {
    const { PERMISSIONS, domainOf } = await import("@/config/permissions");
    for (const p of PERMISSIONS) {
      if (domainOf(p.key) === "SDR") expect(p.defaults, p.key).not.toContain("seller");
      if (domainOf(p.key) === "Vendas") expect(p.defaults, p.key).not.toContain("user");
      if (domainOf(p.key) === "Gestão") expect(p.defaults, p.key).not.toContain("seller");
    }
  });
});

describe("negociações: cobrança em cadência, motivos e previsão", () => {
  const now = Date.parse("2026-11-29T15:00:00Z");
  const ago = (h: number) => new Date(now - h * H).toISOString();
  const q = { ...base, stage: "cotacao" as const, createdAt: ago(900), quoteSentAt: ago(24 * 20), lastContactAt: ago(24 * 20) };
  const rules = { newUntouchedHours: 2, poolHours: 1, quoteChaseDays: 2, staleDays: 3, chaseGapDays: 3, chaseMax: 3 };
  it("cada cobrança sem resposta alonga o prazo da seguinte (2, 5, 8 dias)", async () => {
    const { chaseDueDays } = await import("@/modules/deals/queries");
    expect([0, 1, 2].map((n) => chaseDueDays(n, rules))).toEqual([2, 5, 8]);
    // 1ª cobrança feita há 4 dias: ainda não venceu a 2ª (5 dias)
    expect(dealAlerts({ ...q, chases: 1, lastContactAt: ago(24 * 4) }, now, rules)).toEqual([]);
    expect(dealAlerts({ ...q, chases: 1, lastContactAt: ago(24 * 6) }, now, rules)[0]).toMatchObject({ kind: "cobrar", text: expect.stringContaining("Cobrança 2 de 3") });
  });
  it("depois do máximo de cobranças vira aviso de silêncio", () => {
    expect(dealAlerts({ ...q, chases: 3, lastContactAt: ago(24 * 15) }, now, rules)[0]).toMatchObject({ kind: "silencio" });
  });
  it("tarefa atrasada vira aviso vermelho, mas retorno vencido tem prioridade", () => {
    expect(dealAlerts({ ...base, stage: "contato" as const, lastContactAt: ago(1), overdueTask: "Ligar" }, now, rules)[0]).toMatchObject({ kind: "tarefa", tone: "danger" });
    expect(dealAlerts({ ...base, stage: "contato" as const, lastContactAt: ago(1), overdueTask: "Ligar", nextActionAt: ago(2) }, now, rules).map((a) => a.kind)).toEqual(["retorno"]);
  });
  it("motivo de perda: lista fixa, observação e texto antigo", async () => {
    const { parseLost, LOST_REASONS } = await import("@/config/deals");
    expect(parseLost(`${LOST_REASONS[0].label} — fechou com a Alfa`)).toMatchObject({ label: LOST_REASONS[0].label, kind: "externo", note: "fechou com a Alfa" });
    expect(parseLost("Falta de follow-up")).toMatchObject({ kind: "interno", note: "" });
    expect(parseLost("Preço alto")).toMatchObject({ label: "Outro motivo", kind: "outro", note: "Preço alto" });
    expect(parseLost(null).label).toBe("Sem motivo");
  });
  it("previsão ponderada, resumo por vendedor e relatório de perdas", async () => {
    const { forecast, sellerSummary, lostReport } = await import("@/modules/deals/summary");
    const probs = { novo: 10, contato: 25, cotacao: 50, negociacao: 70 };
    expect(forecast([{ stage: "cotacao", mainCents: 100_000 }, { stage: "novo", mainCents: 50_000 }, { stage: "ganho", mainCents: 999 }], probs)).toBe(55_000);
    const row = (o: object) => ({ id: 1, stage: "contato" as const, sellerId: 5, sellerName: "Ana Souza", mainCents: 1000, alerts: [], noNext: false, createdAt: ago(24 * 30), closedAt: null, lostReason: null, stageSince: ago(1), ...o });
    const rows = [row({ id: 1 }), row({ id: 2, noNext: true }), row({ id: 3, stage: "ganho" as const, closedAt: ago(24 * 10) }), row({ id: 4, stage: "perdido" as const, closedAt: ago(24 * 5), lostReason: "Falta de follow-up" }), row({ id: 5, stage: "perdido" as const, closedAt: ago(24 * 200), lostReason: "Falta de follow-up" })];
    const [l] = sellerSummary(rows, probs, 3, 90, now);
    expect(l).toMatchObject({ open: 2, noNext: 1, won: 1, lost: 1, winRate: 0.5 });
    expect(l.cycleDays).toBeCloseTo(20, 0);
    const r = lostReport(rows, 90, now);
    expect(r.total).toBe(1);
    expect(r.lines[0]).toMatchObject({ label: "Falta de follow-up", kind: "interno", n: 1 });
  });
});
