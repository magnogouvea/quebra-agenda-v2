import { fmtNum } from "../domain";
import { QuebraService as QS } from "../domain";
import type { Atividade, Excluidos } from "../types";

// Filtros do painel: por padrão tudo marcado; clicar DESmarca um valor (vai pra "excluidos").
// Mesma semântica de QuebraService.filtrar.
const CAMPOS = QS.FILTROS.filter((f: any) => ["uf", "subcluster", "cid", "janela"].includes(f.id));

export function Filtros({
  base,
  excluidos,
  setExcluidos,
}: {
  base: Atividade[];
  excluidos: Excluidos;
  setExcluidos: (e: Excluidos) => void;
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

  return (
    <section className="secao">
      <div className="secao-titulo">
        <h2>Filtros {ativos ? <span className="pill faixa-critico">{ativos} ativo(s)</span> : null}</h2>
        {ativos ? (
          <button className="btn-limpar" onClick={() => setExcluidos({})}>
            Limpar filtros
          </button>
        ) : (
          <span className="nota">clique num valor para tirá-lo da conta</span>
        )}
      </div>
      <div className="filtros">
        {CAMPOS.map((f: any) => {
          const opcoes = QS.opcoesFiltro(base, f);
          const fora = excluidos[f.id] || new Set<string>();
          return (
            <div className="filtro" key={f.id}>
              <div className="filtro-rot">{f.rotulo}</div>
              <div className="chips">
                {opcoes.map((o: any) => (
                  <span
                    key={o.valor}
                    className={`chip${fora.has(o.valor) ? "" : " on"}`}
                    onClick={() => alternar(f.id, o.valor)}
                  >
                    {o.valor}
                    <small>{fmtNum(o.qtd)}</small>
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
