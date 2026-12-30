// Contagem dos códigos de quebra de cada dia importado, para dizer "38%, era 27%".
// O Historico (igual ao do Farol) não guarda códigos; aqui ficam só números por código,
// segmento e regional, neste navegador. Reimportar um dia antigo preenche o dia.
import type { Atividade } from "../types";

type Contagem = Record<string, number>;
export interface DiaMotivos {
  geradoEm: number;
  segmentos: Record<string, Record<string, Contagem>>; // segmento -> regional -> código -> quebras
}
export type DiasMotivos = Record<string, DiaMotivos>;

export const CHAVE_MOTIVOS = "motivos-v2";
const GUARDAR = 15; // dias
export const COMPARAR = 7;

export function contarCodigos(lista: Atividade[]): Contagem {
  const out: Contagem = {};
  for (const a of lista) {
    if (!a.quebra) continue;
    const c = String(a.cb || "").trim();
    out[c] = (out[c] || 0) + 1;
  }
  return out;
}

/** Guarda o dia (vale o arquivo gerado mais tarde) e descarta os mais antigos. Sem mudança, devolve o mesmo objeto. */
export function registrarDia(dias: DiasMotivos, dia: string, geradoEm: number, porSegmento: Record<string, Atividade[]>): DiasMotivos {
  if (!dia || (dias[dia] && dias[dia].geradoEm >= geradoEm)) return dias;
  const segmentos: DiaMotivos["segmentos"] = {};
  for (const [seg, lista] of Object.entries(porSegmento)) {
    const regs: Record<string, Atividade[]> = {};
    for (const a of lista) if (a.regional) (regs[a.regional] ||= []).push(a);
    segmentos[seg] = Object.fromEntries(Object.entries(regs).map(([r, l]) => [r, contarCodigos(l)]));
  }
  const tudo: DiasMotivos = { ...dias, [dia]: { geradoEm, segmentos } };
  return Object.fromEntries(Object.entries(tudo).sort(([a], [b]) => a.localeCompare(b)).slice(-GUARDAR));
}

export function validarDias(v: unknown): DiasMotivos {
  if (!v || typeof v !== "object") return {};
  return Object.fromEntries(Object.entries(v as DiasMotivos).filter(([d, x]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && x && typeof x.segmentos === "object"));
}

export interface LinhaMotivo {
  cod: string;
  n: number;
  pct: number;
  antes: number | null; // % nos dias anteriores; null = não dá para comparar
  acima: boolean; // bem acima do normal
}

/** Motivos de hoje, do maior para o menor, com a parte que tinham nos dias ANTERIORES ao exibido. */
export function compararMotivos(lista: Atividade[], dias: DiasMotivos, dia: string, segmento: string, regional: string) {
  const hoje = contarCodigos(lista);
  const total = Object.values(hoje).reduce((s, n) => s + n, 0);
  const anteriores = Object.keys(dias)
    .filter((d) => d < dia && dias[d].segmentos[segmento]?.[regional])
    .sort()
    .slice(-COMPARAR);
  const soma: Contagem = {};
  let totalAntes = 0;
  for (const d of anteriores)
    for (const [c, n] of Object.entries(dias[d].segmentos[segmento][regional])) {
      soma[c] = (soma[c] || 0) + n;
      totalAntes += n;
    }
  const linhas = Object.entries(hoje)
    .map(([cod, n]): LinhaMotivo => {
      const pct = (n * 100) / total;
      const antes = totalAntes ? ((soma[cod] || 0) * 100) / totalAntes : null;
      // poucas quebras balançam muito o %: só destaca com 5 ou mais e 5 pontos de diferença
      return { cod, n, pct, antes, acima: antes !== null && n >= 5 && pct - antes >= 5 };
    })
    .sort((a, b) => b.n - a.n || a.cod.localeCompare(b.cod, "pt-BR", { numeric: true }));
  // v7.17: fatia de cada código nos dias anteriores (para o "era" por área responsável)
  const antesPorCodigo: Record<string, number> = {};
  if (totalAntes) for (const [c, q] of Object.entries(soma)) antesPorCodigo[c] = (q * 100) / totalAntes;
  return { linhas, total, dias: totalAntes ? anteriores.length : 0, antesPorCodigo };
}
