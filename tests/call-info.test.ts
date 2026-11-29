import { describe, expect, it } from "vitest";
import { causeLabel, parseCallInfo } from "@/modules/vocall/call-info";

// resposta real de qualificacao.php vista no HAR da EOX de 27/11 (ligação que caiu na caixa postal)
const har = { gravacao: "2026-11-27/vc_record_545385.mp3", id_qualificacao_pendente: "545385", telefone: "43984391919", tipo: "ativa", direcao: "realizada", inicio: "1795791742", atendimento: "1795791743", fim: "1795791752", motivo_desligamento: "NORMAL" };

describe("dados da chamada (qualificacao.php)", () => {
  it("calcula toque e conversa a partir de inicio/atendimento/fim", () => {
    expect(parseCallInfo(har)).toEqual({ ringSec: 1, talkSec: 9, cause: "NORMAL", recording: "2026-11-27/vc_record_545385.mp3", direction: "realizada" });
  });
  it("sem atendimento: conversa 0 e o toque vai até o fim", () => {
    expect(parseCallInfo({ ...har, atendimento: "", fim: "1795791760", motivo_desligamento: "NO_ANSWER" })).toMatchObject({ ringSec: 18, talkSec: 0, cause: "NO_ANSWER" });
  });
  it("não aceita gravação com .. nem texto solto", () => {
    expect(parseCallInfo({ ...har, gravacao: "../etc/passwd" })?.recording).toBeNull();
    expect(parseCallInfo({ ...har, motivo_desligamento: "<b>x</b>" })?.cause).toBeNull();
  });
  it("resposta vazia ou 'Desconhecido' não vira dados", () => {
    expect(parseCallInfo(null)).toBeNull();
    expect(parseCallInfo({ id_qualificacao_pendente: "Desconhecido" })).toBeNull();
  });
  it("traduz o motivo", () => { expect(causeLabel("NO_ANSWER")).toBe("Não atendeu"); expect(causeLabel(null)).toBeNull(); });
});
