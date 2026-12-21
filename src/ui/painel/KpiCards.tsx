import { corFaixa, fmtNum, fmtPct } from "../../core/utils.js";
import { CONFIG, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";
import type { ListaAberta } from "./Lista";

// Régua de QB% — mesmo markup/mesma matemática do cartoes.js (regua-qb).
function ReguaQb({ qb }: { qb: number }) {
  const faixas = CONFIG.faixas || [];
  const limites = faixas.slice(0, -1).map((f: any) => f.ate);
  const ultimo = limites.length ? limites[limites.length - 1] : 30;
  const max = Math.max(Math.ceil((ultimo + 8) / 5) * 5, Math.ceil((qb + 3) / 5) * 5);
  const pos = (v: number) => Math.min(100, Math.max(0, (v * 100) / max));
  let ini = 0;
  const partes = faixas.map((f: any, i: number) => {
    const fim = i < faixas.length - 1 ? Math.min(f.ate, max) : max;
    const largura = pos(fim) - pos(ini);
    ini = fim;
    return <span key={f.chave} className={`faixa-${f.chave}`} style={{ width: `${largura.toFixed(2)}%` }} title={f.legenda || f.rotulo} />;
  });
  const marcos = [0, ...limites, max];
  return (
    <span className="regua-qb" aria-hidden="true">
      <span className="regua-faixas">{partes}</span>
      <span className="regua-marca" style={{ left: `${pos(qb).toFixed(2)}%` }} />
      {marcos.map((v, i) => {
        const ponta = i === 0 ? " inicio" : i === marcos.length - 1 ? " fim" : "";
        return (
          <span key={i} className={`regua-marco${ponta}`} style={{ left: `${pos(v).toFixed(2)}%` }}>
            {fmtNum(v)}{ponta ? "%" : ""}
          </span>
        );
      })}
    </span>
  );
}

interface Kpi {
  id: string;
  rotulo: string;
  valor: string;
  cor: string;
  icone: string;
  destaque?: boolean;
  classe?: string;
  sub?: React.ReactNode;
  filtro: (a: Atividade) => boolean; // o que a lista mostra ao clicar
}

function kpisDe(lista: Atividade[]): Kpi[] {
  const m = QS.metricas(lista);
  const f = QS.faixa(m.qb);
  const st = (id: string) => m.porStatus[id] || 0;
  const conectados = m.concl - m.quebras;
  const revertidas = lista.filter((a) => a.revertida).length;

  const kpis: Kpi[] = [
    { id: "total", rotulo: "Total OS", valor: fmtNum(m.total), icone: "fa-layer-group", cor: "#4f5d66", filtro: () => true },
    { id: "concl", rotulo: "Concluídas", valor: fmtNum(m.concl), icone: "fa-circle-check", cor: "#146b35", filtro: (a) => a.concl },
    { id: "conectados", rotulo: "Conectados", valor: fmtNum(conectados), icone: "fa-plug", cor: "#1e8c45", filtro: (a) => a.concl && !a.quebra },
    { id: "quebras", rotulo: "Quebras", valor: fmtNum(m.quebras), icone: "fa-circle-exclamation", cor: "#c8281e", filtro: (a) => a.quebra },
    {
      id: "pctConectados",
      rotulo: "% Conectados",
      valor: m.concl ? fmtPct((conectados * 100) / m.concl) : "—",
      icone: "fa-plug",
      cor: "#1e8c45",
      destaque: true,
      filtro: (a) => a.concl && !a.quebra,
      sub: m.concl ? <span title="% Conectados = conectados ÷ concluídas">conectados ÷ concluídas</span> : "sem concluídas",
    },
    {
      id: "qb",
      rotulo: "QB %",
      valor: fmtPct(m.qb),
      icone: "fa-chart-column",
      cor: corFaixa(f),
      destaque: true,
      classe: f ? `faixa-${f.chave}` : "",
      filtro: (a) => a.quebra,
      sub:
        f && m.qb !== null ? (
          <>
            <span className={`pill-qb faixa-${f.chave}`} title="QB% = quebras ÷ concluídas">{f.rotulo}</span>
            <ReguaQb qb={m.qb} />
          </>
        ) : (
          "sem concluídas"
        ),
    },
  ];
  for (const s of QS.STATUS) {
    if (s.id === "concluído" || s.id === "não concluído") continue;
    kpis.push({ id: s.id, rotulo: s.rotulo, valor: fmtNum(st(s.id)), icone: s.icone, cor: s.cor, filtro: (a) => a.st === s.id });
  }
  kpis.push({ id: "reversoes", rotulo: "Reversões", valor: fmtNum(revertidas), icone: "fa-rotate-left", cor: "#1c5fb8", filtro: (a) => !!a.revertida });
  return kpis;
}

function legendaFaixas() {
  return (CONFIG.faixas || [])
    .slice()
    .reverse()
    .map((f: any) => (
      <span key={f.chave}>
        <i style={{ background: corFaixa(f) }} />
        {f.legenda}
      </span>
    ));
}

export function KpiCards({ lista, onAbrir }: { lista: Atividade[]; onAbrir?: (l: ListaAberta) => void }) {
  const kpis = kpisDe(lista);
  return (
    <>
      <div className="kpis-grade" id="kpis">
        {kpis.map((k) => (
          <div
            key={k.id}
            className={`kpi kpi-toa kpi-clicavel${k.destaque ? " kpi-destaque" : ""}${k.classe ? " " + k.classe : ""}`}
            style={{ ["--cor" as any]: k.cor }}
            role="button"
            tabIndex={0}
            data-kpi={k.id}
            title="Ver a lista"
            onClick={() => onAbrir?.({ titulo: k.rotulo, filtro: k.filtro })}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onAbrir?.({ titulo: k.rotulo, filtro: k.filtro });
              }
            }}
          >
            <i className={`fas ${k.icone} kpi-icone`} aria-hidden="true"></i>
            <span className="kpi-label">{k.rotulo}</span>
            <strong className="kpi-valor">{k.valor}</strong>
            {k.sub ? <span className="kpi-sub">{k.sub}</span> : null}
          </div>
        ))}
      </div>
      <div className="legenda-faixas" id="legenda-kpi">
        {legendaFaixas()}
      </div>
    </>
  );
}
