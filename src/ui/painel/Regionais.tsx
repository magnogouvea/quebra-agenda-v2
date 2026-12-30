// Aba "Regionais" (comparação entre as regionais) — versão React do renderRegionais
// (js/painel/regionais.js) e de Graficos.regionais / regionaisEvolucao (js/graficos.js) do Farol.
import Chart from "chart.js/auto";
import { useMemo, useState } from "react";
import { Historico, type HistoricoDados } from "../../core/Historico";
import { agruparPor, corFaixa } from "../../core/utils";
import { CONFIG, fmtNum, fmtPct, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";
import { Grafico } from "./Graficos";

type Linha = { sigla: string; ufs: string; m: any; revertidas: number };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/**
 * v7.16: o gráfico no MÊS do arquivo. Soma, por regional, os dias do mês guardados no histórico;
 * o dia do arquivo aberto entra com os números ao vivo (linhasDia), não com o que foi guardado.
 */
function regionaisDoMes(h: HistoricoDados, segId: string, linhasDia: Linha[], hoje: string) {
  const mes = (hoje || Historico.ultimosDias(h, 1)[0] || "").slice(0, 7);
  if (!mes) return { mes: "", dias: [] as string[], linhas: [] as Linha[] };
  const dias = Object.keys((h as any)?.dias || {}).filter((d) => d.startsWith(mes) && d !== hoje).sort();
  const aoVivo = new Map(linhasDia.map((l) => [l.sigla, l.m]));
  const minimo = CONFIG.minimoAtividadesRegional || 0;
  const linhas: Linha[] = Object.keys(CONFIG.regionais || {})
    .map((sigla) => {
      let total = 0, concl = 0, quebras = 0;
      for (const d of dias) {
        const n = Historico.daRegional(h, d, segId, sigla);
        if (n) { total += n[0] || 0; concl += n[1] || 0; quebras += n[2] || 0; }
      }
      const v = aoVivo.get(sigla);
      if (v) { total += v.total; concl += v.concl; quebras += v.quebras; }
      return { sigla, ufs: "", revertidas: 0, m: { total, concl, quebras, qb: concl ? (quebras * 100) / concl : null } };
    })
    .filter((l) => l.m.total >= Math.max(1, minimo));
  return { mes, dias: (hoje ? [...dias, hoje] : dias).sort(), linhas };
}

function PillQb({ qb, comRotulo = false }: { qb: number | null; comRotulo?: boolean }) {
  const f = QS.faixa(qb);
  if (!f) return <span className="pill-qb faixa-vazio">—</span>;
  return (
    <span className={`pill-qb faixa-${f.chave}`}>
      {fmtPct(qb)}
      {comRotulo ? (
        <>
          {" "}
          <small>{f.rotulo}</small>
        </>
      ) : null}
    </span>
  );
}

function LegendaFaixas() {
  return (
    <div className="legenda-faixas">
      {CONFIG.faixas
        .slice()
        .reverse()
        .map((f: any) => (
          <span key={f.chave}>
            <i style={{ background: corFaixa(f) }} />
            {f.legenda}
          </span>
        ))}
    </div>
  );
}

// QB% em barras (cor da faixa) + concluídas e quebras em linhas
function cfgRegionais(linhas: Linha[]) {
  const rotuloPct = {
    id: "rotuloPct",
    afterDatasetsDraw(chart: any) {
      const { ctx } = chart;
      const meta = chart.getDatasetMeta(0);
      ctx.save();
      ctx.font = `700 12px ${Chart.defaults.font.family}`;
      ctx.textAlign = "center";
      ctx.fillStyle = Chart.defaults.color;
      meta.data.forEach((barra: any, i: number) => {
        const v = linhas[i].m.qb;
        if (v !== null) ctx.fillText(fmtPct(v), barra.x, barra.y - 6);
      });
      ctx.restore();
    },
  };
  return {
    type: "bar",
    data: {
      labels: linhas.map((l) => l.sigla),
      datasets: [
        {
          type: "bar",
          label: "QB%",
          data: linhas.map((l) => (l.m.qb === null ? 0 : Math.round(l.m.qb * 100) / 100)),
          backgroundColor: linhas.map((l) => corFaixa(QS.faixa(l.m.qb))),
          borderRadius: 6,
          yAxisID: "y",
          order: 2,
        },
        { type: "line", label: "Concluídas", data: linhas.map((l) => l.m.concl), borderColor: "#146b35", backgroundColor: "#146b35", borderDash: [4, 4], tension: 0.35, yAxisID: "y2", order: 1 },
        { type: "line", label: "Quebras", data: linhas.map((l) => l.m.quebras), borderColor: "#c8281e", backgroundColor: "#c8281e", borderWidth: 3, tension: 0.35, yAxisID: "y2", order: 0 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      scales: {
        y: { beginAtZero: true, suggestedMax: 45, ticks: { callback: (v: any) => v + "%" }, title: { display: true, text: "QB%" } },
        y2: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, ticks: { precision: 0 }, title: { display: true, text: "Atividades" } },
      },
      plugins: {
        // as barras já mostram o QB% escrito: a legenda fica só com as linhas
        legend: { position: "bottom", labels: { boxWidth: 12, filter: (item: any) => item.text !== "QB%" } },
        tooltip: {
          callbacks: {
            label: (c: any) =>
              c.dataset.label === "QB%"
                ? ` QB%: ${fmtPct(linhas[c.dataIndex].m.qb)} (${linhas[c.dataIndex].m.quebras} de ${linhas[c.dataIndex].m.concl})`
                : ` ${c.dataset.label}: ${fmtNum(c.raw)}`,
          },
        },
      },
    },
    plugins: [rotuloPct],
  };
}

// Evolução do QB% de cada regional (uma linha por regional)
function cfgRegionaisEvolucao(h: HistoricoDados, segId: string, siglas: string[]) {
  const dias: string[] = Historico.ultimosDias(h, 30);
  if (dias.length < 2 || !siglas.length) return null;
  // código de cores da fibra: azul, laranja, verde, marrom, ardósia, vermelho, amarelo, violeta, rosa, água
  const paleta = ["#1c5fb8", "#e07800", "#1e8c45", "#8a5a2b", "#66737c", "#c8281e", "#d9a400", "#7a3fb0", "#d14d8a", "#158f94"];
  return {
    type: "line",
    data: {
      labels: dias.map((d) => Historico.rotuloDia(d)),
      datasets: siglas.map((sigla, i) => ({
        label: sigla,
        data: dias.map((d) => {
          const n = Historico.daRegional(h, d, segId, sigla);
          return n && n[1] ? Math.round(((n[2] * 100) / n[1]) * 100) / 100 : null;
        }),
        borderColor: paleta[i % paleta.length],
        backgroundColor: paleta[i % paleta.length],
        borderWidth: sigla === CONFIG.regiao ? 4 : 2,
        tension: 0.3,
        spanGaps: true,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true, suggestedMax: 40, ticks: { callback: (v: any) => v + "%" } } },
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 12 } },
        tooltip: { callbacks: { label: (c: any) => ` ${c.dataset.label}: ${fmtPct(c.raw)}` } },
      },
    },
  };
}

const pct = (a: number, b: number) => (b ? fmtPct((a * 100) / b) : "—");

function LinhaTabela({ rot, ufs, m, rev, classe = "" }: { rot: string; ufs: string; m: any; rev: number; classe?: string }) {
  return (
    <tr className={classe}>
      <th scope="row">{rot}</th>
      <td className="text-muted small">{ufs}</td>
      <td className="text-end">{fmtNum(m.total)}</td>
      <td className="text-end">{fmtNum(m.concl)}</td>
      <td className="text-end">{fmtNum(m.concl - m.quebras)}</td>
      <td className="text-end">{pct(m.concl - m.quebras, m.concl)}</td>
      <td className="text-end txt-quebra">{fmtNum(m.quebras)}</td>
      <td className="text-end">
        <PillQb qb={m.qb} />
      </td>
      <td className="text-end">{fmtNum(m.porStatus.pendente || 0)}</td>
      <td className="text-end">{fmtNum(m.porStatus["em rota"] || 0)}</td>
      <td className="text-end">{fmtNum(m.porStatus.iniciado || 0)}</td>
      <td className="text-end">{fmtNum(rev)}</td>
    </tr>
  );
}

export function Regionais({
  todasGerais,
  segmento,
  historico,
  ufsDoArquivo,
  diaArquivo = "",
  onVoltar,
}: {
  todasGerais: Atividade[];
  segmento: string;
  historico: HistoricoDados;
  ufsDoArquivo?: string[];
  diaArquivo?: string;
  onVoltar: () => void;
}) {
  const seg = QS.segmento(segmento);
  const r = useMemo(() => {
    const lista: Atividade[] = QS.aplicarSegmento(todasGerais, seg);
    const ordem = Object.keys(CONFIG.regionais || {});
    const grupos: Map<string, Atividade[]> = agruparPor(lista, (a: Atividade) => a.regional || "(sem regional)");
    const todas: Linha[] = ordem
      .filter((s) => grupos.has(s))
      .map((s) => {
        const itens = grupos.get(s)!;
        return {
          sigla: s,
          ufs: (CONFIG.regionais[s].ufs || []).join(", ") || (s === CONFIG.regionalSP?.capital ? "SP capital" : "SP demais"),
          m: QS.metricas(itens),
          revertidas: itens.filter((a: any) => a.revertida).length,
        };
      });
    const minimo = CONFIG.minimoAtividadesRegional || 0;
    const poucas = todas.filter((l) => l.m.total < minimo);
    const linhas = todas.filter((l) => l.m.total >= minimo);
    const semDados = ordem.filter((s) => !grupos.has(s));
    const mostradas = new Set(linhas.map((l) => l.sigla));
    const listaMostrada = lista.filter((a) => mostradas.has(a.regional || ""));
    return {
      linhas,
      poucas,
      minimo,
      semDados,
      tot: QS.metricas(listaMostrada),
      revTot: listaMostrada.filter((a: any) => a.revertida).length,
    };
  }, [todasGerais, seg]);
  const { linhas, poucas, minimo, semDados, tot, revTot } = r;
  const [periodo, setPeriodo] = useState<"dia" | "mes">("dia");
  const doMes = periodo === "mes";
  const mes = useMemo(() => (doMes ? regionaisDoMes(historico, seg.id, linhas, diaArquivo) : null), [doMes, historico, seg.id, linhas, diaArquivo]);
  const rotMes = mes && mes.mes ? `${MESES[Number(mes.mes.slice(5, 7)) - 1]}/${mes.mes.slice(0, 4)}` : "";
  const barras = doMes ? mes!.linhas : linhas;
  const cfgBarras = useMemo(() => (barras.length ? cfgRegionais(barras) : null), [barras]);
  const cfgEvol = useMemo(() => cfgRegionaisEvolucao(historico, seg.id, linhas.map((l) => l.sigla)), [historico, seg.id, linhas]);
  const soPrincipal = ufsDoArquivo && !ufsDoArquivo.some((u) => !(CONFIG.regionais[CONFIG.regiao]?.ufs || []).includes(u));

  return (
    <div id="visao-regionais">
      <section className="painel mb-4">
        <div className="painel-titulo d-flex flex-wrap justify-content-between align-items-center gap-2">
          <h2 className="mb-0" id="regionais-titulo">
            Desempenho por regional · {seg.rotulo}
            {doMes ? ` · ${rotMes || "mês"}` : ""}
          </h2>
          <div className="d-flex flex-wrap gap-2 ms-auto">
            <div className="btn-group btn-group-sm" role="group" aria-label="Período do gráfico" id="regionais-periodo">
              {(["dia", "mes"] as const).map((p) => (
                <button key={p} type="button" className={`btn ${periodo === p ? "btn-primary" : "btn-outline-primary"}`} data-periodo={p} aria-pressed={periodo === p} onClick={() => setPeriodo(p)}>
                  {p === "dia" ? "Dia" : "Mês"}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-sm btn-outline-primary" id="btn-voltar-painel" onClick={onVoltar}>
              <i className="fas fa-arrow-left me-1" />
              Voltar ao painel
            </button>
          </div>
        </div>
        <LegendaFaixas />
        <p className="small text-muted mb-1" id="regionais-nota">
          {doMes ? (
            mes!.dias.length ? (
              <>
                Soma do mês:{" "}
                {mes!.dias.length === 1
                  ? `1 dia com arquivo (${Historico.rotuloDia(mes!.dias[0])})`
                  : `${fmtNum(mes!.dias.length)} dias com arquivo (${Historico.rotuloDia(mes!.dias[0])} a ${Historico.rotuloDia(mes!.dias[mes!.dias.length - 1])})`}
                , conforme o histórico guardado a cada importação. Os cartões e a tabela abaixo continuam no dia do arquivo.
              </>
            ) : (
              "Ainda não há dias guardados neste mês."
            )
          ) : null}
          {!doMes && semDados.length ? (
            <>
              Sem atividades neste arquivo: <strong>{semDados.join(", ")}</strong> (vêm em outra exportação do TOA).{" "}
            </>
          ) : null}
          {!doMes && poucas.length ? (
            <>
              Fora da comparação por terem menos de {minimo} atividades:{" "}
              <strong>{poucas.map((l) => `${l.sigla} (${l.m.total})`).join(", ")}</strong>.{" "}
            </>
          ) : null}
          {!doMes && soPrincipal ? (
            <strong>Este arquivo foi importado só com a regional principal: importe o arquivo do TOA de novo para ver todas.</strong>
          ) : null}
        </p>
        {cfgBarras ? (
          <Grafico id="chartRegionais" rotulo="QB% por regional, com concluídas e quebras" config={cfgBarras} classe="chart-regionais" />
        ) : (
          <p className="text-muted text-center py-4 mb-0" id="chartRegionais-vazio">
            Sem atividades
          </p>
        )}
      </section>

      <div className="reg-grade mb-4" id="regionais-cartoes">
        {linhas.map(({ sigla, ufs, m, revertidas }) => {
          const st = (id: string) => m.porStatus[id] || 0;
          return (
            <div
              key={sigla}
              className={`reg-card${sigla === CONFIG.regiao ? " reg-principal" : ""}`}
              style={{ "--cor": corFaixa(QS.faixa(m.qb)) } as React.CSSProperties}
            >
              <div className="reg-topo">
                <div>
                  <strong className="reg-sigla">{sigla}</strong>
                  {sigla === CONFIG.regiao ? (
                    <>
                      {" "}
                      <span className="reg-sua">sua regional</span>
                    </>
                  ) : null}
                  <small className="reg-ufs">{ufs}</small>
                </div>
                <PillQb qb={m.qb} comRotulo />
              </div>
              <div className="reg-numeros">
                <span>
                  Total <b>{fmtNum(m.total)}</b>
                </span>
                <span>
                  Concluídas <b>{fmtNum(m.concl)}</b>
                </span>
                <span>
                  Conectados <b>{fmtNum(m.concl - m.quebras)}</b> <small>{pct(m.concl - m.quebras, m.concl)}</small>
                </span>
                <span>
                  Quebras <b className="txt-quebra">{fmtNum(m.quebras)}</b>
                </span>
                <span>
                  Pendentes <b>{fmtNum(st("pendente"))}</b>
                </span>
                <span>
                  Em rota <b>{fmtNum(st("em rota"))}</b>
                </span>
                <span>
                  Iniciadas <b>{fmtNum(st("iniciado"))}</b>
                </span>
                <span>
                  Reversões <b>{fmtNum(revertidas)}</b>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <section className="painel mb-4">
        <div className="painel-titulo">
          <h2 className="mb-0">Evolução do QB% por regional</h2>
        </div>
        {cfgEvol ? (
          <Grafico id="chartRegionaisEvolucao" rotulo="QB% de cada regional dia a dia" config={cfgEvol} classe="chart-regionais" />
        ) : (
          <p className="text-muted text-center py-4 mb-0" id="chartRegionaisEvolucao-vazio">
            A evolução aparece a partir do segundo dia com arquivo importado.
          </p>
        )}
      </section>

      <section className="painel mb-4">
        <div className="painel-titulo">
          <h2 className="mb-0">Comparativo das regionais</h2>
        </div>
        <div className="table-responsive">
          <table className="table table-sm table-hover mb-0 tabela-painel tabela-regionais" id="regionais-tabela">
            <thead>
              <tr>
                <th>Regional</th>
                <th>UFs</th>
                <th className="text-end">Total</th>
                <th className="text-end">Concluídas</th>
                <th className="text-end">Conectados</th>
                <th className="text-end">% Conect.</th>
                <th className="text-end">Quebras</th>
                <th className="text-end">QB%</th>
                <th className="text-end">Pendentes</th>
                <th className="text-end">Em rota</th>
                <th className="text-end">Iniciadas</th>
                <th className="text-end">Reversões</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <LinhaTabela key={l.sigla} rot={l.sigla} ufs={l.ufs} m={l.m} rev={l.revertidas} classe={l.sigla === CONFIG.regiao ? "reg-linha-principal" : ""} />
              ))}
              {linhas.length ? (
                <LinhaTabela rot="TOTAL" ufs="" m={tot} rev={revTot} classe="reg-linha-total" />
              ) : (
                <tr>
                  <td colSpan={12} className="text-muted text-center py-3">
                    Sem atividades
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
