import { useMemo, useState } from "react";
import { corFaixa, fmtNum, fmtPct } from "../../core/utils.js";
import { CONFIG } from "../domain";
import { QuebraService as QS } from "../domain";
import type { Atividade } from "../types";

function LegendaFaixas() {
  return (
    <div className="legenda-faixas" data-legenda="">
      {(CONFIG.faixas || [])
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

const DIMS: { id: keyof Atividade; rotulo: string; nome: string; vazio: string }[] = [
  { id: "subcluster", rotulo: "Subcluster", nome: "subcluster", vazio: "(sem subcluster)" },
  { id: "cid", rotulo: "Cidade", nome: "cidade", vazio: "(sem cidade)" },
  { id: "un", rotulo: "U.N", nome: "U.N", vazio: "(sem U.N)" },
];

function PillQb({ qb }: { qb: number | null }) {
  const f = QS.faixa(qb);
  if (!f || qb === null) return null;
  return (
    <span className={`pill-qb faixa-${f.chave}`} title="QB% = quebras ÷ concluídas">
      {fmtPct(qb)}
    </span>
  );
}

// Corpo do nó: quebras abertas por código de baixa (igual ao drill-down do sistema).
function Corpo({ grupo }: { grupo: any }) {
  const quebras = grupo.itens.filter((a: Atividade) => a.quebra);
  if (!quebras.length) return <div className="arv-corpo">Nenhuma quebra neste grupo.</div>;
  const porCb = QS.agrupar(quebras, "cb", "total", "(sem código)").slice(0, 10);
  return (
    <div className="arv-corpo">
      <table className="arv-tabela">
        <tbody>
          {porCb.map((g: any) => (
            <tr key={g.chave}>
              <td>{g.chave}</td>
              <td className="txt-quebra">{fmtNum(g.total)}</td>
              <td>{fmtPct((g.total * 100) / quebras.length)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Ranking({ lista }: { lista: Atividade[] }) {
  const [dim, setDim] = useState<keyof Atividade>("subcluster");
  const def = DIMS.find((d) => d.id === dim)!;
  const grupos = useMemo(() => QS.agrupar(lista, dim, "qb", def.vazio), [lista, dim, def.vazio]);

  return (
    <section className="painel h-100">
      <div className="painel-titulo d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h2 className="mb-0">
          Ranking <span id="ranking-nome">{def.nome}</span>
        </h2>
        <div className="btn-group btn-group-sm" id="ranking-dim" role="group" aria-label="Agrupar ranking por">
          {DIMS.map((d) => (
            <button
              key={d.id as string}
              type="button"
              className={`btn ${d.id === dim ? "btn-primary" : "btn-outline-primary"}`}
              data-dim={d.id as string}
              onClick={() => setDim(d.id)}
            >
              {d.rotulo}
            </button>
          ))}
        </div>
      </div>
      <LegendaFaixas />

      <div className="arvore" id="ranking">
        {grupos.map((g: any, i: number) => {
          const f = QS.faixa(g.qb);
          const classe = f ? ` faixa-${f.chave}` : "";
          return (
            <details className={`arv-no nivel-0${classe}`} key={g.chave} data-no={`${dim as string}:${g.chave}`} data-nivel="0">
              <summary className="arv-resumo">
                <span className="arv-titulo">
                  <span className={`rank-pos${classe}`}>{i + 1}</span>
                  <strong>{g.chave}</strong>
                </span>
                <span className="arv-direita">
                  <span className="arv-num">
                    Total: <b>{fmtNum(g.total)}</b>
                  </span>
                  <span className="arv-num">
                    Concl: <b className="txt-ok">{fmtNum(g.concl)}</b>
                  </span>
                  <span className="arv-num">
                    Quebra: <b className="txt-quebra">{fmtNum(g.quebras)}</b>
                  </span>
                  <PillQb qb={g.qb} />
                </span>
              </summary>
              <Corpo grupo={g} />
            </details>
          );
        })}
      </div>
    </section>
  );
}
