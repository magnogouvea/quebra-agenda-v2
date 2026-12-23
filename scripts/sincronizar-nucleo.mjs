// Sincroniza o NÚCLEO de regras (src/core/*.js) a partir do Farol atual.
//
//   node scripts/sincronizar-nucleo.mjs <pasta do Farol>/quebra-agenda-deploy
//
// O Farol é feito de scripts clássicos (variáveis globais). Aqui cada arquivo vira um
// módulo ES: o que ele declara no topo é exportado, e o que ele usa dos outros é importado.
// Assim as regras do v2 são EXATAMENTE as do Farol (mesmo código), sem reescrever à mão.
//
// Este repositório é PÚBLICO: dados internos NÃO vêm junto.
//   - config.js: os hashes de senha ficam vazios;
//   - enderecos-alarme.js: a lista de endereços e as regras de acesso ficam vazias.
//
// Os arquivos gerados começam com "GERADO" — não edite à mão: rode o script de novo.
//
// CONVERTIDOS para TypeScript (scripts/convertidos.json): não são mais copiados. O
// script guarda o hash do arquivo do Farol usado na conversão e PARA COM ERRO quando
// ele muda lá — aí a mudança tem de ser levada ao .ts à mão. Depois de levar:
//   node scripts/sincronizar-nucleo.mjs <pasta> --aceitar Historico
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const origem = process.argv[2];
const aceitar = new Set(process.argv.includes("--aceitar") ? process.argv.slice(process.argv.indexOf("--aceitar") + 1) : []);
if (!origem || !fs.existsSync(path.join(origem, "js", "config.js"))) {
  console.error("Uso: node scripts/sincronizar-nucleo.mjs <pasta quebra-agenda-deploy do Farol>");
  process.exit(1);
}
const destino = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "src", "core");

// arquivo do Farol -> nome no v2
const ARQUIVOS = {
  "js/config.js": "config.js",
  "js/utils.js": "utils.js",
  "js/enderecos-alarme.js": "enderecos-alarme.js",
  "js/codigos-tecnicos.js": "codigos-tecnicos.js",
  "js/components/Textos.js": "Textos.js",
  "js/services/ToaLeitor.js": "ToaLeitor.js",
  "js/services/LeitorXlsx.js": "LeitorXlsx.js",
  "js/services/BaseParceiros.js": "BaseParceiros.js",
  "js/services/BaseQualificados.js": "BaseQualificados.js",
  "js/services/BaseReincidentes.js": "BaseReincidentes.js",
  "js/services/Alarme.js": "Alarme.js",
  "js/services/QuebraService.js": "QuebraService.js",
  "js/services/BacklogService.js": "BacklogService.js",
  "js/services/ProducaoService.js": "ProducaoService.js",
  "js/services/Historico.js": "Historico.js",
  "js/services/Dashboard.js": "Dashboard.js",
  "js/services/NomesTec.js": "NomesTec.js",
  "js/services/Nuvem.js": "Nuvem.js",
  "js/services/ToaStorage.js": "ToaStorage.js",
  "js/services/Acesso.js": "Acesso.js",
  "js/services/Auth.js": "Auth.js",
  "js/services/AgendaD1.js": "AgendaD1.js",
  "js/services/Capacidade.js": "Capacidade.js",
  "js/services/Antiquebra.js": "Antiquebra.js",
  "js/services/ArquivoBruto.js": "ArquivoBruto.js",
  "js/services/PastaToa.js": "PastaToa.js",
  "js/services/Visitas.js": "Visitas.js",
  "js/services/ResumoDia.js": "ResumoDia.js",
};

// Regras já convertidas para TypeScript: { "Historico": { farol, sha256, versao } }
const arqConvertidos = path.resolve(destino, "..", "..", "scripts", "convertidos.json");
const convertidos = fs.existsSync(arqConvertidos) ? JSON.parse(fs.readFileSync(arqConvertidos, "utf8")) : {};
const convertido = (nome) => convertidos[nome.replace(/\.js$/, "")];
// hash da regra no Farol; linhas em "ignorar" (ex.: a do APP_VERSION) não contam
const hash = (txt, ignorar = []) =>
  crypto
    .createHash("sha256")
    .update(ignorar.reduce((t, re) => t.replace(new RegExp(re, "gm"), ""), txt))
    .digest("hex");

const ler = (rel) => fs.readFileSync(path.join(origem, rel), "utf8");
const versao = (/APP_VERSION\s*=\s*"([^"]+)"/.exec(ler("js/utils.js")) || [])[1] || "?";

// 1) o que cada arquivo declara no topo (coluna 0)
const DECL = /^(?:async\s+)?(?:const|let|var|class|function\*?)\s+([A-Za-z_$][\w$]*)/gm;
const fontes = {};
const declara = {};
for (const [rel, nome] of Object.entries(ARQUIVOS)) {
  const txt = ler(rel);
  fontes[nome] = txt;
  declara[nome] = [...txt.matchAll(DECL)].map((m) => m[1]);
}
const dono = {};
for (const [nome, ids] of Object.entries(declara)) for (const id of ids) dono[id] ??= nome;

// 2) limpeza do que não pode ir para um repositório público
function limpar(nome, txt) {
  if (nome === "config.js") return txt.replace(/senhaHash:\s*"[0-9a-fA-F]*"/g, 'senhaHash: ""');
  if (nome === "enderecos-alarme.js") {
    const cab = txt.slice(0, txt.indexOf("const ENDERECOS_ALARME"));
    return (
      cab +
      "// v2 (repositório público): a lista de endereços de alarme e as regras de acesso\n" +
      "// são dados internos e ficam SÓ no Farol. Aqui elas vêm vazias.\n" +
      "const ENDERECOS_ALARME = [];\n\nconst REGRAS_ALARME = {};\n"
    );
  }
  return txt;
}

// tira comentários e textos para achar só os nomes USADOS de verdade
function semTextos(txt) {
  return txt
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1")
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""');
}

fs.mkdirSync(destino, { recursive: true });
const mudaramNoFarol = [];
for (const [rel, nome] of Object.entries(ARQUIVOS)) {
  const conv = convertido(nome);
  if (conv) {
    const h = hash(fontes[nome], conv.ignorar);
    if (aceitar.has(nome.replace(/\.js$/, ""))) Object.assign(conv, { sha256: h, versao });
    else if (h !== conv.sha256) mudaramNoFarol.push(`${nome.replace(/\.js$/, ".ts")} (convertido do Farol v${conv.versao}; ${rel} mudou)`);
    continue; // o .ts é mantido à mão
  }
  let txt = limpar(nome, fontes[nome]).replace(/^\s*"use strict";\s*$/m, "");
  const meus = new Set([...txt.matchAll(DECL)].map((m) => m[1]));
  const codigo = semTextos(txt);
  const imports = {};
  for (const [id, de] of Object.entries(dono)) {
    if (de === nome || meus.has(id)) continue;
    if (new RegExp(`(?<![\\w$.])${id.replace(/\$/g, "\\$")}(?![\\w$])`).test(codigo)) (imports[de] ??= []).push(id);
  }
  const cab =
    `// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v${versao} (${rel}).\n` +
    `// Não edite à mão: mude no Farol e rode o script de novo.\n` +
    "/* eslint-disable */\n// @ts-nocheck\n";
  const imp = Object.entries(imports)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([de, ids]) => `import { ${ids.sort().join(", ")} } from "./${convertido(de) ? de.replace(/\.js$/, "") : de}";`)
    .join("\n");
  const exp = meus.size ? `\nexport { ${[...meus].join(", ")} };\n` : "\n";
  fs.writeFileSync(path.join(destino, nome), cab + (imp ? imp + "\n" : "") + txt.trimEnd() + "\n" + exp);
}
// Versão do Farol (vem do js/utils.js), num módulo à parte: a utils já está em
// TypeScript, mas a versão continua acompanhando o Farol a cada sincronização.
fs.writeFileSync(
  path.join(destino, "versao-farol.js"),
  `// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v${versao} (APP_VERSION de js/utils.js).\n` +
    `// Não edite à mão: mude no Farol e rode o script de novo.\n` +
    `export const APP_VERSION = ${JSON.stringify(versao)}; // histórico de versões: CHANGELOG.txt do Farol\n`,
);

// CSS do Farol (mesma identidade visual): public/css/
const CSS = ["tema.css", "base.css", "quebra.css", "backlog.css"];
const destCss = path.resolve(destino, "..", "..", "public", "css");
fs.mkdirSync(destCss, { recursive: true });
for (const c of CSS)
  fs.writeFileSync(
    path.join(destCss, c),
    `/* GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v${versao} (css/${c}). Não edite à mão. */\n` + fs.readFileSync(path.join(origem, "css", c), "utf8"),
  );

// SheetJS do Farol (exportar Excel), carregado sob demanda: public/vendor/sheetjs/
const destXlsx = path.resolve(destino, "..", "..", "public", "vendor", "sheetjs");
fs.mkdirSync(destXlsx, { recursive: true });
for (const f of ["xlsx.full.min.js", "LICENSE"]) fs.copyFileSync(path.join(origem, "vendor", "sheetjs", f), path.join(destXlsx, f));

if (aceitar.size) fs.writeFileSync(arqConvertidos, JSON.stringify(convertidos, null, 2) + "\n");
const nConv = Object.keys(ARQUIVOS).filter((rel) => convertido(ARQUIVOS[rel])).length;
console.log(
  `Núcleo sincronizado com o Farol v${versao}: ${Object.keys(ARQUIVOS).length - nConv} arquivos em src/core/` +
    (nConv ? ` (+${nConv} já em TypeScript)` : "") +
    ` e ${CSS.length} CSS em public/css/.`,
);
if (mudaramNoFarol.length) {
  console.error(
    "\n⚠ Regras já convertidas para TypeScript MUDARAM no Farol — leve a mudança ao .ts à mão:\n" +
      mudaramNoFarol.map((m) => "   - " + m).join("\n") +
      "\n  Depois rode de novo com --aceitar <Nome> (ex.: --aceitar Historico).",
  );
  process.exit(1);
}
