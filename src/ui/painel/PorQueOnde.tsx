// "Por que quebrou" (motivos × dias anteriores) e "Janelas do dia" (prazo e o que falta iniciar).
import { useMemo } from "react";
import { fmtHora } from "../../core/utils";
import { fmtNum, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";
import { compararMotivos, type DiasMotivos } from "./diasMotivos.ts";
import type { ListaAberta } from "./Lista";
import { codigoFrase } from "./motivo.ts";
import { janelasDoDia, minutoTexto } from "./resumoDia.ts";

type Abrir = (l: ListaAberta) => void;
const MOSTRA = 7;
const pct = (v: number) => `${Math.round(v)}%`;

export function Motivos({ lista, dias, dia, segmento, regional, temFiltro, abrir }: { lista: Atividade[]; dias: DiasMotivos; dia: string; segmento: string; regional: string; temFiltro: boolean; abrir: Abrir }) {
  // os dias guardados não têm os filtros da tela: com filtro, comparar enganaria
  const { linhas, total, dias: nDias } = useMemo(() => compararMotivos(lista, temFiltro ? {} : dias, dia, segmento, regional), [lista, dias, dia, segmento, regional, temFiltro]);
  const maior = linhas[0]?.pct || 1;
  const resto = linhas.slice(MOSTRA);
  return (
    <section className="painel h-100 pq" id="motivos">
      <h2>Por que quebrou</h2>
      <p className="texto-suave">
        {!total
          ? "Nenhuma quebra nas atividades mostradas."
          : nDias
            ? `Parte de cada motivo nas ${fmtNum(total)} quebras, comparada ${nDias === 1 ? "ao dia anterior importado" : `aos ${nDias} dias anteriores importados`}.`
            : `Parte de cada motivo nas ${fmtNum(total)} quebras. ${temFiltro ? "Com filtros, não há comparação com outros dias." : "A comparação aparece quando houver um dia anterior importado."}`}
      </p>
      {linhas.slice(0, MOSTRA).map((l) => (
        <button key={l.cod} type="button" className="pq-motivo" title={`${l.cod || "Sem código de baixa"}. Ver a lista`} onClick={() => abrir({ titulo: `Quebras · ${l.cod || "sem código de baixa"}`, filtro: (a) => a.quebra && String(a.cb || "").trim() === l.cod })}>
          <span className="pq-nome">{codigoFrase(l.cod)}</span>
          <span className="pq-n">{fmtNum(l.n)}</span>
          <span className="pq-barra">
            <i style={{ width: `${(l.pct * 100) / maior}%` }} />
          </span>
          <span className="pq-pct">
            <strong>{pct(l.pct)}</strong>
            {l.antes !== null ? <span className={l.acima ? "pq-acima" : ""}>, {l.antes ? `era ${pct(l.antes)}` : "não havia"}</span> : null}
          </span>
        </button>
      ))}
      {resto.length ? (
        <p className="texto-suave mb-0 mt-2">
          Outros {resto.length} {resto.length === 1 ? "motivo" : "motivos"}: {fmtNum(resto.reduce((s, l) => s + l.n, 0))} quebras
        </p>
      ) : null}
    </section>
  );
}

export function Janelas({ lista, minuto, gerado, abrir }: { lista: Atividade[]; minuto: number | null; gerado: number; abrir: Abrir }) {
  const janelas = useMemo(() => janelasDoDia(lista, minuto), [lista, minuto]);
  const noDia = minuto !== null && minuto >= 0 && minuto < 1440;
  return (
    <section className="painel h-100 pq" id="janelas">
      <h2>Janelas do dia</h2>
      <p className="texto-suave">{noDia ? `Prazos contados às ${fmtHora(gerado)}, hora dos dados.` : "Situação de cada janela nos dados do TOA."}</p>
      {janelas.map((j) => (
        <button key={j.janela} type="button" className="pq-janela" title={j.partes.map((p) => `${p.rotulo}: ${p.n}`).join("\n")} onClick={() => abrir(j.paradas ? { titulo: `Janela ${j.janela} · não iniciadas`, filtro: (a) => (a.janela || "Sem janela") === j.janela && j.parada(a) } : { titulo: `Janela ${j.janela}`, filtro: (a) => (a.janela || "Sem janela") === j.janela })}>
          <strong className="pq-hora">{j.janela}</strong>
          <span className={`pq-prazo${j.paradas && j.falta !== null && j.falta <= 60 ? (j.falta <= 0 ? " rd-txt-critico" : " rd-txt-alerta") : ""}`}>
            {j.paradas ? (
              <>
                <strong>{fmtNum(j.paradas)}</strong> não {j.paradas === 1 ? "iniciada" : "iniciadas"}
                {j.falta === null ? "" : j.falta <= 0 ? ", vencida" : `, vence em ${minutoTexto(j.falta)}`}
              </>
            ) : (
              "Nenhuma parada"
            )}
          </span>
          <span className="pq-total">{fmtNum(j.total)} OS</span>
          <span className="pq-pilha">
            {j.partes.map((p) => (p.n ? <i key={p.id} style={{ flexGrow: p.n, background: p.cor }} /> : null))}
          </span>
        </button>
      ))}
      <p className="pq-legenda texto-suave">
        {(janelas[0]?.partes || []).filter((p) => janelas.some((j) => j.partes.some((x) => x.id === p.id && x.n))).map((p) => (
          <span key={p.id}>
            <i style={{ background: p.cor }} />
            {p.rotulo}
          </span>
        ))}
      </p>
    </section>
  );
}
