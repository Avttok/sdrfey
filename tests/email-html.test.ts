import { describe, expect, it } from "vitest";
import { htmlToText, renderHtml, sanitizeHtml } from "@/modules/email/render";

describe("e-mail formatado", () => {
  it("mantém formatação e remove scripts, on* e javascript:", () => {
    const out = sanitizeHtml('<b>oi</b><script>x()</script><img src="javascript:1" onerror="x()"><span style="color:red">a</span><iframe src="x"></iframe>');
    expect(out).toContain("<b>oi</b>");
    expect(out).toContain('style="color:red"');
    expect(out).not.toMatch(/script|onerror|javascript:|iframe/i);
  });
  it("não deixa passar os truques conhecidos", () => {
    const vectors = [
      '<img/src=x/onerror=alert(1)>', '<img src=x onerror=alert(1)>', '<a href="&#106;avascript:alert(1)">x</a>', '<a href="java&#x09;script:alert(1)">x</a>', '<a href=" javascript:alert(1)">x</a>',
      '<svg onload=alert(1)>', '<math><mi xlink:href="javascript:alert(1)">x</mi></math>', '<img src="data:text/html;base64,PHNjcmlwdD4=">', '<div style="background:url(javascript:alert(1))">x</div>',
      '<div style="width:expression(alert(1))">x</div>', '<scr<script>ipt>alert(1)</scr</script>ipt>', '<img src="x" onerror="alert(1)"', '<a href="x" onclick="alert(1)">x</a>', '<body onload=alert(1)>', '<style>@import "x"</style>', '<a href="//evil.com">x</a>',
    ];
    for (const v of vectors) {
      const out = sanitizeHtml(v);
      expect(out, v).not.toMatch(/<[^>]*(\son\w+\s*=|javascript:|expression|data:text|\/\/evil)|<(script|svg|math|style|iframe)/i);
    }
  });
  it("mantém links https com rel seguro e imagens https", () => {
    const out = sanitizeHtml('<a href="https://fey.com.br/x?a=1&b=2">oi</a><img src="https://fey.com.br/i.png" width="100">');
    expect(out).toContain('href="https://fey.com.br/x?a=1&amp;b=2"');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
    expect(out).toContain('src="https://fey.com.br/i.png"');
  });
  it("troca variáveis escapando o valor", () => {
    expect(renderHtml("<p>Olá {contato|tudo bem}, {empresa}</p>", { empresa: "<b>X</b>" })).toBe("<p>Olá tudo bem, &lt;b&gt;X&lt;/b&gt;</p>");
  });
  it("gera texto simples", () => {
    expect(htmlToText("<div>Oi</div><div>Tchau<br>fim</div>")).toBe("Oi\nTchau\nfim");
  });
});
