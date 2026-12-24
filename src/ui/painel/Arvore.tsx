// Arvore — lista que abre em níveis (como os acordeões do BI). Versão React do
// js/components/Arvore.js do Farol: mesmas classes CSS (arv-no, arv-resumo, arv-linha…).
// Os filhos só são montados quando o nó é aberto, e o que estava aberto continua
// aberto quando a lista muda (filtro, segmento…).
import { useCallback, useState, type ReactNode } from "react";

export interface NoArvore {
  id: string; // único na árvore (lembra o que estava aberto)
  classe?: string; // ex.: "faixa-critico"
  titulo: ReactNode; // lado esquerdo
  direita?: ReactNode; // resumo à direita (nós "inline")
  celulas?: ReactNode[]; // valores das colunas (nós em modo tabela)
  filhos?: () => NoArvore[]; // criados só ao abrir
  conteudo?: () => ReactNode; // folha: o que aparece ao abrir (ex.: cartões)
  vazio?: string; // texto quando filhos() vem vazio
}

/** curto: nome da coluna em telas estreitas */
export type Coluna = string | { nome: string; curto: string };

interface Props {
  nos: NoArvore[];
  colunas?: Coluna[];
  tituloColuna?: string;
  vazio?: string;
  className?: string;
  id?: string;
}

export function Arvore({ nos, colunas, tituloColuna = "", vazio = "Nada para mostrar", className = "", id }: Props) {
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());
  const alternar = useCallback((idNo: string, aberto: boolean) => {
    setAbertos((ant) => {
      if (ant.has(idNo) === aberto) return ant;
      const novo = new Set(ant);
      if (aberto) novo.add(idNo);
      else novo.delete(idNo);
      return novo;
    });
  }, []);
  const estilo = colunas ? ({ "--arv-cols": colunas.length } as React.CSSProperties) : undefined;
  return (
    <div className={`arvore ${className}`.trim()} id={id}>
      {colunas && (
        <div className="arv-cabecalho" style={estilo}>
          <span>{tituloColuna}</span>
          {colunas.map((c) => (
            <span className="num" key={typeof c === "string" ? c : c.nome}>
              {typeof c === "string" ? (
                c
              ) : (
                <>
                  <span className="col-nome">{c.nome}</span>
                  <span className="col-curto" aria-hidden="true">
                    {c.curto}
                  </span>
                </>
              )}
            </span>
          ))}
        </div>
      )}
      {nos.length ? (
        nos.map((no) => <No key={no.id} no={no} nivel={0} colunas={colunas} abertos={abertos} alternar={alternar} />)
      ) : (
        <p className="text-muted text-center py-4 mb-0">{vazio}</p>
      )}
    </div>
  );
}

interface PropsNo {
  no: NoArvore;
  nivel: number;
  colunas?: Coluna[];
  abertos: Set<string>;
  alternar: (id: string, aberto: boolean) => void;
}

function Resumo({ no, colunas }: { no: NoArvore; colunas?: Coluna[] }) {
  if (colunas && no.celulas) {
    return (
      <span className="arv-linha" style={{ "--arv-cols": colunas.length } as React.CSSProperties}>
        <span className="arv-titulo">{no.titulo}</span>
        {no.celulas.map((v, i) => (
          <span className="num" key={i}>
            {v === 0 || v ? v : ""}
          </span>
        ))}
      </span>
    );
  }
  return (
    <>
      <span className="arv-titulo">{no.titulo}</span>
      {no.direita ? <span className="arv-direita">{no.direita}</span> : null}
    </>
  );
}

function No({ no, nivel, colunas, abertos, alternar }: PropsNo) {
  const aberto = abertos.has(no.id);
  let corpo: ReactNode = null;
  if (aberto) {
    if (no.filhos) {
      const filhos = no.filhos();
      corpo = filhos.length ? (
        filhos.map((f) => <No key={f.id} no={f} nivel={nivel + 1} colunas={colunas} abertos={abertos} alternar={alternar} />)
      ) : (
        <p className="arv-vazio">{no.vazio || "Nada para mostrar"}</p>
      );
    } else if (no.conteudo) corpo = <div className="arv-conteudo">{no.conteudo()}</div>;
  }
  return (
    <details
      className={`arv-no nivel-${nivel} ${no.classe || ""}`.trim()}
      data-no={no.id}
      data-nivel={nivel}
      open={aberto}
      onToggle={(e) => {
        e.stopPropagation();
        alternar(no.id, (e.currentTarget as HTMLDetailsElement).open);
      }}
    >
      <summary className="arv-resumo">
        <Resumo no={no} colunas={colunas} />
      </summary>
      <div className="arv-corpo">{corpo}</div>
    </details>
  );
}
