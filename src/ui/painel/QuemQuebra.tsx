// Quadros "Canais que mais quebram" e "Parceiros que mais quebram", com o ofensor de cada um.
import { useMemo, useState } from "react";
import { fmtNum, fmtPct, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";
import type { ListaAberta } from "./Lista";
import { campoCanal, quemMaisQuebra } from "./quemQuebra.ts";

type Abrir = (l: ListaAberta) => void;
const MOSTRA = 5;

function Quadro({ id, titulo, singular, lista, campo, abrir, onImportar }: { id: string; titulo: string; singular: string; lista: Atividade[]; campo: string | null; abrir: Abrir; onImportar: () => void }) {
  const [tudo, setTudo] = useState(false);
  const r = useMemo(() => (campo ? quemMaisQuebra(lista, campo) : null), [lista, campo]);
  const nome = (a: Atividade) => String(a[campo!] || "").trim();
  return (
    <div className="col-lg-6">
      <section className="painel h-100 pq" id={id}>
        <h2>{titulo}</h2>
        {!r ? (
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onImportar}>
            <i className="fas fa-file-upload me-1" aria-hidden="true" />
            Importar planilha do backlog
          </button>
        ) : (
          <>
            {r.linhas.length || r.semNome ? null : <p className="texto-suave">Nenhuma quebra</p>}
            {(tudo ? r.linhas : r.linhas.slice(0, MOSTRA)).map((l) => (
              <button key={l.nome} type="button" className="qq-linha" title="Ver as quebras" onClick={() => abrir({ titulo: `Quebras · ${l.nome}`, filtro: (a) => a.quebra && nome(a) === l.nome })}>
                <span className="pq-nome">{l.nome}</span>
                <strong className="qq-n">{fmtNum(l.quebras)}</strong>
                <span className={`pill-qb faixa-${QS.faixa(l.qb)?.chave || "vazio"}`} title={`${fmtNum(l.quebras)} de ${fmtNum(l.concl)} concluídas`}>
                  {fmtPct(l.qb)}
                </span>
                {l.ofensor ? (
                  <span className="qq-ofensor" title={l.ofensor.dica}>
                    Ofensor: <b>{l.ofensor.texto}</b>, {l.ofensor.conta}
                  </span>
                ) : null}
              </button>
            ))}
            <p className="qq-rodape texto-suave">
              {r.linhas.length > MOSTRA ? (
                <button type="button" onClick={() => setTudo(!tudo)}>
                  {tudo ? "Ver menos" : `Ver todos (${fmtNum(r.linhas.length)})`}
                </button>
              ) : null}
              {r.semNome ? (
                <button type="button" onClick={() => abrir({ titulo: `Quebras sem ${singular}`, filtro: (a) => a.quebra && !nome(a) })}>
                  Sem {singular}: {fmtNum(r.semNome)}
                </button>
              ) : null}
            </p>
          </>
        )}
      </section>
    </div>
  );
}

export function QuemQuebra({ lista, abrir, onImportar }: { lista: Atividade[]; abrir: Abrir; onImportar: () => void }) {
  const temParceiro = lista.some((a) => a.parceiro);
  return (
    <div className="row g-3 mb-4">
      <Quadro id="canais" titulo="Canais que mais quebram" singular="canal" lista={lista} campo={campoCanal(lista)} abrir={abrir} onImportar={onImportar} />
      <Quadro id="parceiros" titulo="Parceiros que mais quebram" singular="parceiro" lista={lista} campo={temParceiro ? "parceiro" : null} abrir={abrir} onImportar={onImportar} />
    </div>
  );
}
