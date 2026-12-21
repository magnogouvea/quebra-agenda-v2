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
