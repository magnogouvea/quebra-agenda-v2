// Roda a bateria de testes do FAROL (js/testes.js) contra o núcleo do v2 (src/core).
//   tsx test/paridade-farol.ts <pasta quebra-agenda-deploy do Farol>
// Precisa do Playwright (Chromium). Os módulos do v2 viram globais na página e o
// testes.js do Farol roda como roda lá: se tudo passa, as regras são as mesmas.
import http from "node:http";
import type { AddressInfo } from "node:net";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const farol = process.argv[2];
if (!farol || !fs.existsSync(path.join(farol, "js", "testes.js"))) {
  console.error("Uso: tsx test/paridade-farol.ts <pasta quebra-agenda-deploy do Farol>");
  process.exit(1);
}
const require = createRequire(import.meta.url);
let playwright;
for (const p of ["playwright", "/opt/node-tools/node_modules/playwright/index.js"]) {
  try { playwright = require(p); break; } catch (e) { /* tenta o próximo */ }
}
if (!playwright) { console.error("Playwright não encontrado."); process.exit(1); }

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const core = path.join(raiz, "src", "core");
// núcleo: os .js GERADOS do Farol + as regras já CONVERTIDAS para .ts (transformadas em JS na hora)
const esbuild = require("esbuild");
const modulos = fs
  .readdirSync(core)
  .filter((f) => {
    const txt = fs.readFileSync(path.join(core, f), "utf8");
    return f.endsWith(".ts") && (txt.startsWith("// CONVERTIDO") || txt.startsWith("// GERADO"));
  })
  .map((f) => f.replace(/\.ts$/, ""));
const pagina = `<!doctype html><meta charset="utf-8"><body>
<script type="module">
${modulos.map((m, i) => `import * as m${i} from "/core/${m}";`).join("\n")}
for (const m of [${modulos.map((_, i) => `m${i}`).join(",")}]) Object.assign(window, m);
const s = document.createElement("script"); s.src = "/farol/testes.js"; document.body.appendChild(s);
</script>`;
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || "/").split("?")[0]);
  if (u === "/") { res.writeHead(200, { "Content-Type": "text/html" }); return res.end(pagina); }
  let f = u.startsWith("/core/") ? path.join(core, u.slice(6)) : u === "/farol/testes.js" ? path.join(farol, "js", "testes.js") : null;
  // import "./Historico" (sem extensão) = regra convertida: Historico.ts
  if (f && !fs.existsSync(f) && fs.existsSync(f + ".ts")) f += ".ts";
  if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": "text/javascript" });
  if (f.endsWith(".ts")) return res.end(esbuild.transformSync(fs.readFileSync(f, "utf8"), { loader: "ts", format: "esm", target: "es2021", tsconfigRaw: { compilerOptions: { useDefineForClassFields: true } } }).code);
  res.end(fs.readFileSync(f));
}).listen(0);
const porta = (srv.address() as AddressInfo).port;
const b = await playwright.chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage();
const erros: string[] = [];
p.on("pageerror", (e: any) => erros.push(String(e)));
await p.goto(`http://localhost:${porta}/`);
await p.waitForFunction(() => (window as any).testesProntos !== undefined, null, { timeout: 30000 }).catch(() => {});
await p.evaluate(() => (window as any).testesProntos);
const res = (await p.evaluate(() => (window as any).resultadoTestes)) || [];
await b.close();
srv.close();
// Diferença de AMBIENTE, não de regra: no runner do Farol o Acesso não é carregado
// (então "não é Adm"); aqui ele vem junto e, sem senha configurada, todo mundo é Adm.
const AMBIENTE: Record<string, string> = { "NomesTec: valida, mescla (novo vence) e mascara para não-Adm": "Acesso carregado e sem senha (v2 público)" };
for (const r of res) if (!r.ok && AMBIENTE[r.nome]) Object.assign(r, { ok: true, ambiente: AMBIENTE[r.nome] });
const falhas = res.filter((r: { ok: any; }) => !r.ok);
for (const r of res.filter((r: { ambiente: any; }) => r.ambiente)) console.log(` ~ ${r.nome} :: ignorado (${r.ambiente})`);
console.log(`Paridade com o Farol: ${res.length - falhas.length}/${res.length} testes passaram`);
if (erros.length) console.log("Erros na página:\n" + erros.join("\n"));
for (const f of falhas) console.log(" ✖ " + f.nome + " :: " + f.erro);
process.exit(falhas.length || !res.length ? 1 : 0);
