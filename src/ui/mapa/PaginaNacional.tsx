import { useEffect, useMemo, useState } from "react";
import { ArquivoAcumulado, type TotalUf } from "../../core/AcumuladoUf";
import { corFaixa, fmtNum, fmtPct } from "../../core/utils.js";
import { CONFIG, QuebraService as QS } from "../domain";
import { MapaChoropleth, type UfDado } from "./MapaChoropleth";

function LegendaMapa() {
  return (
    <div className="mapa-legenda">
      {(CONFIG.faixas || [])
        .slice()
        .reverse()
        .map((f: any) => (
          <span key={f.chave}>
            <i style={{ background: corFaixa(f) }} />
            {f.legenda}
          </span>
        ))}
      <span>
        <i style={{ background: "#d4dae0" }} />
        Sem dados
      </span>
    </div>
  );
}

export function PaginaNacional({ versao }: { versao: number }) {
  const [totais, setTotais] = useState<Record<string, TotalUf>>({});
  const [resumo, setResumo] = useState({ dias: 0, ufs: 0, importacoes: 0 });

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [t, r] = await Promise.all([ArquivoAcumulado.totais(), ArquivoAcumulado.resumo()]);
        if (!vivo) return;
        setTotais(t);
        setResumo(r);
      } catch {
        /* IndexedDB indisponível */
      }
    })();
    return () => {
      vivo = false;
    };
  }, [versao]);

  const dadosMapa = useMemo(() => {
    const m: Record<string, UfDado> = {};
    for (const uf in totais) {
      const t = totais[uf];
      m[uf] = { total: t.total, concl: t.concl, quebras: t.quebras, qb: t.qb, dias: t.dias };
    }
    return m;
  }, [totais]);

  const lista = useMemo(() => Object.values(totais).sort((a, b) => b.qb - a.qb), [totais]);
  const nac = useMemo(() => {
    const total = lista.reduce((s, t) => s + t.total, 0);
    const concl = lista.reduce((s, t) => s + t.concl, 0);
    const quebras = lista.reduce((s, t) => s + t.quebras, 0);
    return { total, concl, quebras, qb: concl ? (quebras * 100) / concl : 0 };
  }, [lista]);
  const fNac = QS.faixa(nac.qb);

  const temDados = lista.length > 0;

  return (
    <div className="nacional">
      <header className="dashboard-header d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <h1 className="h3 mb-1 titulo-compacto">
            Visão nacional <span className="fw-normal texto-suave">· QB% por estado</span>
          </h1>
          <p className="mb-0 small texto-suave">
            Dados <strong>acumulados</strong> — somam a cada importação, por dia (diferente do Painel, que mostra só o dia atual).
          </p>
        </div>
        <span className="badge bg-secondary">
          {fmtNum(resumo.dias)} dia(s) · {fmtNum(resumo.ufs)} UF com dados
        </span>
      </header>

      {/* KPIs nacionais acumulados */}
      <div className="row g-3 my-1">
        {[
          { rot: "Total OS acumulado", v: fmtNum(nac.total), cor: "#4f5d66" },
          { rot: "Concluídas", v: fmtNum(nac.concl), cor: "#146b35" },
          { rot: "Quebras", v: fmtNum(nac.quebras), cor: "#c8281e" },
          { rot: "QB% nacional", v: temDados ? fmtPct(nac.qb) : "—", cor: corFaixa(fNac) },
        ].map((k) => (
          <div className="col-6 col-lg-3" key={k.rot}>
            <div className="card h-100">
              <div className="card-body py-3" style={{ borderLeft: `4px solid ${k.cor}` }}>
                <div className="small text-muted">{k.rot}</div>
                <div className="fs-3 fw-bold" style={{ color: k.cor }}>
                  {k.v}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="row g-3 mb-4">
        <div className="col-lg-7">
          <div className="card h-100">
            <div className="card-header">
              <h2 className="h6 mb-0">
                <i className="fas fa-map-location-dot me-2"></i>Mapa acumulado — QB% por estado
              </h2>
            </div>
            <div className="card-body">
              {!temDados ? (
                <div className="alert alert-info mb-3">
                  Ainda não há dados acumulados. Importe uma extração do TOA no <strong>Painel</strong> — cada importação vai colorindo o
                  estado correspondente. Enquanto isso, os estados ficam em cinza.
                </div>
              ) : null}
              <MapaChoropleth dados={dadosMapa} />
              <LegendaMapa />
            </div>
          </div>
        </div>

        <div className="col-lg-5">
          <div className="card h-100">
            <div className="card-header">
              <h2 className="h6 mb-0">
                <i className="fas fa-ranking-star me-2"></i>Estados com dados
              </h2>
            </div>
            <div className="card-body">
              {!temDados ? (
                <p className="text-muted mb-0">Nenhum estado com dados ainda.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle mb-0">
                    <thead>
                      <tr>
                        <th>UF</th>
                        <th className="text-end">Total</th>
                        <th className="text-end">Concl</th>
                        <th className="text-end">Quebras</th>
                        <th className="text-end">QB%</th>
                        <th className="text-end">Dias</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lista.map((t) => {
                        const f = QS.faixa(t.qb);
                        return (
                          <tr key={t.uf}>
                            <td className="fw-semibold">{t.uf}</td>
                            <td className="text-end">{fmtNum(t.total)}</td>
                            <td className="text-end txt-ok">{fmtNum(t.concl)}</td>
                            <td className="text-end txt-quebra">{fmtNum(t.quebras)}</td>
                            <td className="text-end">
                              <span className={`pill-qb faixa-${f?.chave}`}>{fmtPct(t.qb)}</span>
                            </td>
                            <td className="text-end text-muted">{fmtNum(t.dias)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <footer className="text-center small text-muted mt-2 mb-4">
        Acumulado guardado no navegador (IndexedDB). Reimportar o mesmo dia substitui aquele dia; dias diferentes se somam.
      </footer>
    </div>
  );
}
