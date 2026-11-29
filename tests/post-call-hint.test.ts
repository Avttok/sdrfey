import { describe, expect, it } from "vitest";
import { suggestionFor } from "@/components/post-call-hint";

describe("sugestões depois do resultado do contato", () => {
  it("sugere tarefa e dado quando falou com o lead", () => {
    expect(suggestionFor("call", "atendeu")).toMatchObject({ kind: "ligar", fact: true });
  });
  it("sugere nova tentativa quando não atendeu", () => {
    expect(suggestionFor("call", "nao_atendeu")).toMatchObject({ kind: "ligar", days: 1 });
    expect(suggestionFor("whatsapp", "ignorada")).toMatchObject({ kind: "whatsapp", days: 2 });
    expect(suggestionFor("email", "ignorado")).toMatchObject({ kind: "email", days: 3 });
  });
  it("não sugere nada para número errado nem sem WhatsApp", () => {
    expect(suggestionFor("call", "numero_errado")).toBeNull();
    expect(suggestionFor("whatsapp", "sem_whatsapp")).toBeNull();
    expect(suggestionFor("email", "voltou")).toBeNull();
  });
});
