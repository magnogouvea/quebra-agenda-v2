// Pipeline do Painel — MESMA ordem do sistema atual:
// expandir -> marcarSuspensasReabertas -> marcarReversoes -> filtrar(!repetida)
// -> regional principal -> aplicarSegmento -> filtrar(excluídos)
import { CONFIG, LeitorXlsx, QuebraService as QS, ToaLeitor } from "./domain";
import type { Atividade, Excluidos } from "./types";

// Retrato (colunas + linhas) -> todas as atividades (todas as regionais, sem repetidas)
export function processarRetrato(retrato: any, parceiros: any = null): Atividade[] {
  const lista = QS.expandir(retrato, CONFIG, parceiros);
  QS.marcarSuspensasReabertas(lista);
  QS.marcarReversoes(lista);
  return lista.filter((a: Atividade) => !a.repetida);
}

export const daRegionalPrincipal = (todasGerais: Atividade[]): Atividade[] =>
  todasGerais.filter((a) => a.regional === CONFIG.regiao);

// Aplica segmento + filtros da pessoa
export function aplicar(todas: Atividade[], segmento: string, excluidos: Excluidos) {
  const base: Atividade[] = QS.aplicarSegmento(todas, QS.segmento(segmento));
  const filtrada: Atividade[] = QS.filtrar(base, excluidos);
  return { base, filtrada };
}

// Importa um arquivo .xlsx do TOA pelo leitor por streaming do núcleo
export async function importarXlsx(file: File): Promise<any> {
  const proc = ToaLeitor.novoProcessador(
    { nome: file.name, tamanho: file.size, modificadoEm: file.lastModified },
    CONFIG,
  );
  let uteis: Set<number> | null = null; // leitor espera um Set (não um array)
  await LeitorXlsx.lerLinhas(file, {
    aoLinha: (l: any[]) => proc.linha(l),
    colunasUteis: () => {
      if (!uteis && proc.temCabecalho) uteis = new Set<number>(proc.indicesUteis());
      return uteis;
    },
  });
  return ToaLeitor.ajustarDatas(proc.finalizar());
}

// ---- Retrato de exemplo (determinístico) para rodar sem arquivo real ----
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CIDADES = [
  { cid: "SALVADOR", uf: "BA", peso: 34 },
  { cid: "LAURO DE FREITAS", uf: "BA", peso: 9 },
  { cid: "CAMACARI", uf: "BA", peso: 8 },
  { cid: "FEIRA DE SANTANA", uf: "BA", peso: 11 },
  { cid: "VITORIA DA CONQUISTA", uf: "BA", peso: 7 },
  { cid: "ILHEUS", uf: "BA", peso: 5 },
  { cid: "ITABUNA", uf: "BA", peso: 5 },
  { cid: "JUAZEIRO", uf: "BA", peso: 4 },
  { cid: "ARACAJU", uf: "SE", peso: 9 },
  { cid: "LAGARTO", uf: "SE", peso: 3 },
];
const CB_QUEBRA = ["CLIENTE AUSENTE", "ENDERECO NAO LOCALIZADO", "SEM VIABILIDADE TECNICA", "RECUSA DO CLIENTE", "REDE SEM INFRA"];
const JANELAS = ["08 - 12", "12 - 15", "15 - 18", "08 - 18"];

function escolha(rng: () => number, itens: { peso: number }[]): number {
  const total = itens.reduce((s, x) => s + x.peso, 0);
  let r = rng() * total;
  for (let i = 0; i < itens.length; i++) {
    r -= itens[i].peso;
    if (r <= 0) return i;
  }
  return itens.length - 1;
}

// Gera um RETRATO no formato do ToaLeitor (colunas + linhas) para exercitar o
// pipeline real (expandir, reversões, segmento, filtros) sem um arquivo do TOA.
export function retratoDeExemplo(n = 1600, seed = 42) {
  const rng = mulberry32(seed);
  const colunas = ["st", "uf", "cid", "stos", "cb", "janela", "ctr", "os", "tos", "un", "seg", "ativ", "cap", "ini"];
  const linhas: string[][] = [];
  for (let i = 0; i < n; i++) {
    const c = CIDADES[escolha(rng, CIDADES)];
    const un = `UN-${c.cid.slice(0, 3)}-${String(1 + Math.floor(rng() * 5)).padStart(2, "0")}`;
    const janela = JANELAS[Math.floor(rng() * JANELAS.length)];
    const r = rng();
    let st = "concluído", stos = "Executada", cb = "409 - SERVICO CONCLUIDO", ini = "";
    if (r < 0.82) {
      const h = 8 + Math.floor(rng() * 10), mm = Math.floor(rng() * 60);
      ini = `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      if (rng() < 0.27) {
        stos = "Não Executada";
        cb = CB_QUEBRA[Math.floor(rng() * CB_QUEBRA.length)];
      }
    } else if (r < 0.9) st = "pendente";
    else if (r < 0.945) st = "em rota";
    else if (r < 0.975) st = "iniciado";
    else if (r < 0.99) st = "cancelado";
    else st = "suspenso";
    const concl = st === "concluído";
    linhas.push([
      st, c.uf, c.cid, concl ? stos : "", concl ? cb : "", janela,
      String(30000000 + Math.floor(rng() * 900000)), String(700000 + i),
      "1 - ADESAO", un, "PME", "Instalacao", "Classe 1", ini,
    ]);
  }
  return ToaLeitor.processarMatriz(
    [colunas.map((k) => cabecalhoDe(k)), ...linhas.map((l) => l)],
    { nome: "exemplo.xlsx", tamanho: 0, modificadoEm: Date.now() },
    CONFIG,
  );
}

// chave interna -> cabeçalho do TOA (para o ToaLeitor mapear as colunas de exemplo)
function cabecalhoDe(k: string): string {
  const col = ToaLeitor.COLUNAS.find((c: any) => c.k === k);
  return col ? col.h : k;
}
