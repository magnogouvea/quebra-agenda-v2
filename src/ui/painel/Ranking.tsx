// Ranking (subcluster / cidade / U.N / parceiro…) — versão React do js/painel/ranking.js
// do Farol v6.77: colunas TOTAL · ABERTAS · CONCL · QUEBRA · QB%, "Ver por" (horário,
// código, todos os códigos), "Só com quebra" e o item "Em aberto" ao abrir o grupo.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { corFaixa, fmtNum, fmtPct } from "../../core/utils";
import { CONFIG, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";
import { Arvore, type NoArvore } from "./Arvore";
import { Cartoes } from "./Cartao";
import { motivoPrincipal } from "./motivo.ts";

// Atividades "em aberto" (coluna ABERTAS): ainda não foram baixadas no TOA
export const ABERTAS = [
  { st: "pendente", rotulo: "pendente", plural: "pendentes" },
  { st: "em rota", rotulo: "em rota", plural: "em rota" },
  { st: "iniciado", rotulo: "iniciada", plural: "iniciadas" },
] as const;

type Modo = "horario" | "codigo" | "todos";
interface Dim {
  id: string;
  rotulo: string;
  vazio: string;
  base?: boolean; // só aparece com a base de parceiros
}
const DIMENSOES: Dim[] = [
  { id: "subcluster", rotulo: "Subcluster", vazio: "(sem subcluster)" },
  { id: "cid", rotulo: "Cidade", vazio: "(sem cidade)" },
  { id: "un", rotulo: "U.N", vazio: "(sem U.N)" },
  { id: "parceiro", rotulo: "Parceiro", vazio: "(sem parceiro)", base: true },
  { id: "canal", rotulo: "Canal", vazio: "(sem canal)", base: true },
  { id: "subgrupo", rotulo: "Subgrupo", vazio: "(sem subgrupo)", base: true },
];

// Horário em que a quebra foi baixada no TOA: fim da atividade (ou início, se não tiver)
export function horaBaixa(a: Atividade): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(a.fim || "")) || /^(\d{1,2}):(\d{2})/.exec(String(a.ini || ""));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}
// Quebras do grupo na ordem cronológica da baixa (sem horário vão para o fim)
export function quebrasPorHorario(itens: Atividade[]): Atividade[] {
  return itens.filter((a) => a.quebra).sort((x, y) => (horaBaixa(x) || "99:99").localeCompare(horaBaixa(y) || "99:99"));
}
/** Em aberto do grupo: total e o detalhe ("1 pendente · 3 iniciadas"). */
export function abertasDe(porStatus: Record<string, number>) {
  const n = (st: string) => porStatus[st] || 0;
  const total = ABERTAS.reduce((s, x) => s + n(x.st), 0);
  const dica = ABERTAS.filter((x) => n(x.st))
    .map((x) => `${fmtNum(n(x.st))} ${n(x.st) > 1 ? x.plural : x.rotulo}`)
    .join(" · ");
  return { total, dica };
}

// ---------- pedaços ----------
function PillQb({ qb }: { qb: number | null }) {
  const f = QS.faixa(qb);
  if (!f) return <span className="pill-qb faixa-vazio">—</span>;
  return <span className={`pill-qb faixa-${f.chave}`}>{fmtPct(qb)}</span>;
}
function CelulaQb({ qb }: { qb: number | null }) {
  const f = QS.faixa(qb);
  const larg = Math.max(0, Math.min(100, Number(qb) || 0));
  return (
    <span className="qb-cel">
      <PillQb qb={qb} />
      <span className={`qb-barra ${f ? `faixa-${f.chave}` : "faixa-vazio"}`}>
        <span style={{ width: `${larg.toFixed(1)}%` }} />
      </span>
    </span>
  );
}
function LegendaFaixas() {
  return (
    <div className="legenda-faixas">
      {(CONFIG.faixas || [])
        .slice()
        .reverse()
        .map((f: any) => (
          <span key={f.chave}>
            <i style={{ background: corFaixa(f) }} />
            {f.legenda}
          </span>
        ))}
    </div>
  );
}
const Ctr = ({ ctr }: { ctr: string }) => <span className="arv-ctr">[CTR] {ctr || "—"}</span>;
const ChipCod = ({ cod, ok = false }: { cod: string; ok?: boolean }) => <span className={`chip-cod${ok ? " chip-cod-ok" : ""}`}>{cod}</span>;
const NumOs = ({ n }: { n: number }) => (n > 1 ? <span className="arv-num">{n} O.S</span> : null);

// contrato -> nó folha com os cartões
const porContrato = (prefixo: string, itens: Atividade[], titulo?: (ct: any) => ReactNode) =>
  QS.agrupar(itens, "ctr", "nome", "(sem contrato)").map(
    (ct: any): NoArvore => ({
      id: `${prefixo}|ctr:${ct.chave}`,
      titulo: titulo ? titulo(ct) : <>[CTR] {ct.chave}</>,
      direita: <NumOs n={ct.total} />,
      conteudo: () => <Cartoes lista={ct.itens} />,
    }),
  );

// "Em aberto": um nó a mais ao abrir o grupo, separado por status
function noEmAberto(base: string, g: any): NoArvore[] {
  const abertas: Atividade[] = g.itens.filter((a: Atividade) => ABERTAS.some((x) => x.st === a.st));
  if (!abertas.length) return [];
  return [
    {
      id: `${base}|aberto`,
      classe: "arv-pendentes",
      titulo: (
        <span className="chip-pend">
          <i className="fas fa-hourglass-half me-1" />
          Em aberto
        </span>
      ),
      direita: (
        <span className="arv-num">
          <b className="txt-pend">{fmtNum(abertas.length)}</b> atividade{abertas.length > 1 ? "s" : ""}
        </span>
      ),
      filhos: () =>
        ABERTAS.map((x) => ({ x, itens: abertas.filter((a) => a.st === x.st) }))
          .filter((s) => s.itens.length)
          .map(({ x, itens }): NoArvore => {
            const info = QS.infoStatus(x.st);
            return {
              id: `${base}|aberto|${x.st}`,
              titulo: (
                <span style={{ color: info.cor, fontWeight: 600 }}>
                  <i className={`fas ${info.icone} me-1`} />
                  {info.rotulo}
                </span>
              ),
              direita: (
                <span className="arv-num">
                  <b>{fmtNum(itens.length)}</b>
                </span>
              ),
              filhos: () =>
                QS.agrupar(itens, "ctr", "nome", "(sem contrato)")
                  .sort((p: any, q: any) => String(p.itens[0].janela || "99").localeCompare(String(q.itens[0].janela || "99")) || p.chave.localeCompare(q.chave))
                  .map(
                    (ct: any): NoArvore => ({
                      id: `${base}|aberto|${x.st}|ctr:${ct.chave}`,
                      titulo: (
                        <>
                          {ct.itens[0].janela && (
                            <span className="chip-hora" title="Janela de serviço">
                              {ct.itens[0].janela}
                            </span>
                          )}
                          <Ctr ctr={ct.chave} />
                        </>
                      ),
                      direita: <NumOs n={ct.total} />,
                      conteudo: () => <Cartoes lista={ct.itens} />,
                    }),
                  ),
            };
          }),
    },
  ];
}

function filhosDoGrupo(base: string, g: any, modo: Modo, cods: any[] | null): () => NoArvore[] {
  const principal = (): NoArvore[] => {
    if (modo === "horario")
      return quebrasPorHorario(g.itens).map((a, k) => ({
        id: `${base}|q:${a.id}|${k}`,
        classe: "faixa-critico",
        titulo: (
          <>
            <span className="chip-hora" title="Horário da baixa no TOA">
              {horaBaixa(a) || "--:--"}
            </span>
            <Ctr ctr={String(a.ctr || "")} />
            <ChipCod cod={String(a.cb || "(sem código)")} />
          </>
        ),
        direita: a.login ? <span className="arv-num">{String(a.login)}</span> : undefined,
        conteudo: () => <Cartoes lista={[a]} />,
      }));
    if (modo === "codigo")
      return QS.agrupar(g.itens.filter((a: Atividade) => a.quebra), "cb", "total", "(sem código)").map(
        (c: any): NoArvore => ({
          id: `${base}|cb:${c.chave}`,
          classe: "faixa-critico",
          titulo: <ChipCod cod={c.chave} />,
          direita: (
            <span className="arv-num">
              Quebras: <b className="txt-quebra">{fmtNum(c.total)}</b>
            </span>
          ),
          filhos: () => porContrato(`${base}|cb:${c.chave}`, c.itens),
        }),
      );
    // TODOS os códigos de baixa (produtivas e improdutivas)
    return (cods || []).map((c: any): NoArvore => {
      const q = c.itens.filter((a: Atividade) => a.quebra).length;
      return {
        id: `${base}|cbt:${c.chave}`,
        classe: q > 0 ? "faixa-critico" : "",
        titulo: <ChipCod cod={c.chave} ok={!q} />,
        direita: (
          <span className="arv-num">
            Baixas: <b>{fmtNum(c.total)}</b>
            {q ? (
              <>
                {" · "}
                <b className="txt-quebra">
                  {fmtNum(q)} quebra{q > 1 ? "s" : ""}
                </b>
              </>
            ) : null}
          </span>
        ),
        filhos: () => porContrato(`${base}|cbt:${c.chave}`, c.itens),
      };
    });
  };
  return () => [...principal(), ...noEmAberto(base, g)];
}

// preferências do ranking (por navegador)
const CHAVE = "farol.v2.ranking";
function lerPref(): { dim: string; modo: Modo; soQb: boolean } {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE) || "{}");
    return { dim: p.dim || "subcluster", modo: ["horario", "codigo", "todos"].includes(p.modo) ? p.modo : "horario", soQb: !!p.soQb };
  } catch {
    return { dim: "subcluster", modo: "horario", soQb: false };
  }
}

export function Ranking({ lista, regionalPrincipal = true }: { lista: Atividade[]; regionalPrincipal?: boolean }) {
  const [pref, setPref] = useState(lerPref);
  useEffect(() => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(pref));
    } catch {
      /* sem localStorage: só não lembra */
    }
  }, [pref]);
  const temBase = useMemo(() => lista.some((a) => a.parceiro || a.canal || a.subgrupo), [lista]);
  // subclusters só estão cadastrados para a regional principal
  const dims = DIMENSOES.filter((d) => (!d.base || temBase) && (d.id !== "subcluster" || regionalPrincipal));
  const dim = dims.find((d) => d.id === pref.dim) || dims[0];
  const temSub = Object.keys(CONFIG.subclusterPorCidade || {}).length > 0;
  const { modo, soQb } = pref;

  const nos = useMemo((): NoArvore[] => {
    const todos = QS.agrupar(lista, dim.id, "qb", dim.vazio);
    const grupos = soQb ? todos.filter((g: any) => g.quebras > 0) : todos;
    return grupos.map((g: any, i: number): NoArvore => {
      const f = QS.faixa(g.qb);
      const base = `${dim.id}:${g.chave}`;
      // modo "todos": códigos de baixa por total (o 1º é o maior ofensor)
      const cods = modo === "todos" ? QS.agrupar(g.itens.filter((a: Atividade) => a.cb), "cb", "total", "(sem código)") : null;
      const ofensor = cods && cods.length ? cods[0] : null;
      const ofensorQb = ofensor ? ofensor.itens.filter((a: Atividade) => a.quebra).length : 0;
      const motivo = ofensor ? null : motivoPrincipal(g.itens); // no modo "todos" já aparece o maior ofensor
      const ab = abertasDe(g.porStatus || {});
      return {
        id: base,
        classe: f ? `faixa-${f.chave}` : "",
        titulo: (
          <>
            <span className={`rank-pos ${f ? `faixa-${f.chave}` : "faixa-vazio"}`}>{i + 1}</span>
            <strong>{g.chave}</strong>
            {ofensor && (
              <span className="arv-ofensor" title="Código de baixa mais frequente do grupo (por total de baixas)">
                Maior ofensor: <ChipCod cod={ofensor.chave} ok={!ofensorQb} /> <b>{fmtNum(ofensor.total)}</b>
              </span>
            )}
            {motivo && (
              <span className="rank-motivo" title={motivo.dica}>
                {motivo.texto}: <b>{motivo.conta}</b>
              </span>
            )}
          </>
        ),
        celulas: [
          fmtNum(g.total),
          ab.total ? (
            <b className="txt-pend" title={`Em aberto: ${ab.dica}`}>
              {fmtNum(ab.total)}
            </b>
          ) : (
            ""
          ),
          g.concl ? <b className="txt-ok">{fmtNum(g.concl)}</b> : "",
          g.quebras ? <b className="txt-quebra">{fmtNum(g.quebras)}</b> : "",
          <CelulaQb qb={g.qb} />,
        ],
        vazio: modo === "todos" ? "Sem baixas nem atividades em aberto" : "Sem quebras nem atividades em aberto",
        filhos: filhosDoGrupo(base, g, modo, cods),
      };
    });
  }, [lista, dim.id, dim.vazio, modo, soQb]);

  const set = (p: Partial<typeof pref>) => setPref((ant) => ({ ...ant, ...p }));
  const btnModo = (m: Modo, rot: string, icone: string, titulo: string) => (
    <button type="button" className={`btn ${modo === m ? "btn-primary" : "btn-outline-primary"}`} title={titulo} onClick={() => set({ modo: m })}>
      <i className={`fas ${icone} me-1`} />
      {rot}
    </button>
  );

  return (
    <section className="painel h-100">
      <div className="painel-titulo d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h2 className="mb-0">
          Ranking <span id="ranking-nome">{dim.rotulo.toLowerCase()}</span>
        </h2>
        <div className="btn-group btn-group-sm" id="ranking-dim" role="group" aria-label="Agrupar ranking por">
          {dims.map((d) => (
            <button key={d.id} type="button" className={`btn ${d.id === dim.id ? "btn-primary" : "btn-outline-primary"}`} data-dim={d.id} onClick={() => set({ dim: d.id })}>
              {d.rotulo}
            </button>
          ))}
        </div>
      </div>
      {dim.id === "subcluster" && !temSub && (
        <p className="small text-muted mb-2">Os subclusters ainda não foram cadastrados. Enquanto isso, use Cidade ou U.N.</p>
      )}
      <LegendaFaixas />
      <div className="ranking-ordem small mb-2">
        <span className="text-muted me-1">Ver por:</span>
        <div className="btn-group btn-group-sm" role="group" aria-label="Como detalhar cada grupo">
          {btnModo("horario", "Por horário", "fa-clock", "Só as quebras, na ordem em que foram baixadas no TOA")}
          {btnModo("codigo", "Por código", "fa-tag", "Só os códigos de quebra (improdutivas)")}
          {btnModo("todos", "Todos os códigos", "fa-layer-group", "Todos os códigos de baixa (produtivas e improdutivas)")}
        </div>
        <div className="btn-group btn-group-sm ms-2" role="group" aria-label="O que mostrar no ranking">
          <button type="button" className={`btn ${soQb ? "btn-outline-danger" : "btn-primary"}`} onClick={() => set({ soQb: false })}>
            Todos
          </button>
          <button type="button" className={`btn ${soQb ? "btn-danger" : "btn-outline-danger"}`} title="Mostra só os grupos que tiveram quebra" onClick={() => set({ soQb: true })}>
            <i className="fas fa-circle-exclamation me-1" />
            Só com quebra
          </button>
        </div>
      </div>
      <Arvore
        id="ranking"
        className="ranking-barras"
        nos={nos}
        colunas={["TOTAL", "ABERTAS", "CONCL", "QUEBRA", "QB%"]}
        tituloColuna={dim.rotulo.toUpperCase()}
        vazio={soQb ? "Nenhum grupo com quebra nas atividades mostradas 🎉" : "Nenhuma atividade com os filtros atuais"}
      />
      <p className="dica small text-muted mt-2 mb-0">
        <i className="fas fa-lightbulb" /> Clique para abrir:{" "}
        {modo === "horario"
          ? "grupo → quebras na ordem em que foram baixadas no TOA → detalhes"
          : modo === "codigo"
            ? "grupo → código de quebra → contrato → detalhes"
            : "grupo → código de baixa (todos) → contrato → detalhes"}
      </p>
    </section>
  );
}
