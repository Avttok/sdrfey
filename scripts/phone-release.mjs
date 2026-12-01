// Publica uma versão do app VocallPhone para o atualizador automático.
// uso: node scripts/phone-release.mjs caminho/app.asar <build>   (build = número inteiro maior que o anterior)
import { copyFileSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
const [src, build] = process.argv.slice(2);
if (!src || !/^\d+$/.test(build ?? "")) { console.error("uso: node scripts/phone-release.mjs app.asar <build>"); process.exit(1); }
mkdirSync("public/phone", { recursive: true });
const file = `app-${build}.asar`;
copyFileSync(src, `public/phone/${file}`);
const sha256 = createHash("sha256").update(readFileSync(src)).digest("hex");
writeFileSync("public/phone/manifest.json", JSON.stringify({ build: Number(build), file, sha256 }) + "\n");
console.log(`ok: build ${build}, ${sha256}. Faça commit e deploy; os apps baixam sozinhos e valem no próximo início.`);
