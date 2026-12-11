import { fmtNum } from "../domain";
import { QuebraService as QS } from "../domain";
import type { Atividade, Excluidos } from "../types";

// Mesmos campos e semântica do painel: marcado = entra na conta; desmarcar manda pra "excluidos".
const CAMPOS = QS.FILTROS.filter((f: any) => ["uf", "subcluster", "cid", "janela"].includes(f.id));

export function Filtros({
  base,
  excluidos,
  setExcluidos,
  regional,
  qtdRegional,
}: {
  base: Atividade[];
  excluidos: Excluidos;
  setExcluidos: (e: Excluidos) => void;
  regional: string;
  qtdRegional: number;
}) {
  const ativos = Object.values(excluidos).reduce((s, set) => s + set.size, 0);

  function alternar(id: string, valor: string) {
    const prox: Excluidos = {};
    for (const k of Object.keys(excluidos)) prox[k] = new Set(excluidos[k]);
    if (!prox[id]) prox[id] = new Set();
    if (prox[id].has(valor)) prox[id].delete(valor);
    else prox[id].add(valor);
    setExcluidos(prox);
  }

  function marcarTodos(id: string, valores: string[], ligar: boolean) {
    const prox: Excluidos = {};
    for (const k of Object.keys(excluidos)) prox[k] = new Set(excluidos[k]);
    prox[id] = ligar ? new Set() : new Set(valores);
    setExcluidos(prox);
  }

  return (
    <details className="card mb-3 card-filtros" id="card-filtros">
      <summary className="card-header d-flex justify-content-between align-items-center">
        <span className="h6 mb-0">
          <i className="fas fa-filter me-2" aria-hidden="true"></i>Filtros{" "}
          <span className="filtros-regional-resumo ms-1">Regional {regional}</span>
          {ativos ? <span className="badge bg-danger ms-1">{ativos}</span> : null}
        </span>
        <span className="small text-muted">clique para abrir</span>
      </summary>
      <div className="card-body">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div className="filtro-regional" role="group" aria-label="Regional mostrada no painel">
            <span className="filtro-regional-rotulo">
              <i className="fas fa-earth-americas me-1" aria-hidden="true"></i>Regional
            </span>
            <button type="button" className="btn btn-sm btn-primary" aria-pressed="true" title={`${qtdRegional} atividades`}>
              {regional} ★ <span className="filtro-regional-qtd">{fmtNum(qtdRegional)}</span>
            </button>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setExcluidos({})} disabled={!ativos}>
            <i className="fas fa-eraser me-1" aria-hidden="true"></i>Limpar filtros
          </button>
        </div>
        <div className="filtros-grade" id="filtros">
          {CAMPOS.map((f: any) => {
            const opcoes = QS.opcoesFiltro(base, f);
            const fora = excluidos[f.id] || new Set<string>();
            const dentro = opcoes.filter((o: any) => !fora.has(o.valor)).length;
            const valores = opcoes.map((o: any) => o.valor);
            return (
              <details className="filtro" data-filtro={f.id} key={f.id}>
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
                      <input
                        type="checkbox"
                        className="form-check-input"
                        value={o.valor}
                        checked={!fora.has(o.valor)}
                        onChange={() => alternar(f.id, o.valor)}
                      />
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
