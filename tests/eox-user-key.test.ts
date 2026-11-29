import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { decryptKey, encryptKey } from "@/modules/eox/user-key";

describe("chave da EOX por pessoa", () => {
  it("criptografa e volta igual; texto cifrado não mostra a chave", () => {
    const c = encryptKey("abc123XYZ");
    expect(c).not.toContain("abc123XYZ");
    expect(decryptKey(c)).toBe("abc123XYZ");
    expect(encryptKey("abc123XYZ")).not.toBe(c);
  });
  it("lixo ou vazio devolve nulo", () => {
    expect(decryptKey("lixo")).toBeNull();
    expect(decryptKey(null)).toBeNull();
  });
});
