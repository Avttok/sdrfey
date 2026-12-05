import { describe, expect, it } from "vitest";
import { signEnterTicket, readEnterTicket, signToken } from "@/modules/auth/token";
import { safeTo, isPhoneApp } from "@/modules/phone/enter";

describe("entrada do app", () => {
  it("bilhete vale e carrega uid/versão", async () => {
    const t = await signEnterTicket(7, 3);
    expect(await readEnterTicket(t)).toEqual({ uid: 7, v: 3 });
  });
  it("token de sessão não serve de bilhete e lixo é recusado", async () => {
    expect(await readEnterTicket(await signToken({ uid: 1, v: 1, rem: true }))).toBeNull();
    expect(await readEnterTicket("abc")).toBeNull();
  });
  it("safeTo só deixa caminho interno", () => {
    expect(safeTo("/leads?x=1")).toBe("/leads?x=1");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "/api/me", "", null, "javascript:1"]) expect(safeTo(bad as string | null)).toBe("/");
  });
  it("reconhece o app pelo User-Agent", () => {
    expect(isPhoneApp("Mozilla/5.0 VocallPhoneSDR/208 Chrome")).toBe(true);
    expect(isPhoneApp("Mozilla/5.0 Chrome")).toBe(false);
  });
});
