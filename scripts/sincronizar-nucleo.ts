// Confere o NÚCLEO de regras (src/core/*.ts) com o Farol atual e traz o que é só cópia.
//
//   npm run sincronizar                      (Farol em ../quebra-agenda/quebra-agenda-deploy)
//   tsx scripts/sincronizar-nucleo.ts <pasta quebra-agenda-deploy do Farol> [--aceitar Nome ...]
//
// Todo o núcleo do v2 é TypeScript, convertido à mão a partir dos scripts do Farol (que é JS
// clássico, com variáveis globais). scripts/convertidos.json guarda, para cada módulo, o hash
// do arquivo do Farol usado na conversão. Este script:
//   1. PARA COM ERRO quando algum desses arquivos mudou no Farol: a mudança tem de ser levada
//      ao .ts à mão; depois rode de novo com --aceitar <Nome> (ex.: --aceitar BacklogService);
//   2. gera src/core/versao-farol.ts (APP_VERSION do Farol);
//   3. copia o CSS do Farol (mesma identidade visual) para public/css/;
//   4. se o Farol ganhou um módulo NOVO, cria o .ts dele (ainda sem tipos, com @ts-nocheck e
//      as importações certas) e avisa: ele precisa ser convertido como os outros.
//
// Este repositório é PÚBLICO: dados internos NÃO vêm junto. Os hashes de senha do config e a
// lista de endereços de alarme ficam vazios aqui, e o script confere isso no fim.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface Convertido {
  farol: string; // caminho no Farol (ex.: js/services/Historico.js)
  sha256: string; // hash do arquivo do Farol usado na conversão
  versao: string; // versão do Farol daquela conversão
  ignorar?: string[]; // linhas (regex) que não contam no hash (ex.: a do APP_VERSION)
}

const args = process.argv.slice(2);
const origem = args[0];
const iAceitar = args.indexOf("--aceitar");
const aceitar = new Set(iAceitar >= 0 ? args.slice(iAceitar + 1) : []);
if (!origem || !fs.existsSync(path.join(origem, "js", "config.js"))) {
  console.error("Uso: tsx scripts/sincronizar-nucleo.ts <pasta quebra-agenda-deploy do Farol> [--aceitar Nome ...]");
  process.exit(1);
}
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destino = path.join(raiz, "src", "core");

// arquivo do Farol -> módulo no v2 (src/core/<Nome>.ts)
const ARQUIVOS: Record<string, string> = {
  "js/config.js": "config",
  "js/utils.js": "utils",
  "js/enderecos-alarme.js": "enderecos-alarme",
  "js/codigos-tecnicos.js": "codigos-tecnicos",
  "js/components/Textos.js": "Textos",
  "js/services/ToaLeitor.js": "ToaLeitor",
  "js/services/LeitorXlsx.js": "LeitorXlsx",
  "js/services/BaseParceiros.js": "BaseParceiros",
  "js/services/BaseQualificados.js": "BaseQualificados",
  "js/services/BaseReincidentes.js": "BaseReincidentes",
  "js/services/Alarme.js": "Alarme",
  "js/services/QuebraService.js": "QuebraService",
  "js/services/BacklogService.js": "BacklogService",
  "js/services/ProducaoService.js": "ProducaoService",
  "js/services/Historico.js": "Historico",
  "js/services/Dashboard.js": "Dashboard",
  "js/services/NomesTec.js": "NomesTec",
  "js/services/Nuvem.js": "Nuvem",
  "js/services/ToaStorage.js": "ToaStorage",
  "js/services/Acesso.js": "Acesso",
  "js/services/Auth.js": "Auth",
  "js/services/AgendaD1.js": "AgendaD1",
  "js/services/Capacidade.js": "Capacidade",
  "js/services/Antiquebra.js": "Antiquebra",
  "js/services/ArquivoBruto.js": "ArquivoBruto",
  "js/services/PastaToa.js": "PastaToa",
  "js/services/Visitas.js": "Visitas",
  "js/services/ResumoDia.js": "ResumoDia",
};

const arqConvertidos = path.join(raiz, "scripts", "convertidos.json");
const convertidos: Record<string, Convertido> = JSON.parse(fs.readFileSync(arqConvertidos, "utf8"));
// hash da regra no Farol; linhas em "ignorar" não contam
const hash = (txt: string, ignorar: string[] = []) =>
  crypto
    .createHash("sha256")
    .update(ignorar.reduce((t, re) => t.replace(new RegExp(re, "gm"), ""), txt))
    .digest("hex");

const ler = (rel: string) => fs.readFileSync(path.join(origem, rel), "utf8");
const versao = (/APP_VERSION\s*=\s*"([^"]+)"/.exec(ler("js/utils.js")) || [])[1] || "?";

// 1) o que cada arquivo do Farol declara no topo (coluna 0): para montar as importações
const DECL = /^(?:async\s+)?(?:const|let|var|class|function\*?)\s+([A-Za-z_$][\w$]*)/gm;
const fontes: Record<string, string> = {};
const dono: Record<string, string> = {};
for (const [rel, nome] of Object.entries(ARQUIVOS)) {
  fontes[nome] = ler(rel);
  for (const m of fontes[nome].matchAll(DECL)) dono[m[1]] ??= nome;
}

// tira comentários e textos para achar só os nomes USADOS de verdade
const semTextos = (txt: string) =>
  txt
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1")
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""');

/** Módulo NOVO do Farol: vira .ts com as importações, ainda sem tipos. */
function gerarNovo(rel: string, nome: string) {
  const txt = fontes[nome].replace(/^\s*"use strict";\s*$/m, "");
  const meus = new Set([...txt.matchAll(DECL)].map((m) => m[1]));
  const codigo = semTextos(txt);
  const imports: Record<string, string[]> = {};
  for (const [id, de] of Object.entries(dono)) {
    if (de === nome || meus.has(id)) continue;
    if (new RegExp(`(?<![\\w$.])${id.replace(/\$/g, "\\$")}(?![\\w$])`).test(codigo)) (imports[de] ??= []).push(id);
  }
  const imp = Object.entries(imports)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([de, ids]) => `import { ${ids.sort().join(", ")} } from "./${de}";`)
    .join("\n");
  const cab =
    `// GERADO por scripts/sincronizar-nucleo.ts a partir do Farol v${versao} (${rel}).\n` +
    `// Módulo novo, AINDA SEM TIPOS: converta como os outros (tire o @ts-nocheck) e registre\n` +
    `// em scripts/convertidos.json rodando "npm run sincronizar -- --aceitar ${nome}".\n` +
    "// @ts-nocheck\n";
  const exp = meus.size ? `\nexport { ${[...meus].join(", ")} };\n` : "\n";
  fs.writeFileSync(path.join(destino, `${nome}.ts`), cab + (imp ? imp + "\n" : "") + txt.trimEnd() + "\n" + exp);
}

fs.mkdirSync(destino, { recursive: true });
const mudaramNoFarol: string[] = [];
const novos: string[] = [];
for (const [rel, nome] of Object.entries(ARQUIVOS)) {
  const conv = convertidos[nome];
  if (!conv) {
    if (aceitar.has(nome)) {
      convertidos[nome] = { farol: rel, sha256: hash(fontes[nome]), versao };
      continue;
    }
    if (!fs.existsSync(path.join(destino, `${nome}.ts`))) gerarNovo(rel, nome);
    novos.push(`${nome}.ts (${rel})`);
    continue;
  }
  const h = hash(fontes[nome], conv.ignorar);
  if (aceitar.has(nome)) Object.assign(conv, { sha256: h, versao });
  else if (h !== conv.sha256) mudaramNoFarol.push(`${nome}.ts (convertido do Farol v${conv.versao}; ${rel} mudou)`);
}

// Versão do Farol (vem do js/utils.js): acompanha o Farol a cada sincronização.
fs.writeFileSync(
  path.join(destino, "versao-farol.ts"),
  `// GERADO por scripts/sincronizar-nucleo.ts a partir do Farol (APP_VERSION de js/utils.js).\n` +
    `// Não edite à mão: rode "npm run sincronizar".\n` +
    `export const APP_VERSION = ${JSON.stringify(versao)}; // histórico de versões: CHANGELOG.txt do Farol\n`,
);

// CSS do Farol (mesma identidade visual): public/css/
// vidro*.css: visual "Liquid Glass" (Farol v6.94), só vale com html[data-vidro="on"] (src/ui/tema.ts)
const CSS = ["tema.css", "base.css", "quebra.css", "backlog.css", "vidro.css", "vidro-moldura.css", "vidro-painel.css", "vidro-paginas.css", "vidro-liquido.css", "vidro-liquido-moldura.css", "vidro-liquido-painel.css", "vidro-desempenho.css"];
const destCss = path.join(raiz, "public", "css");
fs.mkdirSync(destCss, { recursive: true });
for (const c of CSS)
  fs.writeFileSync(
    path.join(destCss, c),
    `/* GERADO por scripts/sincronizar-nucleo.ts a partir do Farol v${versao} (css/${c}). Não edite à mão. */\n` +
      fs.readFileSync(path.join(origem, "css", c), "utf8"),
  );

if (aceitar.size) fs.writeFileSync(arqConvertidos, JSON.stringify(convertidos, null, 2) + "\n");

// Repositório público: nada de dado interno no núcleo.
const vazamentos: string[] = [];
if (/senhaHash:\s*"[^"]+"/.test(fs.readFileSync(path.join(destino, "config.ts"), "utf8"))) vazamentos.push("config.ts tem hash de senha");
if (!/const ENDERECOS_ALARME(?::[^=]+)? = \[\];/.test(fs.readFileSync(path.join(destino, "enderecos-alarme.ts"), "utf8")))
  vazamentos.push("enderecos-alarme.ts tem endereços");

console.log(`Núcleo conferido com o Farol v${versao}: ${Object.keys(convertidos).length} módulos em TypeScript e ${CSS.length} CSS em public/css/.`);
if (novos.length)
  console.error("\n⚠ Módulos NOVOS no Farol, criados ainda sem tipos — converta e aceite:\n" + novos.map((m) => "   - " + m).join("\n"));
if (mudaramNoFarol.length)
  console.error(
    "\n⚠ Regras MUDARAM no Farol — leve a mudança ao .ts à mão:\n" +
      mudaramNoFarol.map((m) => "   - " + m).join("\n") +
      "\n  Depois rode de novo com --aceitar <Nome> (ex.: npm run sincronizar -- --aceitar Historico).",
  );
if (vazamentos.length) console.error("\n✖ DADO INTERNO no repositório público: " + vazamentos.join("; ") + ". Apague antes de subir.");
if (novos.length || mudaramNoFarol.length || vazamentos.length) process.exit(1);
