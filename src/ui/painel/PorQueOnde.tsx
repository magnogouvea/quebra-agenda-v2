// "Por que quebrou" (motivos × dias anteriores) e "Janelas do dia" (prazo e o que falta iniciar).
import { ResumoDia } from "../../core/ResumoDia";
import { useMemo, useState } from "react";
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
  const [visao, setVisao] = useState<"motivos" | "responsaveis">("motivos");
  const { linhas, total, dias: nDias, antesPorCodigo } = useMemo(() => compararMotivos(lista, temFiltro ? {} : dias, dia, segmento, regional), [lista, dias, dia, segmento, regional, temFiltro]);
  const maior = linhas[0]?.pct || 1;
  const resto = linhas.slice(MOSTRA);
  return (
    <section className="painel h-100 pq" id="motivos">
      <div className="pq-cab">
        <h2 title={nDias ? `Comparado a ${nDias} dia(s) anterior(es) importado(s)` : undefined}>Por que quebrou</h2>
        {total ? (
          <div className="btn-group btn-group-sm" role="group" aria-label="Ver por">
            {(["motivos", "responsaveis"] as const).map((v) => (
              <button key={v} type="button" className={`btn ${visao === v ? "btn-primary" : "btn-outline-primary"}`} data-pq-visao={v} aria-pressed={visao === v} onClick={() => setVisao(v)}>
                {v === "motivos" ? "Motivos" : "Responsáveis"}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {total ? null : <p className="texto-suave">Nenhuma quebra</p>}
      {total && visao === "responsaveis" ? (
        <Responsaveis linhas={linhas} antesPorCodigo={antesPorCodigo} abrir={abrir} />
      ) : null}
      {visao === "responsaveis" ? null : linhas.slice(0, MOSTRA).map((l) => (
        <button key={l.cod} type="button" className="pq-motivo" title={`${l.cod || "Sem código de baixa"}. Ver a lista`} onClick={() => abrir({ titulo: `Quebras · ${l.cod || "sem código de baixa"}`, filtro: (a) => a.quebra && String(a.cb || "").trim() === l.cod })}>
          <span className="pq-nome">
            {ResumoDia.numeroCodigo(l.cod) ? `${ResumoDia.numeroCodigo(l.cod)} · ` : ""}
            {codigoFrase(l.cod)}
          </span>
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
      {visao === "motivos" && resto.length ? (
        <p className="texto-suave mb-0 mt-2">
          Outros {resto.length} {resto.length === 1 ? "motivo" : "motivos"}: {fmtNum(resto.reduce((s, l) => s + l.n, 0))} quebras
        </p>
      ) : null}
    </section>
  );
}

// v7.17: as quebras juntadas por área responsável (técnica, comercial, cliente / agendamento)
function Responsaveis({ linhas, antesPorCodigo, abrir }: { linhas: { cod: string; n: number; pct: number }[]; antesPorCodigo: Record<string, number>; abrir: Abrir }) {
  const areas = ResumoDia.compararResponsaveis(linhas, antesPorCodigo);
  const maior = Math.max(1, ...areas.map((g) => g.n));
  return (
    <>
      {areas.map((g) => (
        <button key={g.id} type="button" className="pq-motivo pq-area" title="Ver a lista" onClick={() => abrir({ titulo: `Quebras · ${g.rotulo}`, filtro: (a) => a.quebra && ResumoDia.areaDaQuebra(String(a.cb || "").trim()) === g.id })}>
          <span className="pq-nome">{g.rotulo}</span>
          <span className="pq-n">{fmtNum(g.n)}</span>
          <span className="pq-barra">
            <i style={{ width: `${(g.n * 100) / maior}%`, background: g.cor }} />
          </span>
          <span className="pq-pct">
            {g.pct === null ? null : <strong>{pct(g.pct)}</strong>}
            {g.antes !== null ? <span className={g.acima ? "pq-acima" : ""}>, {g.antes ? `era ${pct(g.antes)}` : "não havia"}</span> : null}
          </span>
          <span className="pq-cods">{g.codigos.map((c) => `${ResumoDia.numeroCodigo(c.cod) || codigoFrase(c.cod)}${c.n > 1 ? ` ×${fmtNum(c.n)}` : ""}`).join(" · ")}</span>
        </button>
      ))}
      <p className="texto-suave mb-0 mt-2 small">
        Área técnica = códigos das equipes Redes, MDU, Implantação e Instalação (tabela de quebras técnicas), mais rua não cabeada (305 e 316). Todo o resto é do Comercial, inclusive cliente ausente, desistência, cadastro e cancelada.
      </p>
    </>
  );
}

export function Janelas({ lista, minuto, gerado, abrir }: { lista: Atividade[]; minuto: number | null; gerado: number; abrir: Abrir }) {
  const janelas = useMemo(() => janelasDoDia(lista, minuto), [lista, minuto]);
  const noDia = minuto !== null && minuto >= 0 && minuto < 1440;
  return (
    <section className="painel h-100 pq" id="janelas">
      <h2 title={noDia ? `Prazos às ${fmtHora(gerado)}, hora dos dados do TOA` : undefined}>Janelas do dia</h2>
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
