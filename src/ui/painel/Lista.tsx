// Lista de atividades (abre ao clicar num cartão do topo ou num aviso) — versão React do
// js/painel/lista.js do Farol: busca, ordem por status / cidade / janela e limite de linhas.
// LGPD: só o login do técnico.
import { useEffect, useMemo, useRef, useState } from "react";
import { BaseReincidentes } from "../../core/BaseReincidentes";
import { Historico } from "../../core/Historico";
import { fmtNum, QuebraService as QS } from "../domain";
import { buscaCombina } from "../../core/utils";
import type { Atividade } from "../types";
import { BadgeStatus } from "./Cartao";
import { baixarExcel, linhaExcel, nomeArquivoExcel } from "./excel";

export interface ListaAberta {
  titulo: string;
  filtro: (a: Atividade) => boolean;
  tudo?: boolean; // ignora os filtros da tela, menos o segmento (alertas)
}

type A = Atividade & Record<string, any>;
const LIMITE = 1000;

// Códigos das quebras ANTERIORES do reincidente (a busca acha "106 - " também nelas)
function codigosAnteriores(a: A): string {
  const r = a.reinc;
  if (!r) return "";
  const cods = new Set([r.ultima && r.ultima.cod, ...[...(r.ctr || []), ...(r.end || []), ...(r.local || [])].map((e: any) => e[4])]);
  return [...cods].filter(Boolean).join(" ");
}

/** Tudo o que a busca olha numa atividade (lista e ranking). */
export function textoDaAtividade(at: Atividade): string {
  const a = at as A;
  return `${a.ctr} ${a.os} ${a.login} ${a.cid} ${a.un} ${a.subcluster} ${a.endCompleto} ${a.node} ${a.janela} ${a.ativ} ${a.tos} ${QS.infoStatus(a.st).rotulo} ${a.st} ${a.stos} ${a.cb} ${a.parceiro} ${a.canal} ${a.subgrupo} ${a.reinc ? "reincidente" : ""} ${a.ipfixo ? `ip fixo ${a.ipfixo}` : ""} ${codigosAnteriores(a)} ${a.alarme ? `alarme ${a.alarme}` : ""} ${a.alarmeFora ? "fora da regra" : ""}`.replace(/\b(undefined|null)\b/g, "");
}

/** Itens da lista: filtro do cartão + busca, já ordenados (igual ao Farol). */
export function itensDaLista(filtrada: Atividade[], filtro: (a: Atividade) => boolean, busca: string): Atividade[] {
  const termo = busca.trim();
  let itens = filtrada.filter(filtro) as A[];
  if (termo)
    itens = itens.filter((a) => buscaCombina(textoDaAtividade(a), termo));
  const ordem = new Map<string, number>(QS.STATUS.map((s: any, i: number) => [s.id, i]));
  return [...itens].sort(
    (a, b) =>
      (ordem.get(a.st) ?? 99) - (ordem.get(b.st) ?? 99) ||
      String(a.cid || "").localeCompare(String(b.cid || ""), "pt-BR") ||
      QS.inicioJanela(a.janela) - QS.inicioJanela(b.janela),
  );
}

function QuebrasAntes({ a }: { a: A }) {
  const qs: any[] = BaseReincidentes.quebrasAnteriores(a.reinc);
  const linha = (q: any) => `${Historico.rotuloDia(q.dia)}${q.cod ? ` · ${q.cod}` : ""}${q.origem !== "contrato" ? ` (${q.origem})` : ""}`;
  const dica = qs.map(linha).join("\n");
  const MOSTRA = 3;
  return (
    <>
      {qs.slice(0, MOSTRA).map((q, i) => (
        <span key={i}>
          <br />
          <small className="txt-reinc" title={dica}>
            {i === 0 ? (qs.length > 1 ? "Quebras antes: " : "Quebra antes: ") : <span className="reinc-recuo" />}
            {Historico.rotuloDia(q.dia)}
            {q.cod ? (
              <>
                {" · "}
                <span className="cod-quebra">{q.cod}</span>
              </>
            ) : null}
            {q.origem !== "contrato" ? <span className="reinc-origem"> ({q.origem})</span> : null}
          </small>
        </span>
      ))}
      {qs.length > MOSTRA && (
        <>
          <br />
          <small className="txt-reinc reinc-mais" title={dica}>
            +{qs.length - MOSTRA} quebra(s) antes (passe o mouse)
          </small>
        </>
      )}
    </>
  );
}

export function Lista({
  lista,
  filtrada,
  dataRef,
  onFechar,
}: {
  lista: ListaAberta;
  filtrada: Atividade[];
  dataRef?: string;
  onFechar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    setBusca("");
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [lista]);
  const itens = useMemo(() => itensDaLista(filtrada, lista.filtro, busca) as A[], [filtrada, lista, busca]);
  const comBase = useMemo(() => filtrada.some((a) => a.parceiro || a.subgrupo), [filtrada]);
  return (
    <section className="painel mb-4" id="lista-card" ref={ref}>
      <div className="painel-titulo d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h2 className="mb-0" id="lista-titulo">
          {lista.titulo} ({fmtNum(itens.length)})
        </h2>
        <div className="d-flex gap-2">
          <input
            type="search"
            className="form-control form-control-sm busca"
            placeholder="Buscar contrato, técnico, cidade…"
            aria-label="Buscar na lista"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-sm btn-outline-success"
            title="Baixar esta lista em Excel"
            onClick={() => baixarExcel(itens.map(linhaExcel), "Lista", nomeArquivoExcel(lista.titulo, dataRef))}
          >
            <i className="fas fa-file-excel me-1" />
            Excel
          </button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onFechar}>
            <i className="fas fa-times me-1" />
            Fechar
          </button>
        </div>
      </div>
      <div className="table-responsive tabela-rolagem">
        <table className="table table-sm table-hover mb-0 tabela-painel" id="tabela-lista">
          <thead>
            <tr>
              <th>Status</th>
              <th>Contrato</th>
              <th>Cidade</th>
              <th>U.N</th>
              <th>Login</th>
              <th>Janela</th>
              <th>Início–Fim</th>
              <th>Atividade</th>
              <th>Status O.S</th>
              <th>Cód. de baixa</th>
              <th>Endereço</th>
              {comBase && (
                <>
                  <th>Parceiro</th>
                  <th>Grupo</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {itens.slice(0, LIMITE).map((a, i) => (
              <tr key={`${a.id ?? ""}|${i}`} className={a.quebra ? "linha-quebra" : ""}>
                <td>
                  <BadgeStatus st={a.st} />
                  {a.foraDaConta && (
                    <>
                      <br />
                      <small className="text-muted" title="Quebra sem janela: fora da conta">
                        fora da conta
                      </small>
                    </>
                  )}
                  {a.concluidoPeloCodigo && (
                    <>
                      <br />
                      <small className="text-muted">no TOA: {a.stToa || "sem status"}</small>
                    </>
                  )}
                </td>
                <td>
                  {a.ctr}
                  {a.reinc && (
                    <>
                      {" "}
                      <i className="fas fa-triangle-exclamation txt-reinc" title={`Reincidente: ${BaseReincidentes.resumo(a.reinc)}`} />
                    </>
                  )}
                  {a.qualificado && (
                    <>
                      {" "}
                      <i className="fas fa-phone-volume txt-qualif" title={`Qualificado (confirmado no D-1)${a.qualificado.obs ? `: ${a.qualificado.obs}` : ""}`} />
                    </>
                  )}
                </td>
                <td>{a.cid}</td>
                <td>{a.un}</td>
                <td>{a.login}</td>
                <td>{a.janela}</td>
                <td>
                  {a.ini}
                  {a.fim ? `–${a.fim}` : ""}
                </td>
                <td>{a.ativ}</td>
                <td>{a.stos}</td>
                <td className={a.quebra ? "txt-quebra" : ""}>{a.cb}</td>
                <td className="col-end" title={a.endCompleto}>
                  {a.endCompleto}
                  {a.ipfixo && (
                    <>
                      <br />
                      <small className="txt-ipfixo" title={a.ipfixo}>
                        <i className="fas fa-network-wired me-1" />
                        IP FIXO: {a.ipfixo}
                      </small>
                    </>
                  )}
                  {a.alarme && (
                    <>
                      <br />
                      <small className="txt-alarme">
                        <i className="fas fa-bell me-1" />
                        Alarme: {a.alarme}
                      </small>
                    </>
                  )}
                  {a.reinc && (
                    <>
                      <br />
                      <small className="txt-reinc">Reincidente: {BaseReincidentes.resumo(a.reinc)}</small>
                      <QuebrasAntes a={a} />
                    </>
                  )}
                  {a.qualificado && (
                    <>
                      <br />
                      <small className="txt-qualif">
                        <i className="fas fa-phone-volume me-1" />
                        Qualificado{a.qualificado.obs ? `: ${a.qualificado.obs}` : ""}
                      </small>
                    </>
                  )}
                </td>
                {comBase && (
                  <>
                    <td className="col-parceiro" title={a.parceiro}>
                      {a.parceiro}
                    </td>
                    <td title={a.subgrupo || ""}>
                      {a.grupoReal || ""}
                      {a.grupoReal && (
                        <>
                          <br />
                          <small className="texto-suave">{a.remoto ? "remoto" : "local"}</small>
                        </>
                      )}
                    </td>
                  </>
                )}
              </tr>
            ))}
            {!itens.length && (
              <tr>
                <td colSpan={comBase ? 13 : 11} className="text-muted text-center py-3">
                  Nenhuma atividade
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {itens.length > LIMITE && (
        <p className="small text-muted mt-2 mb-0">
          Mostrando {fmtNum(LIMITE)} de {fmtNum(itens.length)}. Use a busca para achar uma atividade.
        </p>
      )}
    </section>
  );
}
