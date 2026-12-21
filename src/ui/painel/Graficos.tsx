// Gráficos do painel — versão React do js/graficos.js do Farol (mesmas séries, cores,
// rótulos e dicas). Usa o Chart.js direto (como o Farol): cada gráfico monta a mesma
// configuração e o componente <Grafico> cria/destrói a instância no canvas.
import Chart from "chart.js/auto";
import { useEffect, useMemo, useRef } from "react";
import { agruparPor, corFaixa, fmtNum, fmtPct } from "../../core/utils.js";
import { QuebraService as QS } from "../domain";
import type { Atividade } from "../types";

// Deixa o Chart à mão no console e nos testes de paridade (no Farol ele é global).
(window as any).Chart ??= Chart;

type Config = any;

export function aplicarTema() {
  const css = getComputedStyle(document.documentElement);
  Chart.defaults.color = css.getPropertyValue("--text-secondary").trim() || "#56626b";
  Chart.defaults.borderColor = css.getPropertyValue("--border-color").trim() || "#d3d9dc";
  Chart.defaults.font.family = css.getPropertyValue("--fonte").trim() || "system-ui, sans-serif";
  (Chart.defaults as any).locale = "pt-BR"; // eixos com 1.000 em vez de 1,000
}

/** Canvas com um gráfico; refaz quando a configuração muda (igual ao desenhar do Farol). */
export function Grafico({ id, rotulo, config, classe = "" }: { id: string; rotulo: string; config: Config; classe?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    aplicarTema();
    const c = new Chart(ref.current, config);
    return () => c.destroy();
  }, [config]);
  return (
    <div className={`chart-container ${classe}`.trim()} id={`${id}-caixa`}>
      <canvas id={id} ref={ref} role="img" aria-label={rotulo} />
    </div>
  );
}

const cortar = (s: string, n = 28) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

// ---------- configurações (as mesmas do Farol) ----------

function cfgStatus(lista: Atividade[]): Config {
  const m = QS.metricas(lista);
  const itens = Object.entries(m.porStatus as Record<string, number>)
    .map(([st, qtd]) => ({ info: QS.infoStatus(st), qtd }))
    .sort((a, b) => b.qtd - a.qtd);
  const pct = (v: number) => `${((v * 100) / (m.total || 1)).toFixed(1).replace(".", ",")}%`;
  // Barras deitadas, uma por status, com a quantidade e o % escritos na ponta
  const rotulosNaPonta = {
    id: "rotulosNaPonta",
    afterDatasetsDraw(chart: any) {
      const { ctx } = chart;
      const meta = chart.getDatasetMeta(0);
      ctx.save();
      ctx.font = `600 12px ${Chart.defaults.font.family}`;
      ctx.fillStyle = Chart.defaults.color;
      ctx.textBaseline = "middle";
      meta.data.forEach((barra: any, i: number) => {
        const v = itens[i].qtd;
        ctx.fillText(`${fmtNum(v)} · ${pct(v)}`, barra.x + 6, barra.y);
      });
      ctx.restore();
    },
  };
  const maior = Math.max(1, ...itens.map((i) => i.qtd));
  return {
    type: "bar",
    data: {
      labels: itens.map((i) => i.info.rotulo),
      datasets: [{ data: itens.map((i) => i.qtd), backgroundColor: itens.map((i) => i.info.cor), borderRadius: 4 }],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 8 } },
      // folga à direita para caber o texto na ponta da maior barra
      scales: { x: { beginAtZero: true, suggestedMax: maior * 1.35, ticks: { precision: 0 } }, y: { grid: { display: false } } },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c: any) => ` ${fmtNum(c.raw)} atividade(s) · ${pct(c.raw)}` } },
      },
    },
    plugins: [rotulosNaPonta],
  };
}

function cfgJanelas(lista: Atividade[]): Config {
  const abertos = new Set(["pendente", "iniciado", "em rota"]);
  const grupos: Map<string, Atividade[]> = agruparPor(lista, (a: Atividade) => a.janela || "(sem janela)");
  const nomes: string[] = QS.ordenarJanelas([...grupos.keys()]);
  const serie = (fn: (a: Atividade) => boolean) => nomes.map((j) => grupos.get(j)!.filter(fn).length);
  return {
    type: "bar",
    data: {
      labels: nomes,
      datasets: [
        { label: "Conectados (concluídas sem quebra)", data: serie((a) => !!a.concl && !a.quebra), backgroundColor: "#1e8c45" },
        { label: "Quebras", data: serie((a) => !!a.quebra), backgroundColor: "#c8281e" },
        { label: "Pendentes", data: serie((a) => !a.concl && a.st === "pendente"), backgroundColor: "#e07800" },
        { label: "Em rota", data: serie((a) => !a.concl && a.st === "em rota"), backgroundColor: "#7a3fb0" },
        { label: "Iniciadas", data: serie((a) => !a.concl && a.st === "iniciado"), backgroundColor: "#1c5fb8" },
        { label: "Outros (suspenso, cancelado…)", data: serie((a) => !a.concl && !abertos.has(a.st)), backgroundColor: "#9aa3a8" },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } },
      plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } },
    },
  };
}

function cfgUn(lista: Atividade[]): Config | null {
  const grupos = QS.agrupar(lista, "un", "qb", "(sem U.N)").filter((g: any) => g.concl > 0);
  if (!grupos.length) return null;
  const top = grupos.slice(0, 12); // as 12 piores U.N
  return {
    type: "bar",
    data: {
      labels: top.map((g: any) => cortar(g.chave)),
      datasets: [
        {
          label: "QB%",
          data: top.map((g: any) => Math.round(g.qb * 100) / 100),
          backgroundColor: top.map((g: any) => corFaixa(QS.faixa(g.qb))),
          borderRadius: 4,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { beginAtZero: true, suggestedMax: 50, ticks: { callback: (v: any) => v + "%" } } },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (c: any) => top[c[0].dataIndex].chave,
            label: (c: any) => {
              const g = top[c.dataIndex];
              return ` ${fmtPct(g.qb)} · ${g.quebras} quebra(s) em ${g.concl} concluída(s)`;
            },
          },
        },
      },
    },
  };
}

function cfgCodigos(lista: Atividade[]): Config | null {
  const quebras = lista.filter((a) => a.quebra);
  const grupos = QS.agrupar(quebras, "cb", "total", "(sem código)").slice(0, 10);
  if (!grupos.length) return null;
  return {
    type: "bar",
    data: {
      labels: grupos.map((g: any) => cortar(g.chave, 24)),
      datasets: [{ label: "Quebras", data: grupos.map((g: any) => g.total), backgroundColor: "#c8281e", borderRadius: 4 }],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (c: any) => grupos[c[0].dataIndex].chave,
            label: (c: any) => ` ${c.raw} quebra(s) · ${((c.raw * 100) / quebras.length).toFixed(1).replace(".", ",")}% das quebras`,
          },
        },
      },
    },
  };
}

// Faixa de 30 min (0–47) em que a atividade foi baixada no TOA: fim (ou início, se não tiver).
// Ex.: 09:00–09:29 -> 18 (09h00); 09:30–09:59 -> 19 (09h30).
export function slotDaBaixa(a: Atividade): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(a.fim || "")) || /^(\d{1,2}):(\d{2})/.exec(String(a.ini || ""));
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 2 + (min >= 30 ? 1 : 0);
}

// Rótulo da faixa de 30 min: 18 -> "09h00", 19 -> "09h30"
const rotuloSlot = (s: number) => `${String(Math.floor(s / 2)).padStart(2, "0")}h${s % 2 ? "30" : "00"}`;

// Curva de produção ao longo do dia (faixas de 30 min): conectados × quebras pela hora da baixa
function cfgProducaoHora(lista: Atividade[]): Config | null {
  const conect: Record<number, number> = {};
  const quebra: Record<number, number> = {};
  let min = 47;
  let max = 0;
  let tem = false;
  for (const a of lista) {
    if (!a.concl) continue; // só quem foi baixado (tem hora de baixa)
    const s = slotDaBaixa(a);
    if (s === null) continue;
    tem = true;
    if (s < min) min = s;
    if (s > max) max = s;
    if (a.quebra) quebra[s] = (quebra[s] || 0) + 1;
    else conect[s] = (conect[s] || 0) + 1;
  }
  if (!tem) return null;
  const slots: number[] = [];
  for (let s = min; s <= max; s++) slots.push(s);
  const qb = (s: number) => {
    const c = conect[s] || 0;
    const q = quebra[s] || 0;
    return c + q ? (q * 100) / (c + q) : null;
  };
  const linha = (cor: string) => ({ borderColor: cor, backgroundColor: cor, tension: 0.3, pointRadius: 3, pointHoverRadius: 5 });
  return {
    type: "line",
    data: {
      labels: slots.map((s) => rotuloSlot(s)),
      datasets: [
        { label: "Conectados (concluídas sem quebra)", data: slots.map((s) => conect[s] || 0), ...linha("#1e8c45") },
        { label: "Quebras", data: slots.map((s) => quebra[s] || 0), ...linha("#c8281e") },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } },
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 12 } },
        tooltip: {
          callbacks: {
            title: (c: any) => `${c[0].label}`,
            label: (c: any) => ` ${c.dataset.label}: ${fmtNum(c.raw)}`,
            afterBody: (c: any) => {
              const p = qb(slots[c[0].dataIndex]);
              return p === null ? "" : `QB% na faixa: ${fmtPct(p)}`;
            },
          },
        },
      },
    },
  };
}

// ---------- tela ----------

function Cartao({ icone, titulo, extra, children }: { icone: string; titulo: string; extra?: string; children: React.ReactNode }) {
  return (
    <div className="col-md-6 col-xxl-3">
      <div className="card h-100">
        <div className="card-header">
          <h2 className="h6 mb-0">
            <i className={`fas ${icone} me-2`} aria-hidden="true" />
            {titulo}
            {extra ? (
              <>
                {" "}
                <small className="text-muted fw-normal">{extra}</small>
              </>
            ) : null}
          </h2>
        </div>
        <div className="card-body">{children}</div>
      </div>
    </div>
  );
}

const Vazio = ({ id, texto }: { id: string; texto: string }) => (
  <p className="text-muted text-center py-4 mb-0" id={`${id}-vazio`}>
    {texto}
  </p>
);

export function Graficos({ lista }: { lista: Atividade[] }) {
  const status = useMemo(() => cfgStatus(lista), [lista]);
  const janelas = useMemo(() => cfgJanelas(lista), [lista]);
  const un = useMemo(() => cfgUn(lista), [lista]);
  const codigos = useMemo(() => cfgCodigos(lista), [lista]);
  const hora = useMemo(() => cfgProducaoHora(lista), [lista]);
  return (
    <>
      <div className="row g-3 mb-4 graficos-painel">
        <Cartao icone="fa-chart-bar" titulo="Status das atividades">
          <Grafico id="chartStatus" rotulo="Atividades por status" config={status} />
        </Cartao>
        <Cartao icone="fa-clock" titulo="Atividades por janela">
          <Grafico id="chartJanelas" rotulo="Atividades por janela de serviço, divididas por resultado" config={janelas} />
        </Cartao>
        <Cartao icone="fa-building" titulo="QB% por U.N" extra="(12 piores)">
          {un ? (
            <Grafico id="chartUn" rotulo="Percentual de quebra por unidade" config={un} />
          ) : (
            <Vazio id="chartUn" texto="Nenhuma atividade concluída" />
          )}
        </Cartao>
        <Cartao icone="fa-barcode" titulo="Códigos de baixa das quebras">
          {codigos ? (
            <Grafico id="chartCodigos" rotulo="Códigos de baixa mais frequentes nas quebras" config={codigos} />
          ) : (
            <Vazio id="chartCodigos" texto="Nenhuma quebra" />
          )}
        </Cartao>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-12">
          <div className="card">
            <div className="card-header">
              <h2 className="h6 mb-0">
                <i className="fas fa-chart-line me-2" aria-hidden="true" />
                Produção ao longo do dia{" "}
                <small className="text-muted fw-normal">(conectados e quebras a cada 30 min, pela hora da baixa)</small>
              </h2>
            </div>
            <div className="card-body">
              {hora ? (
                <Grafico
                  id="chartProducaoHora"
                  rotulo="Conectados e quebras ao longo do dia, em faixas de 30 minutos"
                  config={hora}
                  classe="chart-container-hora"
                />
              ) : (
                <Vazio id="chartProducaoHora" texto="Nenhuma atividade concluída" />
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
