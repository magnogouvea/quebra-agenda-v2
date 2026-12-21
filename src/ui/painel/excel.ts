// Exportar para Excel — versão TS do js/painel/exportar.js do Farol (mesmas colunas,
// mesmo nome de arquivo). LGPD: só o login do técnico.
// O SheetJS (public/vendor/sheetjs, copiado do Farol) só é baixado no primeiro clique.
import { BaseReincidentes } from "../../core/BaseReincidentes.js";
import { Historico } from "../../core/Historico";
import { showToast } from "../../core/utils";
import { fmtNum, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";

type A = Atividade & Record<string, any>;

/** Uma atividade -> linha da planilha (igual ao linhaExcel do Farol). */
export function linhaExcel(a: A): Record<string, unknown> {
  return {
    Status: QS.infoStatus(a.st).curto,
    "Status no TOA": a.stToa || a.st,
    Quebra: a.quebra ? "SIM" : "NÃO",
    Revertida: a.revertida ? "SIM" : "",
    Reincidente: a.reinc ? BaseReincidentes.resumoCompleto(a.reinc) : "",
    "IP FIXO": a.ipfixo || "",
    Qualificado: a.qualificado ? "SIM" : "",
    "Observação (qualificação)": a.qualificado ? a.qualificado.obs : "",
    "Endereço de alarme": a.alarme || "",
    "Regra de acesso": a.alarmeRegra || "",
    "Fora da regra de acesso": a.alarmeFora || "",
    "Voltou de quebra": a.quebraAntes ? `SIM (${a.quebraAntes.janela || ""} · ${a.quebraAntes.cb || ""})` : "",
    Contrato: a.ctr,
    "O.S": a.os,
    Regional: a.regional,
    UF: a.uf,
    Cidade: a.cid,
    Subcluster: a.subcluster,
    "U.N": a.un,
    Login: a.login,
    Janela: a.janela,
    "Início": a.ini,
    Fim: a.fim,
    "Tipo de atividade": a.ativ,
    "Tipo O.S 1": a.tos,
    "Status O.S 1": a.stos,
    "Cód. de baixa": a.cb,
    "Segmentação": a.seg,
    Capacidade: a.cap,
    "Endereço": a.endCompleto,
    Parceiro: a.parceiro,
    "Canal de venda": a.canal || "",
    Subgrupo: a.subgrupo,
  };
}

export function nomeArquivoExcel(base: string, dataRef?: string): string {
  const dia = Historico.diaIso(dataRef) || new Date().toISOString().slice(0, 10);
  const limpo = String(base)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return `${limpo}_${dia}.xlsx`;
}

let carregando: Promise<any> | null = null;
export function garantirXLSX(): Promise<any> {
  const w = window as any;
  if (w.XLSX) return Promise.resolve(w.XLSX);
  carregando ??= new Promise((ok, falha) => {
    const s = document.createElement("script");
    s.src = `${import.meta.env.BASE_URL}vendor/sheetjs/xlsx.full.min.js`;
    s.onload = () => (w.XLSX ? ok(w.XLSX) : falha(new Error("SheetJS não carregou")));
    s.onerror = () => {
      carregando = null;
      falha(new Error("não consegui baixar o SheetJS"));
    };
    document.head.appendChild(s);
  });
  return carregando;
}

export async function baixarExcel(linhas: Record<string, unknown>[], nomeAba: string, nomeArquivo: string) {
  if (!linhas.length) {
    showToast("Não há linhas para exportar.", "warning");
    return;
  }
  try {
    const XLSX = await garantirXLSX();
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(linhas);
    // largura das colunas pelo maior texto (até 50 caracteres)
    const cols = Object.keys(linhas[0]);
    ws["!cols"] = cols.map((c) => ({
      wch: Math.min(50, Math.max(c.length, ...linhas.slice(0, 500).map((l) => String(l[c] ?? "").length)) + 2),
    }));
    XLSX.utils.book_append_sheet(wb, ws, nomeAba.slice(0, 31));
    XLSX.writeFile(wb, nomeArquivo);
    showToast(`${fmtNum(linhas.length)} linha(s) exportada(s).`, "success", "Excel gerado");
  } catch (e: any) {
    showToast("Não foi possível gerar o Excel: " + (e?.message || e), "danger");
  }
}
