// Quem mais quebra (canal ou parceiro), do maior número de quebras para o menor.
import { QuebraService as QS } from "../domain";
import type { Atividade } from "../types";
import { motivoPrincipal, type Motivo } from "./motivo.ts";

export interface LinhaQuem {
  nome: string;
  quebras: number;
  concl: number;
  qb: number | null;
  ofensor: Motivo | null;
}

/** De onde sai o campo. Sem a base de parceiros, o canal vem da coluna "Canal de Venda" do TOA, se houver. */
export function campoCanal(lista: Atividade[]): "grupo" | "canal" | "canalVenda" | null {
  if (lista.some((a) => a.grupo)) return "grupo"; // v7.06: grupo (coluna AJ), remotos juntos
  if (lista.some((a) => a.canal)) return "canal";
  return lista.some((a) => a.canalVenda) ? "canalVenda" : null;
}

export function quemMaisQuebra(lista: Atividade[], campo: string): { linhas: LinhaQuem[]; semNome: number } {
  const nome = (a: Atividade) => String(a[campo] || "").trim();
  const linhas = QS.agrupar(lista.filter(nome), nome, "qb")
    .filter((g: any) => g.quebras)
    .map((g: any): LinhaQuem => ({ nome: g.chave, quebras: g.quebras, concl: g.concl, qb: g.qb, ofensor: motivoPrincipal(g.itens) }))
    .sort((a: LinhaQuem, b: LinhaQuem) => b.quebras - a.quebras || (b.qb ?? 0) - (a.qb ?? 0) || a.nome.localeCompare(b.nome, "pt-BR"));
  return { linhas, semNome: lista.filter((a) => a.quebra && !nome(a)).length };
}
