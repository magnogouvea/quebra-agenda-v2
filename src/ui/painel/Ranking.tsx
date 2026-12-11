import { useMemo, useState } from "react";
import { fmtNum, fmtPct } from "../domain";
import { QuebraService as QS } from "../domain";
import type { Atividade, Grupo } from "../types";

const DIMS: { id: keyof Atividade; rotulo: string; vazio: string }[] = [
  { id: "subcluster", rotulo: "Subcluster", vazio: "(sem subcluster)" },
  { id: "cid", rotulo: "Cidade", vazio: "(sem cidade)" },
  { id: "un", rotulo: "U.N", vazio: "(sem U.N)" },
  { id: "canal", rotulo: "Canal", vazio: "(sem canal)" },
];

function corQb(qb: number | null) {
  const f = QS.faixa(qb);
  return f ? f.cor : "#cbd3dc";
}

function Filhos({ grupo }: { grupo: Grupo }) {
  // Quebras do grupo, abertas por código de baixa (igual ao drill-down do sistema)
  const quebras = grupo.itens.filter((a) => a.quebra);
  const porCb = QS.agrupar(quebras, "cb", "total", "(sem código)").slice(0, 8);
  if (!quebras.length) return <div className="rank-filhos">Nenhuma quebra neste grupo.</div>;
  return (
    <div className="rank-filhos">
      {porCb.map((g: any) => (
        <div className="rank-sub" key={g.chave}>
          <span>{g.chave}</span>
          <span>{fmtNum(g.total)}</span>
          <span>—</span>
          <span className="rank-num quebra">{fmtNum(g.total)}</span>
          <span>{fmtPct((g.total * 100) / quebras.length)}</span>
        </div>
      ))}
    </div>
  );
}

export function Ranking({ lista }: { lista: Atividade[] }) {
  const [dim, setDim] = useState<keyof Atividade>("subcluster");
  const [aberto, setAberto] = useState<string | null>(null);

  const def = DIMS.find((d) => d.id === dim)!;
  const grupos = useMemo(() => QS.agrupar(lista, dim, "qb", def.vazio), [lista, dim, def.vazio]);
  const maxQb = Math.max(1, ...grupos.map((g: any) => g.qb ?? 0));

  return (
    <section className="secao">
      <div className="secao-titulo">
        <h2>Ranking por {def.rotulo.toLowerCase()} · QB%</h2>
        <div className="chips">
          {DIMS.map((d) => (
            <span
              key={d.id as string}
              className={`chip${d.id === dim ? " on" : ""}`}
              onClick={() => {
                setDim(d.id);
                setAberto(null);
              }}
            >
              {d.rotulo}
            </span>
          ))}
        </div>
      </div>

      <div className="rank-cab">
        <span>{def.rotulo}</span>
        <span>Total</span>
        <span>Concl</span>
        <span>Quebra</span>
        <span>QB%</span>
      </div>

      {grupos.map((g: any) => {
        const f = QS.faixa(g.qb);
        const estaAberto = aberto === g.chave;
        return (
          <div className={`rank-item${estaAberto ? " aberto" : ""}`} key={g.chave}>
            <div className="rank-linha" onClick={() => setAberto(estaAberto ? null : g.chave)}>
              <span className="rank-nome">
                <span className="rank-chev">▶</span>
                {g.chave}
              </span>
              <span className="rank-num">{fmtNum(g.total)}</span>
              <span className="rank-num ok">{g.concl ? fmtNum(g.concl) : ""}</span>
              <span className="rank-num quebra">{g.quebras ? fmtNum(g.quebras) : ""}</span>
              <span className="rank-qb">
                {f && g.qb !== null ? <span className={`pill faixa-${f.chave}`}>{fmtPct(g.qb)}</span> : <span className="pill pill-vazio">—</span>}
                <div className="barra-qb">
                  <i style={{ width: `${((g.qb ?? 0) / maxQb) * 100}%`, background: corQb(g.qb) }} />
                </div>
              </span>
            </div>
            {estaAberto ? <Filhos grupo={g} /> : null}
          </div>
        );
      })}
    </section>
  );
}
