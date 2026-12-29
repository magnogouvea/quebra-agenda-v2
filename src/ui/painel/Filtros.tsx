// Filtros do Painel — versão React do renderFiltros/renderRegionalFiltro do Farol:
// troca de regional (só as que têm o mínimo de atividades) e os campos de
// QuebraService.FILTROS (subcluster só se cadastrado; parceiro/canal/subgrupo só com a base;
// os "adm" — vendedor — nunca: a v2 é pública e não mostra nome de vendedor).
// Marcado = entra na conta; desmarcar manda o valor para "excluidos".
import { useState } from "react";
import { CONFIG, fmtNum, QuebraService as QS } from "../domain";
import type { Atividade, Excluidos } from "../types";

/** Regionais com atividades suficientes (como a aba Regionais) + a escolhida. */
export function regionaisComDados(todasGerais: Atividade[], atual: string) {
  const cont: Record<string, number> = {};
  for (const a of todasGerais) if (a.regional) cont[a.regional] = (cont[a.regional] || 0) + 1;
  const minimo = Math.max(1, CONFIG.minimoAtividadesRegional || 0);
  return Object.keys(CONFIG.regionais || {})
    .filter((r) => (cont[r] || 0) >= minimo || r === atual)
    .map((r) => ({ sigla: r, qtd: cont[r] || 0 }));
}

export function Filtros({
  base,
  excluidos,
  setExcluidos,
  regional,
  setRegional,
  todasGerais,
}: {
  base: Atividade[];
  excluidos: Excluidos;
  setExcluidos: (e: Excluidos) => void;
  regional: string;
  setRegional: (r: string) => void;
  todasGerais: Atividade[];
}) {
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());
  const ativos = Object.values(excluidos).filter((s) => s && s.size).length;
  const temSub = base.some((a) => a.subcluster); // v7.13: só onde há subcluster (RBS e Nordeste)
  const temBase = base.some((a) => a.parceiro || a.canal || a.subgrupo);
  const campos = QS.FILTROS.filter((f: any) => (f.id !== "subcluster" || temSub) && (!f.base || temBase) && !f.adm);
  const regionais = regionaisComDados(todasGerais, regional);
  const principal = regional === CONFIG.regiao;

  const copia = (): Excluidos => {
    const prox: Excluidos = {};
    for (const k of Object.keys(excluidos)) prox[k] = new Set(excluidos[k]);
    return prox;
  };
  function alternar(id: string, valor: string) {
    const prox = copia();
    if (!prox[id]) prox[id] = new Set();
    if (prox[id].has(valor)) prox[id].delete(valor);
    else prox[id].add(valor);
    setExcluidos(prox);
  }
  function marcarTodos(id: string, valores: string[], ligar: boolean) {
    const prox = copia();
    prox[id] = ligar ? new Set() : new Set(valores);
    setExcluidos(prox);
  }

  return (
    <details className="card mb-3 card-filtros" id="card-filtros">
      <summary className="card-header d-flex justify-content-between align-items-center">
        <span className="h6 mb-0">
          <i className="fas fa-filter me-2" aria-hidden="true" />
          Filtros <span className={`filtros-regional-resumo ms-1${principal ? "" : " outra"}`}>Regional {regional}</span>
          {ativos ? (
            <span className="badge bg-danger ms-1">
              {ativos} ativo{ativos > 1 ? "s" : ""}
            </span>
          ) : null}
        </span>
        <span className="small text-muted">clique para abrir</span>
      </summary>
      <div className="card-body">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div className="filtro-regional" role="group" aria-label="Regional mostrada no painel">
            <span className="filtro-regional-rotulo">
              <i className="fas fa-earth-americas me-1" aria-hidden="true" />
              Regional
            </span>
            {regionais.map((r) => (
              <button
                key={r.sigla}
                type="button"
                className={`btn btn-sm ${r.sigla === regional ? "btn-primary" : "btn-outline-primary"}`}
                aria-pressed={r.sigla === regional}
                title={`${fmtNum(r.qtd)} atividades`}
                onClick={() => setRegional(r.sigla)}
              >
                {r.sigla}
                {r.sigla === CONFIG.regiao ? " ★" : ""} <span className="filtro-regional-qtd">{fmtNum(r.qtd)}</span>
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setExcluidos({})} disabled={!ativos}>
            <i className="fas fa-eraser me-1" aria-hidden="true" />
            Limpar filtros
          </button>
        </div>
        <div className="filtros-grade" id="filtros">
          {campos.map((f: any) => {
            const opcoes = QS.opcoesFiltro(base, f);
            const fora = excluidos[f.id] || new Set<string>();
            const dentro = opcoes.filter((o: any) => !fora.has(o.valor)).length;
            const valores = opcoes.map((o: any) => o.valor);
            return (
              <details
                className={`filtro${dentro < opcoes.length ? " filtro-ativo" : ""}`}
                data-filtro={f.id}
                key={f.id}
                open={abertos.has(f.id)}
                onToggle={(e) => {
                  const aberto = (e.currentTarget as HTMLDetailsElement).open;
                  setAbertos((ant) => {
                    if (ant.has(f.id) === aberto) return ant;
                    const n = new Set(ant);
                    if (aberto) n.add(f.id);
                    else n.delete(f.id);
                    return n;
                  });
                }}
              >
                <summary>
                  <span>{f.rotulo}</span>
                  <span className="filtro-contagem">
                    {dentro}/{opcoes.length}
                  </span>
                </summary>
                <div className="filtro-corpo">
                  <div className="filtro-acoes">
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        marcarTodos(f.id, valores, true);
                      }}
                    >
                      Todos
                    </a>{" "}
                    ·{" "}
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        marcarTodos(f.id, valores, false);
                      }}
                    >
                      Nenhum
                    </a>
                  </div>
                  {opcoes.map((o: any) => (
                    <label className="filtro-opcao" title={o.valor} key={o.valor}>
                      <input type="checkbox" className="form-check-input" value={o.valor} checked={!fora.has(o.valor)} onChange={() => alternar(f.id, o.valor)} />
                      <span>{o.valor}</span>
                      <small className="text-muted">{fmtNum(o.qtd)}</small>
                    </label>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </details>
  );
}
