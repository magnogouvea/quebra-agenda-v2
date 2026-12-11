import { animate, AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { corFaixa, fmtNum, fmtPct } from "../../core/utils.js";
import { QuebraService as QS } from "../domain";
import { baseGrande } from "./dados";

const BASE = baseGrande(6000, 5);
const SEGS = [
  { id: "LOJA PRÓPRIA", rotulo: "Loja própria" },
  { id: "PARCEIRO PME", rotulo: "Parceiro PME" },
  { id: "DIGITAL", rotulo: "Digital" },
  { id: "TODOS", rotulo: "Todos os canais" },
];

function Numero({ v, sufixo }: { v: number; sufixo?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const c = animate(n, v, { duration: 0.8, ease: "easeOut", onUpdate: (x) => setN(x) });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return <>{sufixo === "%" ? fmtPct(n) : fmtNum(Math.round(n))}</>;
}

export function Animacoes() {
  const [seg, setSeg] = useState("TODOS");

  const dados = useMemo(() => {
    const linhas = seg === "TODOS" ? BASE : BASE.filter((l) => l.canal === seg);
    const total = linhas.length;
    const concl = linhas.filter((l) => l.status === "concluído").length;
    const quebras = linhas.filter((l) => l.qb).length;
    const qb = concl ? (quebras * 100) / concl : 0;
    const porUn = new Map<string, { total: number; quebras: number }>();
    for (const l of linhas) {
      const o = porUn.get(l.un) || { total: 0, quebras: 0 };
      o.total++;
      if (l.qb) o.quebras++;
      porUn.set(l.un, o);
    }
    const rank = [...porUn.entries()]
      .map(([un, v]) => ({ un, qb: v.total ? (v.quebras * 100) / v.total : 0, total: v.total }))
      .filter((r) => r.total > 20)
      .sort((a, b) => b.qb - a.qb)
      .slice(0, 6);
    return { total, concl, quebras, qb, rank };
  }, [seg]);

  const f = QS.faixa(dados.qb);

  return (
    <div>
      <div className="btn-group btn-group-sm mb-3" role="group">
        {SEGS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`btn ${seg === s.id ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => setSeg(s.id)}
          >
            {s.rotulo}
          </button>
        ))}
      </div>

      <div className="anim-kpis mb-3">
        {[
          { rot: "Total OS", v: dados.total, cor: "#4f5d66" },
          { rot: "Concluídas", v: dados.concl, cor: "#146b35" },
          { rot: "Quebras", v: dados.quebras, cor: "#c8281e" },
        ].map((k) => (
          <motion.div key={k.rot} className="anim-kpi" style={{ ["--cor" as any]: k.cor }} whileHover={{ y: -3 }}>
            <span>{k.rot}</span>
            <strong>
              <Numero v={k.v} />
            </strong>
          </motion.div>
        ))}
        <motion.div className="anim-kpi anim-kpi-qb" style={{ ["--cor" as any]: corFaixa(f) }} whileHover={{ y: -3 }} layout>
          <span>QB%</span>
          <strong style={{ color: corFaixa(f) }}>
            <Numero v={dados.qb} sufixo="%" />
          </strong>
          <span className="anim-faixa" style={{ color: corFaixa(f) }}>
            {f?.rotulo}
          </span>
        </motion.div>
      </div>

      <div className="anim-rank">
        <div className="anim-rank-tit">Piores U.N (reordena com transição ao trocar o canal)</div>
        <AnimatePresence>
          {dados.rank.map((r, i) => (
            <motion.div
              key={r.un}
              layout
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className="anim-rank-linha"
            >
              <span className="anim-rank-pos" style={{ background: corFaixa(QS.faixa(r.qb)) }}>
                {i + 1}
              </span>
              <span className="anim-rank-un">{r.un}</span>
              <span className="anim-rank-trilho">
                <motion.i
                  layout
                  style={{ background: corFaixa(QS.faixa(r.qb)) }}
                  animate={{ width: `${Math.min(100, (r.qb / 45) * 100)}%` }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                />
              </span>
              <span className="anim-rank-qb">{fmtPct(r.qb)}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
