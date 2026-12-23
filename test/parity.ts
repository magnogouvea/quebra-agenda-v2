// Teste de paridade do nucleo portado (roda em Node, sem navegador).
// Confere que os modulos ES carregam e que as regras batem com o sistema atual.
import { CONFIG } from "../src/core/config";
import { QuebraService } from "../src/core/QuebraService";
import { ToaLeitor } from "../src/core/ToaLeitor";

let ok = 0, falhas = 0;
function eq(nome: string, a: number | boolean | null, b: string | number | boolean | null) {
  const pass = JSON.stringify(a) === JSON.stringify(b);
  if (pass) ok++;
  else { falhas++; console.log(`  FALHOU ${nome}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); }
}

// --- faixas de QB% (mesmos limites do config.js) ---
eq("faixa 19 = ok", QuebraService.faixa(19).chave, "ok");
eq("faixa 20 = ok (limite)", QuebraService.faixa(20).chave, "ok");
eq("faixa 24.9 = atencao", QuebraService.faixa(24.9).chave, "atencao");
eq("faixa 26 = alerta", QuebraService.faixa(26).chave, "alerta");
eq("faixa 30 = critico", QuebraService.faixa(30).chave, "critico");
eq("faixa null = null", QuebraService.faixa(null), null);

// --- qb% = quebras / concluidas ---
eq("qb 37/129", Math.round(QuebraService.qb(37, 129)! * 100) / 100, 28.68);
eq("qb sem concluidas", QuebraService.qb(0, 0), null);

// --- expandir: retrato -> atividades (concl/quebra pela regra do TOA) ---
const colunas = ["st", "uf", "cid", "stos", "cb", "janela", "ctr", "os", "tos", "un", "seg", "ativ", "cap"];
const L = (st: string, stos: string, cb: string, janela = "08 - 12", uf = "BA", cid = "SALVADOR") =>
  [st, uf, cid, stos, cb, janela, "30000001", "700001", "1 - ADESAO", "UN-SSA-01", "PME", "Instalacao", "Classe 1"];
const retrato = {
  colunas,
  linhas: [
    L("concluído", "Executada", "409 - SERVICO CONCLUIDO"), // conectado
    L("concluído", "Não Executada", "CLIENTE AUSENTE"),     // quebra
    L("concluído", "Não Executada", "SEM VIABILIDADE"),     // quebra
    L("pendente", "", ""),                                   // em aberto
    L("concluído", "Não Executada", "X", ""),                // concluida SEM janela -> fora da conta
  ],
};
const ativ = QuebraService.expandir(retrato, CONFIG, null);
const m = QuebraService.metricas(ativ);
eq("expandir total", m.total, 5);
eq("expandir concluidas (sem a fora-da-conta)", m.concl, 3);
eq("expandir quebras", m.quebras, 2);
eq("expandir QB%", Math.round((m.qb ?? 0) * 100) / 100, 66.67);

// --- agrupar por cidade ---
const g = QuebraService.agrupar(ativ, "cid", "qb", "(sem cidade)");
eq("agrupar: 1 grupo (SALVADOR)", g.length, 1);
eq("agrupar: chave", g[0].chave, "SALVADOR");

// --- ToaLeitor: COLUNAS tem as chaves esperadas ---
const chaves = new Set(ToaLeitor.COLUNAS.map((c) => c.k));
eq("ToaLeitor tem st/uf/cid/stos/cb", ["st","uf","cid","stos","cb"].every((k) => chaves.has(k)), true);

console.log(`\n${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
