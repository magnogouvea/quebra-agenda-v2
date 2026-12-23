// Pipeline do Painel — MESMA ordem do sistema atual:
// expandir -> marcarSuspensasReabertas -> marcarReversoes -> filtrar(!repetida)
// -> regional principal -> aplicarSegmento -> filtrar(excluídos)
import { CONFIG, LeitorXlsx, QuebraService as QS, ToaLeitor } from "./domain";
import { garantirXLSX } from "./painel/excel";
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

const errosDoArquivo = /^(Não encontrei a coluna|Faltam colunas|A planilha)/;

/**
 * Lê o arquivo do TOA — MESMA lógica do lerArquivo (js/painel/importacao.js) do Farol:
 * 1) leitor rápido por streaming (.xlsx/.xlsm), com a data/hora em que o TOA gerou o arquivo;
 * 2) se ele falhar (ou .xls antigo / .csv), o SheetJS ("modo compatível").
 */
export async function lerArquivo(file: File, progresso: (f: number | null, texto?: string) => void = () => {}): Promise<any> {
  const arquivo = { nome: file.name, tamanho: file.size, modificadoEm: file.lastModified };
  if (/\.xls[xm]$/i.test(file.name) && LeitorXlsx.suportado()) {
    try {
      const proc = ToaLeitor.novoProcessador(arquivo);
      let uteis: Set<number> | null = null; // o leitor espera um Set (não um array)
      const { geradoEm } = await LeitorXlsx.lerLinhas(file, {
        aoLinha: (l: any[]) => proc.linha(l),
        colunasUteis: () => {
          if (!uteis && proc.temCabecalho) uteis = new Set<number>(proc.indicesUteis());
          return uteis;
        },
        aoProgresso: (f: number) => progresso(f * 0.95, `Lendo o arquivo… ${Math.round(f * 100)}%`),
      });
      // Data/hora em que o TOA gerou o arquivo (gravada dentro do .xlsx)
      if (geradoEm && geradoEm > Date.UTC(2015, 0, 1) && geradoEm < Date.now() + 86400000) arquivo.modificadoEm = geradoEm;
      const r = proc.finalizar();
      r.arquivo.modificadoEm = arquivo.modificadoEm;
      return ToaLeitor.ajustarDatas(r);
    } catch (e: any) {
      if (errosDoArquivo.test(e?.message || "")) throw e;
      console.warn("Leitor rápido falhou, usando o SheetJS:", e);
    }
  }
  // sem a hora de dentro do .xlsx vale a data do arquivo, que já é a certa: guarda do mesmo
  // jeito que a de dentro do .xlsx (veja horaDoToa em core/utils)
  arquivo.modificadoEm += new Date(arquivo.modificadoEm).getTimezoneOffset() * 60000;
  progresso(0.2, "Lendo o arquivo (modo compatível, pode demorar)…");
  const XLSX = await garantirXLSX();
  await new Promise((r) => setTimeout(r, 30));
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array", dense: true, cellDates: true, cellText: false, cellNF: false });
  const matriz = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
  return ToaLeitor.ajustarDatas(ToaLeitor.processarMatriz(matriz, arquivo));
}
