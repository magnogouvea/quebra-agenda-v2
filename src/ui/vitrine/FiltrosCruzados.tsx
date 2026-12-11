import { useMemo, useState } from "react";
import { corFaixa, fmtNum, fmtPct } from "../../core/utils.js";
import { QuebraService as QS } from "../domain";
import { baseGrande, type LinhaTabela } from "./dados";

const BASE = baseGrande(6000, 23);

type Dim = "canal" | "status" | "regiao";
interface Sel {
  canal?: string;
  status?: string;
  uf?: string;
}

const REGIAO_UF: Record<string, string> = {}; // preenchido abaixo
import { UFS } from "./dados";
for (const u of UFS) REGIAO_UF[u.sigla] = u.regiao;

function agrupa(linhas: LinhaTabela[], dim: Dim) {
  const m = new Map<string, { total: number; quebras: number }>();
  for (const l of linhas) {
    const chave = dim === "regiao" ? REGIAO_UF[l.uf] : (l as any)[dim];
    const o = m.get(chave) || { total: 0, quebras: 0 };
    o.total++;
    if (l.qb) o.quebras++;
    m.set(chave, o);
  }
  return [...m.entries()].map(([chave, v]) => ({ chave, ...v })).sort((a, b) => b.total - a.total);
}

function Barras({
  titulo,
  icone,
  dados,
  campo,
  sel,
  onPick,
}: {
  titulo: string;
  icone: string;
  dados: { chave: string; total: number; quebras: number }[];
  campo: keyof Sel;
  sel: Sel;
  onPick: (v: string) => void;
}) {
  const max = Math.max(1, ...dados.map((d) => d.total));
  return (
    <div className="xf-bloco">
      <div className="xf-titulo">
        <i className={`fas ${icone} me-2`}></i>
        {titulo}
      </div>
      {dados.map((d) => {
        const ativo = sel[campo] === d.chave;
        const outroAtivo = sel[campo] && !ativo;
        const qb = d.total ? (d.quebras * 100) / Math.max(1, d.total) : 0;
        return (
          <button
            key={d.chave}
            type="button"
            className={`xf-barra${ativo ? " on" : ""}${outroAtivo ? " off" : ""}`}
            onClick={() => onPick(d.chave)}
            title="Clique para filtrar tudo por este valor"
          >
            <span className="xf-rot">{d.chave}</span>
            <span className="xf-trilho">
              <i style={{ width: `${(d.total / max) * 100}%`, background: corFaixa(QS.faixa(qb)) }} />
            </span>
            <span className="xf-val">{fmtNum(d.total)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FiltrosCruzados() {
  const [sel, setSel] = useState<Sel>({});

  const filtrada = useMemo(
    () =>
      BASE.filter(
        (l) =>
          (!sel.canal || l.canal === sel.canal) &&
          (!sel.status || l.status === sel.status) &&
          (!sel.uf || REGIAO_UF[l.uf] === sel.uf),
      ),
    [sel],
  );

  const total = filtrada.length;
  const concl = filtrada.filter((l) => l.status === "concluído").length;
  const quebras = filtrada.filter((l) => l.qb).length;
  const qb = concl ? (quebras * 100) / concl : 0;
  const f = QS.faixa(qb);

  const toggle = (campo: keyof Sel, v: string) => setSel((s) => ({ ...s, [campo]: s[campo] === v ? undefined : v }));

  const chips = Object.entries(sel).filter(([, v]) => v) as [keyof Sel, string][];

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <span className="text-muted small">Filtros ativos:</span>
        {chips.length ? (
          chips.map(([k, v]) => (
            <span key={k} className="badge bg-primary xf-chip" role="button" onClick={() => toggle(k, v)}>
              {v} <i className="fas fa-xmark ms-1"></i>
            </span>
          ))
        ) : (
          <span className="small text-muted">nenhum — clique em qualquer barra</span>
        )}
        {chips.length ? (
          <button className="btn btn-sm btn-outline-secondary ms-1" onClick={() => setSel({})}>
            Limpar
          </button>
        ) : null}
      </div>

      <div className="xf-kpis mb-3">
        <div className="xf-kpi">
          <span>Total OS</span>
          <strong>{fmtNum(total)}</strong>
        </div>
        <div className="xf-kpi">
          <span>Concluídas</span>
          <strong>{fmtNum(concl)}</strong>
        </div>
        <div className="xf-kpi">
          <span>Quebras</span>
          <strong className="txt-quebra">{fmtNum(quebras)}</strong>
        </div>
        <div className="xf-kpi xf-kpi-destaque" style={{ borderColor: corFaixa(f) }}>
          <span>QB%</span>
          <strong style={{ color: corFaixa(f) }}>{fmtPct(qb)}</strong>
        </div>
      </div>

      <div className="xf-grade">
        <Barras titulo="Por canal de venda" icone="fa-store" dados={agrupa(filtrada, "canal")} campo="canal" sel={sel} onPick={(v) => toggle("canal", v)} />
        <Barras titulo="Por status" icone="fa-list-check" dados={agrupa(filtrada, "status")} campo="status" sel={sel} onPick={(v) => toggle("status", v)} />
        <Barras titulo="Por região" icone="fa-earth-americas" dados={agrupa(filtrada, "regiao")} campo="uf" sel={sel} onPick={(v) => toggle("uf", v)} />
      </div>
      <p className="small text-muted mt-2 mb-0">
        Clique numa barra de qualquer painel: os KPIs e os outros dois painéis recalculam na hora (cross-filter).
      </p>
    </div>
  );
}
