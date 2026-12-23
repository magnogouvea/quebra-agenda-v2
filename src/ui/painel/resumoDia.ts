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

/** 48 -> "48 min"; 125 -> "2 h 05". */
export const minutoTexto = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`);

/** Cada janela com o prazo (na hora dos dados), as que nem começaram e a divisão por situação. */
export function janelasDoDia(lista: Atividade[], minuto: number | null) {
  const nomes: string[] = QS.ordenarJanelas([...new Set(lista.map((a) => a.janela || "Sem janela"))]);
  const modelo = partesDoDia(lista);
  return nomes.map((janela) => {
    const itens = lista.filter((a) => (a.janela || "Sem janela") === janela);
    const fim = fimDaJanela(janela);
    return {
      janela,
      total: itens.length,
      falta: fim === null || minuto === null || minuto < 0 ? null : fim - minuto,
      paradas: itens.filter(porIniciar).length,
      parada: porIniciar,
      partes: modelo.map((p) => ({ ...p, n: itens.filter(p.filtro).length })),
    };
  });
}

/**
 * Meta para o fim do dia: das atividades ainda abertas, quantas podem quebrar sem passar do
 * limite (o da faixa logo abaixo da atual; no OK, o próprio OK). Não é previsão: supõe só que
 * todas as abertas serão baixadas.
 */
export function metaDoDia(lista: Atividade[]) {
  const m = QS.metricas(lista);
  const abertas = lista.filter((a) => !a.concl && a.janela && ["pendente", "em rota", "iniciado"].includes(a.st)).length;
  const d = distanciaDoLimite(m.quebras, m.concl);
  if (!d || !abertas) return null;
  const fim = m.concl + abertas;
  // mesma conta da faixa (QB% com 2 casas), para não discordar dela na borda
  const cabe = (q: number) => Math.round((q * 10000) / fim) / 100 <= d.limite;
  let total = Math.floor((d.limite * fim) / 100);
  while (cabe(total + 1)) total++;
  return { limite: d.limite, abertas, podem: total - m.quebras };
}

export function textoDaMeta(lista: Atividade[]): string | null {
  const x = metaDoDia(lista);
  if (!x) return null;
  if (x.podem < 0) return `Mesmo sem mais nenhuma quebra, o dia fecha acima de ${x.limite}%.`;
  if (x.podem >= x.abertas) return `O dia já fecha em até ${x.limite}%, mesmo que as ${x.abertas.toLocaleString("pt-BR")} abertas quebrem.`;
  if (!x.podem) return `Para fechar em até ${x.limite}%, nenhuma das ${x.abertas.toLocaleString("pt-BR")} abertas pode quebrar.`;
  return `Para fechar o dia em até ${x.limite}%, ${x.podem === 1 ? "só pode quebrar 1" : `podem quebrar no máximo ${x.podem.toLocaleString("pt-BR")}`} das ${x.abertas.toLocaleString("pt-BR")} abertas.`;
}
