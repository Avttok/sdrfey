import { describe, expect, it } from "vitest";
import { deriveContactTags } from "@/modules/tags/contact-tags";
import { outcomeOf } from "@/config/touches";

const ch = (kind: string, wrong = false, accountant = false) => ({ kind, wrong, accountant });

describe("tags automáticas dos contatos", () => {
  it("telefone/e-mail inválidos geram a tag do respectivo meio", () => {
    expect(deriveContactTags([ch("phone", true), ch("phone"), ch("email")])).toEqual(["telefone_errado"]);
    expect(deriveContactTags([ch("phone"), ch("email", true)])).toEqual(["email_errado"]);
  });
  it("tudo inválido vira dados errados", () => {
    expect(deriveContactTags([ch("phone", true), ch("email", true)])).toEqual(["telefone_errado", "email_errado", "dados_errados"]);
  });
  it("contabilidade não conta como telefone/e-mail errado, mas fica inválida", () => {
    expect(deriveContactTags([ch("phone", true, true), ch("phone")])).toEqual(["contabilidade"]);
  });
  it("sem contatos não gera nada", () => expect(deriveContactTags([])).toEqual([]));
  it("há resultado 'É da contabilidade' em ligação, WhatsApp e e-mail", () => {
    for (const c of ["call", "whatsapp", "email"] as const) expect(outcomeOf(c, "contabilidade")).toMatchObject({ wrong: true, accountant: true });
  });
});
