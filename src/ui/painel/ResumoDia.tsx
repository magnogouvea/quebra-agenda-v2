// Topo do Painel: QB% com a distância do limite, os últimos dias, a régua do dia e o que
// ainda dá para salvar. Substitui os cartões de números e o gráfico "Status das atividades".
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Historico, type HistoricoDados } from "../../core/Historico";
import { fmtDataHora, fmtHora, horaDoToa } from "../../core/utils";
import { CONFIG, fmtNum, fmtPct, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";
import type { ListaAberta } from "./Lista";
import { filtrosDeAcao, haQuanto, minutoDosDados, partesDoDia, textoDaMeta, textoDoLimite } from "./resumoDia.ts";
import "./resumo.css";

type Abrir = (l: ListaAberta) => void;
const DIAS = 7;

/** Relógio de 30 em 30 s, para o "há X min" andar sozinho. */
function useAgora() {
  const [agora, setAgora] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return agora;
}

const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** Título do Painel: o dia dos dados e há quanto tempo o TOA os gerou. Arquivo e origem em "Detalhes". */
export function CabecalhoDia({
  retrato,
  regional,
  total,
  totalGeral,
  regionais,
  fonte,
  regras,
  onCopiar,
}: {
  retrato: any;
  regional: string;
  total: number;
  totalGeral: number;
  regionais: number;
  fonte: string;
  regras: string;
  onCopiar?: () => void;
}) {
  const agora = useAgora();
  const dia = Historico.diaIso(retrato.dataRef);
  const gerado = horaDoToa(retrato.arquivo?.modificadoEm);
  const relativo = gerado ? haQuanto(gerado, agora) : null;
  return (
    <header className="dashboard-header rd-cabecalho">
      {onCopiar ? (
        <button type="button" className="btn btn-sm btn-outline-secondary rd-copiar" id="btn-resumo" onClick={onCopiar}>
          <i className="fas fa-copy me-1" aria-hidden="true" />
          Copiar resumo
        </button>
      ) : null}
      <h1 className="mb-0">
        {dia ? `${SEMANA[new Date(`${dia}T12:00:00`).getDay()]}, ${Historico.rotuloDia(dia)}` : "Painel"}{" "}
        <span className="fw-normal texto-suave" id="titulo-regiao">
          · {regional}
        </span>
      </h1>
      <div className="texto-suave" id="subtitulo">
        {fmtNum(total)} atividades
        {gerado ? ` · dados do TOA de ${relativo ? `${fmtHora(gerado)}, ${relativo}` : fmtDataHora(gerado)}` : ""}
        <details className="rd-detalhes">
          <summary>Detalhes</summary>
          <span>{retrato.arquivo?.nome || "Arquivo do TOA"}</span>
          <span>importado em {fmtDataHora(retrato.importadoEm)}</span>
          <span>{fonte}</span>
          {regras ? <span id="segmento-regras">{regras}</span> : null}
          <span>
            {fmtNum(totalGeral)} atividades em {fmtNum(regionais)} regionais
          </span>
        </details>
      </div>
    </header>
  );
}

/** Régua das faixas de QB% com a marca do valor atual. */
function ReguaQb({ qb }: { qb: number }) {
  const faixas = CONFIG.faixas as any[];
  const limites: number[] = faixas.slice(0, -1).map((f) => f.ate);
  const max = Math.max(Math.ceil((limites[limites.length - 1] + 8) / 5) * 5, Math.ceil((qb + 3) / 5) * 5);
  const pos = (v: number) => (v * 100) / max;
  return (
    <div className="rd-regua" aria-hidden="true">
      <div className="rd-regua-faixas">
        {faixas.map((f, i) => (
          <span key={f.chave} className={`rd-${f.chave}`} title={f.legenda} style={{ width: `${pos((limites[i] ?? max) - (limites[i - 1] ?? 0))}%` }} />
        ))}
      </div>
      <span className="rd-regua-marca" style={{ left: `${pos(qb)}%` }} />
      {rotulosRegua(faixas, limites, max, pos)}
    </div>
  );
}

/**
 * Nomes das faixas na régua (Farol v6.95). Faixa estreita (menos de 10% da régua, ex.: Alerta 25–27%,
 * ou Atenção 20–25% quando o QB% alto estica a régua) vai em cima; estreitas VIZINHAS dividem um
 * rótulo só, centrado sobre elas ("Atenção 20–25% · Alerta 25–27%"), para não se sobreporem.
 */
function rotulosRegua(faixas: any[], limites: number[], max: number, pos: (v: number) => number) {
  const nome = (f: any) => String(f.legenda).replace(/\s*[\d≤>].*$/, "");
  const de = (i: number) => limites[i - 1] ?? 0;
  const ate = (i: number) => limites[i] ?? max;
  const larg = (i: number) => pos(ate(i) - de(i));
  const saida: ReactNode[] = [];
  let grupo: number[] = [];
  const fecharGrupo = () => {
    if (!grupo.length) return;
    const meio = (de(grupo[0]) + ate(grupo[grupo.length - 1])) / 2;
    saida.push(
      <span key={`acima-${grupo[0]}`} className="rd-regua-nome acima" style={{ left: `${pos(meio)}%` }}>
        {grupo.map((i) => `${nome(faixas[i])} ${de(i)}–${ate(i)}%`).join(" · ")}
      </span>,
    );
    grupo = [];
  };
  faixas.forEach((f, i) => {
    if (larg(i) < 10) {
      grupo.push(i);
      return;
    }
    fecharGrupo();
    saida.push(
      <span key={f.chave} className={`rd-regua-nome${larg(i) < 25 ? " curta" : ""}`} style={{ left: `${pos(de(i))}%` }}>
        {nome(f)} {i ? `> ${de(i)}%` : `≤ ${limites[0]}%`}
      </span>,
    );
  });
  fecharGrupo();
  return saida;
}

function UltimosDias({ historico, segmento, regional }: { historico: HistoricoDados; segmento: string; regional: string }) {
  const segId = QS.segmento(segmento).id;
  const serie = useMemo(
    () =>
      Historico.ultimosDias(historico, 60)
        .map((dia) => ({ dia, n: Historico.daRegional(historico, dia, segId, regional) }))
        .filter((x) => x.n && x.n[1])
        .map((x) => ({ dia: x.dia, qb: (x.n![2] * 100) / x.n![1] }))
        .slice(-DIAS),
    [historico, segId, regional],
  );
  if (serie.length < 2) return <p className="rd-dias-vazio texto-suave">Sem dias anteriores</p>;
  const max = Math.max(30, ...serie.map((x) => x.qb));
  return (
    <div className="rd-dias">
      <span className="texto-suave" title="Dias importados neste navegador. Os filtros não se aplicam.">Últimos {serie.length} dias</span>
      <ol>
        {serie.map((x) => (
          <li key={x.dia} title={`${Historico.rotuloDia(x.dia)}: ${fmtPct(x.qb)}`}>
            <span>{Math.round(x.qb)}%</span>
            <i className={`rd-${QS.faixa(x.qb).chave}`} style={{ height: `${Math.max(2, (x.qb / max) * 56)}px` }} />
            <span>{Historico.rotuloDia(x.dia)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Acao({ n, tom, texto, titulo, filtro, abrir }: { n: number; tom: string; texto: string; titulo: string; filtro: (a: Atividade) => boolean; abrir: Abrir }) {
  if (!n) return null;
  return (
    <button type="button" className="rd-acao" onClick={() => abrir({ titulo, filtro })}>
      <strong className={`rd-txt-${tom}`}>{fmtNum(n)}</strong>
      <span>{texto}</span>
      <span className="rd-ver">Ver lista</span>
    </button>
  );
}

export function ResumoDia({
  lista,
  retrato,
  historico,
  segmento,
  regional,
  abrir,
}: {
  lista: Atividade[];
  retrato: any;
  historico: HistoricoDados;
  segmento: string;
  regional: string;
  abrir: Abrir;
}) {
  const m = QS.metricas(lista);
  const faixa = QS.faixa(m.qb);
  const limite = textoDoLimite(m.quebras, m.concl);
  const meta = textoDaMeta(lista);
  const partes = partesDoDia(lista);
  const revertidas = lista.filter((a) => a.revertida).length;
  const gerado = horaDoToa(retrato.arquivo?.modificadoEm);
  const minuto = minutoDosDados(Historico.diaIso(retrato.dataRef), gerado);
  const acao = filtrosDeAcao(minuto);
  const conta = (f: (a: Atividade) => boolean) => lista.filter(f).length;
  const vencidas = conta(acao.vencidas);
  const vencendo = conta(acao.vencendo);
  const reincidentes = conta(acao.reincidentes);

  return (
    <>
      <section className="painel rd-bloco mb-3" aria-label="Quebra do dia" id="resumo-dia">
        <div className="rd-topo">
          <div className="rd-qb">
            {limite ? (
              <>
                <div className="rd-valores">
                  <button type="button" title="QB% = quebras ÷ concluídas. Ver as quebras" onClick={() => abrir({ titulo: "Quebras", filtro: (a) => a.quebra })}>
                    <strong className={`rd-txt-${faixa.chave}`}>{fmtPct(m.qb)}</strong>
                    <span>de quebra</span>
                  </button>
                  <button type="button" id="pct-conectadas" title="% conectadas = conectadas ÷ concluídas. Ver as conectadas" onClick={() => abrir({ titulo: "Conectadas", filtro: (a) => a.concl && !a.quebra })}>
                    <strong>{fmtPct(((m.concl - m.quebras) * 100) / m.concl)}</strong>
                    <span>conectadas</span>
                  </button>
                </div>
                <p className="rd-frase">
                  <span>
                    <strong>{limite.forte}</strong> {limite.resto}
                  </span>
                </p>
                <ReguaQb qb={m.qb} />
                {meta ? <p className="rd-meta">{meta}</p> : null}
              </>
            ) : (
              <p className="rd-frase">
                <span>Nenhuma concluída ainda</span>
              </p>
            )}
          </div>
          <UltimosDias historico={historico} segmento={segmento} regional={regional} />
        </div>

        <h2>Como está o dia</h2>
        <div className="rd-dia">
          <button type="button" className="rd-total" title="Ver todas as atividades" onClick={() => abrir({ titulo: "Total OS", filtro: () => true })}>
            <strong>{fmtNum(m.total)}</strong>
            <span>Total de OS</span>
          </button>
          <div className="rd-partes">
            {partes.map((p) => (
              <button key={p.id} type="button" data-parte={p.id} style={{ flexGrow: Math.max(1, p.n), ["--cor" as any]: p.cor }} title="Ver a lista" onClick={() => abrir({ titulo: p.rotulo, filtro: p.filtro })}>
                <strong>{fmtNum(p.n)}</strong>
                <span>{p.rotulo}</span>
              </button>
            ))}
          </div>
        </div>
        <p className="rd-nota texto-suave">
          <button type="button" onClick={() => abrir({ titulo: "Concluídas", filtro: (a) => a.concl })}>
            {fmtNum(m.concl)} concluídas
          </button>
          {revertidas ? (
            <button type="button" onClick={() => abrir({ titulo: "Reversões", filtro: (a) => !!a.revertida })}>
              {fmtNum(revertidas)} {revertidas === 1 ? "reversão" : "reversões"}
            </button>
          ) : null}
        </p>
      </section>

      <section className="painel rd-acoes mb-3" aria-label="Precisa de ação" id="precisa-acao">
        {vencidas || vencendo || reincidentes ? (
          <>
            <Acao n={vencidas} tom="critico" texto="Janela vencida" titulo="Não iniciadas com a janela vencida" filtro={acao.vencidas} abrir={abrir} />
            <Acao n={vencendo} tom="alerta" texto="Vencem em até 1 hora" titulo="Janela acabando em até 1 hora" filtro={acao.vencendo} abrir={abrir} />
            <Acao n={reincidentes} tom="alerta" texto="Reincidentes em aberto" titulo="Reincidentes ainda em aberto" filtro={acao.reincidentes} abrir={abrir} />
          </>
        ) : (
          <p className="mb-0">Nenhuma janela vencida</p>
        )}
      </section>
    </>
  );
}
