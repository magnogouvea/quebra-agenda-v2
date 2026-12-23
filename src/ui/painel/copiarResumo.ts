// "Copiar resumo": texto curto do que está na tela, para colar no WhatsApp ou Teams.
// Só totais: nada de contrato, endereço ou técnico.
import { fmtHora, fmtNum, fmtPct } from "../../core/utils";
import { CONFIG, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";
import { contarCodigos } from "./diasMotivos.ts";
import { codigoFrase } from "./motivo.ts";
import { filtrosDeAcao, minutoDosDados, textoDaMeta, textoDoLimite } from "./resumoDia.ts";

export function montarResumo({ lista, dia, gerado, regional, segmento, temFiltro }: { lista: Atividade[]; dia: string; gerado: number; regional: string; segmento: string; temFiltro: boolean }): string {
  const m = QS.metricas(lista);
  const st = (id: string) => lista.filter((a) => !a.concl && a.st === id).length;
  const minuto = minutoDosDados(dia, gerado);
  const noDia = minuto !== null && minuto >= 0 && minuto < 1440;
  const data = dia ? dia.split("-").reverse().slice(0, 2).join("/") : "";
  const linhas = [`Quebra de agenda ${regional} · ${QS.segmento(segmento).rotulo} · ${data}${noDia ? ` às ${fmtHora(gerado)}` : ""}${temFiltro ? " (com filtros)" : ""}`, ""];
  const limite = textoDoLimite(m.quebras, m.concl);
  if (limite) {
    linhas.push(`Quebra: ${fmtPct(m.qb)} (${fmtNum(m.quebras)} de ${fmtNum(m.concl)} concluídas)`);
    linhas.push(`${limite.forte} ${limite.resto}.`);
    const meta = textoDaMeta(lista);
    if (meta) linhas.push(meta);
  } else linhas.push("Nenhuma atividade concluída ainda.");
  linhas.push("", `Total de OS: ${fmtNum(m.total)}. Pendentes: ${fmtNum(st("pendente"))}. Em rota: ${fmtNum(st("em rota"))}. Iniciadas: ${fmtNum(st("iniciado"))}.`);
  const vencidas = lista.filter(filtrosDeAcao(minuto).vencidas).length;
  if (vencidas) linhas.push(`Não iniciadas com a janela vencida: ${fmtNum(vencidas)}.`);
  const motivos = Object.entries(contarCodigos(lista)).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (motivos.length) linhas.push("", "Principais motivos:", ...motivos.map(([c, n]) => `- ${codigoFrase(c)}: ${fmtNum(n)} (${Math.round((n * 100) / m.quebras)}%)`));
  const campo = regional === CONFIG.regiao && Object.keys(CONFIG.subclusterPorCidade || {}).length ? "subcluster" : "cid";
  const grupos = QS.agrupar(lista, campo, "qb", "(sem grupo)").filter((g: any) => g.concl);
  if (grupos.length > 1) linhas.push("", campo === "cid" ? "Cidades com maior quebra:" : "Por subcluster:", ...grupos.slice(0, 5).map((g: any) => `- ${g.chave}: ${fmtPct(g.qb)} (${fmtNum(g.quebras)} de ${fmtNum(g.concl)})`));
  return linhas.join("\n");
}

export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // sem a área de transferência moderna (ou sem permissão): jeito antigo
    const t = document.createElement("textarea");
    t.value = texto;
    t.style.position = "fixed";
    document.body.appendChild(t);
    t.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      t.remove();
    }
  }
}
