// Regras do topo do Painel ("o dia em uma olhada"). Só contas, sem tela: o componente é o
// ResumoDia.tsx e os testes estão em test/resumo-dia.mjs.
import { CONFIG, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";

const pl = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

/**
 * Distância até o limite da faixa, em quebras (mais fácil de agir do que em pontos de QB%):
 *  - fora do OK: quantas quebras estão acima do limite da faixa melhor;
 *  - no OK: quantas quebras seguidas ainda cabem antes de sair dele.
 */
export function distanciaDoLimite(quebras: number, concl: number) {
  if (!concl) return null;
  const faixas = CONFIG.faixas as { ate: number }[];
  const indice = (q: number, c: number) => faixas.indexOf(QS.faixa((q * 100) / c));
  const i = indice(quebras, concl);
  if (i > 0) {
    let n = 1;
    while (n < quebras && indice(quebras - n, concl) >= i) n++;
    return { tipo: "acima" as const, n, limite: faixas[i - 1].ate };
  }
  let n = 0;
  while (indice(quebras + n + 1, concl + n + 1) === 0) n++;
  return { tipo: "folga" as const, n, limite: faixas[0].ate };
}

export function textoDoLimite(quebras: number, concl: number): { forte: string; resto: string } | null {
  const d = distanciaDoLimite(quebras, concl);
  if (!d) return null;
  if (d.tipo === "acima") return { forte: pl(d.n, "quebra acima", "quebras acima"), resto: `do limite de ${d.limite}%` };
  if (!d.n) return { forte: "No limite:", resto: `a próxima quebra passa de ${d.limite}%` };
  return { forte: `${d.n === 1 ? "Cabe" : "Cabem"} mais ${pl(d.n, "quebra", "quebras")}`, resto: `antes de passar de ${d.limite}%` };
}

export interface Parte {
  id: string;
  rotulo: string;
  cor: string;
  n: number;
  filtro: (a: Atividade) => boolean;
}

/**
 * O dia dividido em partes que SOMAM o total (cada atividade está em uma só).
 * Cancelada que conta no QB% já é quebra (regra do núcleo); as que não contam (VT, sem
 * janela...) ficam em "Fora da conta".
 */
export function partesDoDia(lista: Atividade[]): Parte[] {
  const st = (id: string) => (a: Atividade) => !a.concl && a.st === id;
  const info = (id: string) => QS.infoStatus(id) as { rotulo: string; cor: string };
  const abertas = ["iniciado", "em rota", "pendente", "suspenso"];
  const partes: Omit<Parte, "n">[] = [
    { id: "conectados", rotulo: "Conectadas", cor: "var(--faixa-ok)", filtro: (a) => a.concl && !a.quebra },
    { id: "quebras", rotulo: "Quebras", cor: "var(--faixa-critico)", filtro: (a) => a.concl && a.quebra },
    ...abertas.map((id) => ({ id, rotulo: info(id).rotulo, cor: info(id).cor, filtro: st(id) })),
    { id: "fora", rotulo: "Fora da conta", cor: "var(--faixa-vazio)", filtro: (a) => !a.concl && !abertas.includes(a.st) },
  ];
  const sempre = new Set(["conectados", "quebras", "pendente"]);
  return partes.map((p) => ({ ...p, n: lista.filter(p.filtro).length })).filter((p) => p.n || sempre.has(p.id));
}

/** "08 - 12" ou "08:00 - 12:30" -> fim em minutos do dia (720, 750); sem janela -> null. */
export function fimDaJanela(janela: unknown): number | null {
  const m = /^\s*\d{1,2}(?::\d{2})?\s*-\s*(\d{1,2})(?::(\d{2}))?/.exec(String(janela || ""));
  return m ? Number(m[1]) * 60 + Number(m[2] || 0) : null;
}

/**
 * Hora do dia a que os dados se referem, em minutos. Vale a hora em que o TOA GEROU o
 * arquivo, não a de agora: depois dela não sabemos o que mudou. Arquivo gerado em dia
 * posterior ao das atividades = o dia já acabou; em dia anterior = ainda não começou.
 */
export function minutoDosDados(diaAtividades: string, geradoEm: number): number | null {
  if (!diaAtividades || !geradoEm) return null;
  const d = new Date(geradoEm);
  const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (dia > diaAtividades) return 24 * 60;
  if (dia < diaAtividades) return -1;
  return d.getHours() * 60 + d.getMinutes();
}

// Iniciada não entra: o técnico já está no cliente.
const porIniciar = (a: Atividade) => !a.concl && (a.st === "pendente" || a.st === "em rota");

/** Filtros do "Precisa de ação" para a hora dos dados. */
export function filtrosDeAcao(minuto: number | null) {
  const falta = (a: Atividade) => {
    const fim = fimDaJanela(a.janela);
    return minuto === null || fim === null ? null : fim - minuto;
  };
  return {
    vencidas: (a: Atividade) => porIniciar(a) && (falta(a) ?? 1) <= 0,
    vencendo: (a: Atividade) => {
      const f = porIniciar(a) ? falta(a) : null;
      return f !== null && f > 0 && f <= 60;
    },
    reincidentes: (a: Atividade) => !!a.reinc && !a.concl && ["pendente", "em rota", "iniciado"].includes(a.st),
  };
}

/** "agora", "há 8 min", "há 2 h 05" (só para o mesmo dia); senão null. */
export function haQuanto(ms: number, agora = Date.now()): string | null {
  const min = Math.floor((agora - ms) / 60000);
  if (min < 0 || new Date(ms).toDateString() !== new Date(agora).toDateString()) return null;
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  return `há ${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")}` : ""}`;
}
