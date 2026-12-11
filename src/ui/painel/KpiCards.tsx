import { FAIXAS } from "../domain";
import { fmtNum, fmtPct } from "../domain";
import { QuebraService as QS } from "../domain";
import type { Atividade } from "../types";

// Régua de QB% (mesma ideia do cartoes.js: faixas lado a lado + marcador no valor)
function ReguaQb({ qb }: { qb: number }) {
  const limites = FAIXAS.slice(0, -1).map((f) => f.ate);
  const ultimo = limites[limites.length - 1] ?? 30;
  const max = Math.max(Math.ceil((ultimo + 8) / 5) * 5, Math.ceil((qb + 3) / 5) * 5);
  const pos = (v: number) => Math.min(100, Math.max(0, (v * 100) / max));
  let ini = 0;
  const partes = FAIXAS.map((f, i) => {
    const fim = i < FAIXAS.length - 1 ? Math.min(f.ate, max) : max;
    const largura = pos(fim) - pos(ini);
    ini = fim;
    return <span key={f.chave} className={`faixa-${f.chave}`} style={{ width: `${largura}%` }} title={f.legenda} />;
  });
  const marcos = [0, ...limites, max];
  return (
    <div className="regua" aria-hidden>
      <div className="regua-faixas">{partes}</div>
      <span className="regua-marca" style={{ left: `${pos(qb)}%` }} />
      {marcos.map((v, i) => {
        const ponta = i === 0 ? " inicio" : i === marcos.length - 1 ? " fim" : "";
        return (
          <span key={i} className={`regua-num${ponta}`} style={{ left: `${pos(v)}%` }}>
            {fmtNum(v)}
            {ponta ? "%" : ""}
          </span>
        );
      })}
    </div>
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
}

function kpisDe(lista: Atividade[]): Kpi[] {
  const m = QS.metricas(lista);
  const f = QS.faixa(m.qb);
  const st = (id: string) => m.porStatus[id] || 0;
  const conectados = m.concl - m.quebras;
  const revertidas = lista.filter((a) => a.revertida).length;

  const kpis: Kpi[] = [
    { id: "total", rotulo: "Total OS", valor: fmtNum(m.total), cor: "#4f5d66", icone: "▦" },
    { id: "concl", rotulo: "Concluídas", valor: fmtNum(m.concl), cor: "#146b35", icone: "✔" },
    { id: "conectados", rotulo: "Conectados", valor: fmtNum(conectados), cor: "#1e8c45", icone: "🔌" },
    { id: "quebras", rotulo: "Quebras", valor: fmtNum(m.quebras), cor: "#c8281e", icone: "！" },
    {
      id: "pctConectados",
      rotulo: "% Conectados",
      valor: m.concl ? fmtPct((conectados * 100) / m.concl) : "—",
      cor: "#1e8c45",
      icone: "🔌",
      destaque: true,
      sub: m.concl ? <span title="conectados ÷ concluídas">conectados ÷ concluídas</span> : "sem concluídas",
    },
    {
      id: "qb",
      rotulo: "QB %",
      valor: fmtPct(m.qb),
      cor: f ? f.cor : "#4f5d66",
      icone: "📊",
      destaque: true,
      classe: f ? `faixa-${f.chave}` : "",
      sub:
        f && m.qb !== null ? (
          <>
            <span className={`pill faixa-${f.chave}`} title="QB% = quebras ÷ concluídas">
              {f.rotulo}
            </span>
            <ReguaQb qb={m.qb} />
          </>
        ) : (
          "sem concluídas"
        ),
    },
  ];
  for (const s of QS.STATUS) {
    if (s.id === "concluído" || s.id === "não concluído") continue;
    kpis.push({ id: s.id, rotulo: s.rotulo, valor: fmtNum(st(s.id)), cor: s.cor, icone: s.icone });
  }
  kpis.push({ id: "reversoes", rotulo: "Reversões", valor: fmtNum(revertidas), cor: "#1c5fb8", icone: "↺" });
  return kpis;
}

export function KpiCards({ lista }: { lista: Atividade[] }) {
  const kpis = kpisDe(lista);
  return (
    <>
      <div className="kpis">
        {kpis.map((k) => (
          <div
            key={k.id}
            className={`kpi${k.destaque ? " kpi-destaque" : ""}`}
            style={{ ["--cor" as string]: k.cor }}
            role="button"
            tabIndex={0}
            title="Ver a lista (no sistema completo abre a tabela filtrada)"
          >
            <span className="kpi-icone">{k.icone.startsWith("fa-") ? "" : k.icone}</span>
            <span className="kpi-label">{k.rotulo}</span>
            <strong className="kpi-valor">{k.valor}</strong>
            {k.sub ? <span className="kpi-sub">{k.sub}</span> : null}
          </div>
        ))}
      </div>
      <div className="legenda">
        {FAIXAS.slice().reverse().map((f) => (
          <span key={f.chave}>
            <i style={{ background: f.cor }} />
            {f.legenda}
          </span>
        ))}
      </div>
    </>
  );
}
