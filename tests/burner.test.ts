import { describe, expect, it } from "vitest";
import { burnDigits, burnPhones } from "@/modules/burner/phones";

describe("Dial Burner: números do lead", () => {
  it("tira o 55, aceita só DDD + 8 ou 9 dígitos", () => {
    expect(burnDigits("+55 (43) 98435-5275")).toBe("43984355275");
    expect(burnDigits("4333334444")).toBe("4333334444");
    expect(burnDigits("12345")).toBeNull();
    expect(burnDigits("")).toBeNull();
  });
  it("ordena: celular antes de fixo, 'conferir número' por último; sem inválidos nem repetidos", () => {
    const r = burnPhones([
      { value: "4333334444", label: "fixo" },
      { value: "43 98435-5275", person: "Jeff" },
      { value: "(43) 99999-0000", check: true },
      { value: "43984355275" }, // repetido (mesmos 8 últimos)
      { value: "43911112222", wrong: true },
    ]);
    expect(r.map((p) => p.value)).toEqual(["43984355275", "4333334444", "43999990000"]);
    expect(r[0].person).toBe("Jeff");
    expect(r[2].check).toBe(true);
  });
  it("sem canais usa a lista simples do lead", () => {
    expect(burnPhones([], ["(11) 98888-7777", "lixo"]).map((p) => p.value)).toEqual(["11988887777"]);
    expect(burnPhones([], [])).toEqual([]);
  });
});
