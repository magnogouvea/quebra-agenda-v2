// Quadro "Evolução diária" + "Dia × dia anterior" — versão React do renderEvolucao
// (js/painel/historico.js) e do Graficos.evolucao (js/graficos.js) do Farol.
// Lê o resumo diário guardado a cada importação (Historico); os filtros não se aplicam.
import { useMemo } from "react";
import { Historico, type HistoricoDados, type Numeros } from "../../core/Historico";
import { fmtNum, fmtPct, QuebraService as QS } from "../domain";
import { Grafico } from "./Graficos";

type Serie = { dia: string; n: Numeros };

function cfgEvolucao(serie: Serie[]) {
  const qb = serie.map((x) => (x.n[1] ? Math.round(((x.n[2] * 100) / x.n[1]) * 100) / 100 : null));
  return {
    type: "bar",
    data: {
      labels: serie.map((x) => Historico.rotuloDia(x.dia)),
      datasets: [
        { type: "line", label: "QB%", data: qb, borderColor: "#c8281e", backgroundColor: "#c8281e", borderWidth: 3, tension: 0.3, yAxisID: "y", order: 0 },
        { type: "bar", label: "Concluídas", data: serie.map((x) => x.n[1]), backgroundColor: "rgba(20, 107, 53, 0.30)", borderRadius: 4, yAxisID: "y2", order: 1 },
        { type: "bar", label: "Quebras", data: serie.map((x) => x.n[2]), backgroundColor: "rgba(200, 40, 30, 0.30)", borderRadius: 4, yAxisID: "y2", order: 2 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, suggestedMax: 40, ticks: { callback: (v: any) => v + "%" }, title: { display: true, text: "QB%" } },
        y2: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, ticks: { precision: 0 } },
      },
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 12 } },
        tooltip: {
          callbacks: { label: (c: any) => (c.dataset.label === "QB%" ? ` QB%: ${fmtPct(c.raw)}` : ` ${c.dataset.label}: ${fmtNum(c.raw)}`) },
        },
      },
    },
  };
}

function Seta({ atual, anterior, menorEhMelhor }: { atual: number | null; anterior: number | null | undefined; menorEhMelhor: boolean }) {
  if (atual === null || anterior === null || atual === undefined || anterior === undefined) return null;
  const d = atual - anterior;
  if (Math.abs(d) < 0.005) return <span className="delta delta-igual">=</span>;
  const bom = menorEhMelhor ? d < 0 : d > 0;
  return <span className={`delta ${bom ? "delta-bom" : "delta-ruim"}`}>{d > 0 ? "▲" : "▼"}</span>;
}

function indicadores(x: Serie | null | undefined) {
  if (!x) return null;
  const [total, concl, quebras, rev] = x.n;
  return {
    total,
    concl,
    quebras,
    rev,
    conectados: concl - quebras,
    qb: concl ? (quebras * 100) / concl : null,
    conect: concl ? ((concl - quebras) * 100) / concl : null,
  };
}

export function Evolucao({ historico, segmento, regional, dataRef }: { historico: HistoricoDados; segmento: string; regional: string; dataRef?: string }) {
  const seg = QS.segmento(segmento);
  const serie: Serie[] = useMemo(
    () =>
      Historico.ultimosDias(historico, 30)
        .map((d) => ({ dia: d, n: Historico.daRegional(historico, d, seg.id, regional) }))
        .filter((x): x is Serie => x.n !== null),
    [historico, seg.id, regional],
  );
  const config = useMemo(() => (serie.length ? cfgEvolucao(serie) : null), [serie]);

  // Dia do arquivo exibido × dia anterior com histórico
  const diaAtual = Historico.diaIso(dataRef);
  const idx = serie.findIndex((x) => x.dia === diaAtual);
  const atual = idx >= 0 ? serie[idx] : serie[serie.length - 1];
  const anterior = idx > 0 ? serie[idx - 1] : idx === -1 && serie.length > 1 ? serie[serie.length - 2] : null;
  const a = indicadores(atual);
  const b = indicadores(anterior);
  type Ind = NonNullable<ReturnType<typeof indicadores>>;
  const linha = (rot: string, campo: keyof Ind, fmt: (v: number) => string, menorEhMelhor: boolean) => {
    const va = a![campo];
    const vb = b?.[campo];
    return (
      <tr key={rot}>
        <th scope="row">{rot}</th>
        <td className="text-end">{vb === null || vb === undefined ? "—" : fmt(vb)}</td>
        <td className="text-end">
          <b>{va === null ? "—" : fmt(va)}</b> {b ? <Seta atual={va} anterior={vb} menorEhMelhor={menorEhMelhor} /> : null}
        </td>
      </tr>
    );
  };

  return (
    <div className="row g-3 mb-4">
      <div className="col-xl-8">
        <section className="painel h-100">
          <div className="painel-titulo">
            <h2 className="mb-0" id="evolucao-titulo">
              Evolução diária · {regional} · {seg.rotulo}
            </h2>
          </div>
          <p className="small text-muted mb-1" id="evolucao-nota">
            {serie.length < 2
              ? "O histórico é montado a cada arquivo importado (um por dia). Importe também arquivos de dias anteriores para preencher a evolução."
              : `Últimos ${serie.length} dia(s) com arquivo importado. Os filtros do quadro "Filtros" não se aplicam aqui.`}
          </p>
          {config ? (
            <Grafico id="chartEvolucao" rotulo="QB% e concluídas dia a dia" config={config} />
          ) : (
            <p className="text-muted text-center py-4 mb-0" id="chartEvolucao-vazio">
              Sem histórico ainda
            </p>
          )}
        </section>
      </div>
      <div className="col-xl-4">
        <section className="painel h-100">
          <div className="painel-titulo">
            <h2 className="mb-0">Dia × dia anterior</h2>
          </div>
          <div id="comparativo-dia">
            {!a ? (
              <p className="text-muted small mb-0">Sem histórico ainda.</p>
            ) : (
              <>
                <table className="table table-sm mb-0 tabela-comparativo">
                  <thead>
                    <tr>
                      <th></th>
                      <th className="text-end">{b ? Historico.rotuloDia(anterior!.dia) : "—"}</th>
                      <th className="text-end">{Historico.rotuloDia(atual!.dia)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linha("QB%", "qb", fmtPct, true)}
                    {linha("% Conectados", "conect", fmtPct, false)}
                    {linha("Concluídas", "concl", fmtNum, false)}
                    {linha("Conectados", "conectados", fmtNum, false)}
                    {linha("Quebras", "quebras", fmtNum, true)}
                    {linha("Total OS", "total", fmtNum, false)}
                    {linha("Reversões", "rev", fmtNum, false)}
                  </tbody>
                </table>
                {b ? null : <p className="text-muted small mt-2 mb-0">Ainda não há um dia anterior no histórico.</p>}
              </>
            )}
          </div>
          <p className="dica mb-0 mt-2">
            <i className="fas fa-lightbulb" /> ▲▼ verde = melhorou, vermelho = piorou
          </p>
        </section>
      </div>
    </div>
  );
}
