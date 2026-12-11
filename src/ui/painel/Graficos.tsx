import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";
import { QuebraService as QS } from "../domain";
import type { Atividade } from "../types";

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Filler, Tooltip, Legend);
ChartJS.defaults.font.family = '"Segoe UI", system-ui, sans-serif';
ChartJS.defaults.color = "#5b6b7b";

const semGrade = { grid: { display: false } };
const baseOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } };

// 1) Status das atividades (barras deitadas)
function Status({ lista }: { lista: Atividade[] }) {
  const m = QS.metricas(lista);
  const itens = Object.entries(m.porStatus)
    .map(([st, qtd]) => ({ info: QS.infoStatus(st), qtd }))
    .sort((a: any, b: any) => b.qtd - a.qtd);
  return (
    <Bar
      data={{
        labels: itens.map((i) => i.info.rotulo),
        datasets: [{ data: itens.map((i) => i.qtd), backgroundColor: itens.map((i) => i.info.cor), borderRadius: 5 }],
      }}
      options={{ ...baseOpts, indexAxis: "y" as const, scales: { x: { ...semGrade }, y: { ...semGrade } } }}
    />
  );
}

// 2) Atividades por janela, divididas por resultado (barras empilhadas)
function Janelas({ lista }: { lista: Atividade[] }) {
  const janelas = [...new Set(lista.map((a) => a.janela).filter(Boolean))].sort(
    (a, b) => QS.inicioJanela(a) - QS.inicioJanela(b),
  );
  const conect: number[] = [];
  const queb: number[] = [];
  const abertas: number[] = [];
  for (const j of janelas) {
    const da = lista.filter((a) => a.janela === j);
    conect.push(da.filter((a) => a.concl && !a.quebra).length);
    queb.push(da.filter((a) => a.quebra).length);
    abertas.push(da.filter((a) => !a.concl).length);
  }
  return (
    <Bar
      data={{
        labels: janelas,
        datasets: [
          { label: "Conectados", data: conect, backgroundColor: "#1e8c45", borderRadius: 4 },
          { label: "Quebras", data: queb, backgroundColor: "#ef4444", borderRadius: 4 },
          { label: "Em aberto", data: abertas, backgroundColor: "#cbd3dc", borderRadius: 4 },
        ],
      }}
      options={{
        ...baseOpts,
        plugins: { legend: { display: true, position: "bottom" as const, labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: { x: { stacked: true, ...semGrade }, y: { stacked: true } },
      }}
    />
  );
}

// 3) QB% por U.N (12 piores), colorido pela faixa
function QbPorUn({ lista }: { lista: Atividade[] }) {
  const grupos = QS.agrupar(lista, "un", "qb", "(sem U.N)")
    .filter((g: any) => g.concl > 0)
    .slice(0, 12);
  return (
    <Bar
      data={{
        labels: grupos.map((g: any) => g.chave),
        datasets: [
          {
            data: grupos.map((g: any) => Number((g.qb ?? 0).toFixed(1))),
            backgroundColor: grupos.map((g: any) => QS.faixa(g.qb)?.cor ?? "#cbd3dc"),
            borderRadius: 4,
          },
        ],
      }}
      options={{
        ...baseOpts,
        indexAxis: "y" as const,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c: any) => `QB% ${c.parsed.x}%` } } },
        scales: { x: { ...semGrade, ticks: { callback: (v: any) => v + "%" } }, y: { ...semGrade } },
      }}
    />
  );
}

// 4) Códigos de baixa das quebras
function Codigos({ lista }: { lista: Atividade[] }) {
  const quebras = lista.filter((a) => a.quebra);
  const porCb = QS.agrupar(quebras, "cb", "total", "(sem código)").slice(0, 8);
  return (
    <Bar
      data={{
        labels: porCb.map((g: any) => g.chave),
        datasets: [{ data: porCb.map((g: any) => g.total), backgroundColor: "#d8232a", borderRadius: 4 }],
      }}
      options={{ ...baseOpts, indexAxis: "y" as const, scales: { x: { ...semGrade }, y: { ...semGrade } } }}
    />
  );
}

// 5) Produção ao longo do dia (faixas de 30 min, pela hora da baixa)
function slotDaBaixa(a: Atividade): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(a.ini || "");
  if (!m) return null;
  return Number(m[1]) * 2 + (Number(m[2]) >= 30 ? 1 : 0);
}
function rotuloSlot(s: number): string {
  const h = Math.floor(s / 2);
  return `${String(h).padStart(2, "0")}h${s % 2 ? "30" : "00"}`;
}
function ProducaoHora({ lista }: { lista: Atividade[] }) {
  const conect = new Array(48).fill(0);
  const queb = new Array(48).fill(0);
  let min = 47;
  let max = 0;
  for (const a of lista) {
    if (!a.concl) continue;
    const s = slotDaBaixa(a);
    if (s === null) continue;
    if (a.quebra) queb[s]++;
    else conect[s]++;
    min = Math.min(min, s);
    max = Math.max(max, s);
  }
  if (max < min) {
    min = 16;
    max = 37;
  }
  const slots = [];
  for (let s = min; s <= max; s++) slots.push(s);
  return (
    <Line
      data={{
        labels: slots.map(rotuloSlot),
        datasets: [
          {
            label: "Conectados",
            data: slots.map((s) => conect[s]),
            borderColor: "#1e8c45",
            backgroundColor: "rgba(30,140,69,0.12)",
            fill: true,
            tension: 0.35,
            pointRadius: 0,
          },
          {
            label: "Quebras",
            data: slots.map((s) => queb[s]),
            borderColor: "#ef4444",
            backgroundColor: "rgba(239,68,68,0.10)",
            fill: true,
            tension: 0.35,
            pointRadius: 0,
          },
        ],
      }}
      options={{
        ...baseOpts,
        plugins: { legend: { display: true, position: "bottom" as const, labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: { x: { ...semGrade }, y: { beginAtZero: true } },
      }}
    />
  );
}

function CardGrafico({ icone, titulo, extra, children }: { icone: string; titulo: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="col-md-6 col-xxl-3">
      <div className="card h-100">
        <div className="card-header">
          <h2 className="h6 mb-0">
            <i className={`fas ${icone} me-2`} aria-hidden="true"></i>
            {titulo} {extra ? <small className="text-muted fw-normal">{extra}</small> : null}
          </h2>
        </div>
        <div className="card-body">
          <div className="chart-container">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function Graficos({ lista }: { lista: Atividade[] }) {
  return (
    <>
      <div className="row g-3 mb-4 graficos-painel">
        <CardGrafico icone="fa-chart-bar" titulo="Status das atividades">
          <Status lista={lista} />
        </CardGrafico>
        <CardGrafico icone="fa-clock" titulo="Atividades por janela">
          <Janelas lista={lista} />
        </CardGrafico>
        <CardGrafico icone="fa-building" titulo="QB% por U.N" extra="(12 piores)">
          <QbPorUn lista={lista} />
        </CardGrafico>
        <CardGrafico icone="fa-barcode" titulo="Códigos de baixa das quebras">
          <Codigos lista={lista} />
        </CardGrafico>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-12">
          <div className="card">
            <div className="card-header">
              <h2 className="h6 mb-0">
                <i className="fas fa-chart-line me-2" aria-hidden="true"></i>
                Produção ao longo do dia{" "}
                <small className="text-muted fw-normal">(conectados e quebras a cada 30 min, pela hora da baixa)</small>
              </h2>
            </div>
            <div className="card-body">
              <div className="chart-container chart-container-hora">
                <ProducaoHora lista={lista} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
