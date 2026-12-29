// Ranking (subcluster / cidade / U.N / parceiro…) — versão React do js/painel/ranking.js
// do Farol: colunas TOTAL · PENDENTES · EM ROTA · INICIADAS · CONCL · QUEBRA · QB%, "Ver por" (horário,
// código, todos os códigos), "Só com quebra" e, ao abrir o grupo, as pendentes, em rota e iniciadas.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { buscaCombina, corFaixa, fmtNum, fmtPct } from "../../core/utils";
import { CONFIG, QuebraService as QS } from "../domain";
import { BaseParceiros } from "../../core/BaseParceiros";
import { ResumoDia } from "../../core/ResumoDia";
import type { Atividade } from "../types";
import { Arvore, type Coluna, type NoArvore } from "./Arvore";
import { BadgeStatus, Cartoes } from "./Cartao";
import { textoDaAtividade, type ListaAberta } from "./Lista";

// O que ainda não foi baixado no TOA: uma coluna para cada situação, com a cor dela
// (a mesma do "Como está o dia"). curto: nome da coluna em telas estreitas.
const A_FAZER = [
  { st: "pendente", coluna: "PENDENTES", curto: "PEND" },
  { st: "em rota", coluna: "EM ROTA", curto: "ROTA" },
  { st: "iniciado", coluna: "INICIADAS", curto: "INIC" },
] as const;
const COLUNAS: Coluna[] = ["TOTAL", ...A_FAZER.map((x) => ({ nome: x.coluna, curto: x.curto })), "CONCL", "QUEBRA", "QB%"];

const ACHADAS_MOSTRA = 20; // atividades mostradas na busca (as outras, em "Ver na lista")

type Modo = "horario" | "codigo" | "todos";
interface Dim {
  id: string;
  rotulo: string;
  vazio: string;
  base?: boolean; // só aparece com a base de parceiros
}
const DIMENSOES: Dim[] = [
  { id: "subcluster", rotulo: "Subcluster", vazio: "(sem subcluster)" },
  { id: "uf", rotulo: "UF", vazio: "(sem UF)" }, // v7.08
  { id: "cid", rotulo: "Cidade", vazio: "(sem cidade)" },
  { id: "un", rotulo: "U.N", vazio: "(sem U.N)" },
  { id: "parceiro", rotulo: "Parceiro", vazio: "(sem parceiro)", base: true },
  { id: "subgrupo", rotulo: "Subgrupo", vazio: "(sem subgrupo)", base: true }, // v7.15: no lugar do Canal
  { id: "grupo", rotulo: "Grupo", vazio: "(sem grupo)", base: true }, // v7.06: grupo (coluna AJ); remotos juntos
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

// ---------- pedaços ----------
// cor da situação (pendente, em rota, iniciada)
const Situacao = ({ st, children }: { st: string; children: ReactNode }) => (
  <b className="txt-situacao" style={{ "--cor": QS.infoStatus(st).cor } as CSSProperties}>
    {children}
  </b>
);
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

// Pendentes, em rota e iniciadas do grupo: um nó para cada, com os contratos e a janela
function nosAFazer(base: string, g: any): NoArvore[] {
  return A_FAZER.map((x) => ({ x, itens: g.itens.filter((a: Atividade) => a.st === x.st) as Atividade[] }))
    .filter((s) => s.itens.length)
    .map(({ x, itens }): NoArvore => {
      const info = QS.infoStatus(x.st);
      return {
        id: `${base}|${x.st}`,
        titulo: (
          <Situacao st={x.st}>
            <i className={`fas ${info.icone} me-1`} />
            {info.rotulo}
          </Situacao>
        ),
        direita: (
          <span className="arv-num">
            <Situacao st={x.st}>{fmtNum(itens.length)}</Situacao>
          </span>
        ),
        filhos: () =>
          QS.agrupar(itens, "ctr", "nome", "(sem contrato)")
            .sort((p: any, q: any) => String(p.itens[0].janela || "99").localeCompare(String(q.itens[0].janela || "99")) || p.chave.localeCompare(q.chave))
            .map(
              (ct: any): NoArvore => ({
                id: `${base}|${x.st}|ctr:${ct.chave}`,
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
    });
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
  return () => [...principal(), ...nosAFazer(base, g)];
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

export function Ranking({ lista, regionalPrincipal = true, regional = "", abrir }: { lista: Atividade[]; regionalPrincipal?: boolean; regional?: string; abrir: (l: ListaAberta) => void }) {
  const [pref, setPref] = useState(lerPref);
  const [busca, setBusca] = useState("");
  useEffect(() => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(pref));
    } catch {
      /* sem localStorage: só não lembra */
    }
  }, [pref]);
  const temBase = useMemo(() => lista.some((a) => a.parceiro || a.canal || a.subgrupo), [lista]);
  // subclusters só estão cadastrados para a regional principal
  const dims = DIMENSOES.filter((d) => (!d.base || temBase) && (d.id !== "subcluster" || regionalPrincipal || lista.some((a) => a.subcluster))); // v7.13: Nordeste também
  const dim = dims.find((d) => d.id === pref.dim) || dims[0];
  const temSub = Object.keys(CONFIG.subclusterPorCidade || {}).length > 0;
  const { modo, soQb } = pref;

  const nos = useMemo((): NoArvore[] => {
    const todos = QS.agrupar(lista, dim.id, "qb", dim.vazio);
    // a posição é a do ranking inteiro: buscar não muda o número de ninguém
    const grupos = (soQb ? todos.filter((g: any) => g.quebras > 0) : todos)
      .map((g: any, i: number) => ({ g, pos: i + 1 }))
      .filter((x: any) => buscaCombina(x.g.chave, busca));
    // v7.09: cruzamento sem clicar — na visão Grupo, em quais UFs houve quebra. Só no Nordeste (RNE), por enquanto.
    const CRUZA: Record<string, { campo: string; rotulo: string; vazio: string }> = {
      grupo: { campo: "uf", rotulo: "Quebras por UF", vazio: "(sem UF)" },
    };
    const cruzado = (g: any): ReactNode => {
      const cz = CRUZA[dim.id];
      if (!cz || !g.quebras || regional !== "RNE") return null;
      const n = new Map<string, number>();
      const cods = new Map<string, Map<string, number>>(); // v7.12: códigos de baixa de cada UF
      for (const a of g.itens as Atividade[]) {
        if (!a.quebra) continue;
        const k = String(a[cz.campo] || cz.vazio);
        n.set(k, (n.get(k) || 0) + 1);
        const c = ResumoDia.codigoCurto(ResumoDia.codigoDaQuebra(a));
        if (!cods.has(k)) cods.set(k, new Map());
        cods.get(k)!.set(c, (cods.get(k)!.get(c) || 0) + 1);
      }
      const txtCods = (k: string) =>
        [...cods.get(k)!]
          .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "pt-BR"))
          .map(([c, q]) => (q > 1 ? `${c} ×${q}` : c))
          .join(", ");
      const chips = [...n].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "pt-BR"));
      return (
        <span className="rank-cruzado" title={cz.rotulo}>
          {cz.rotulo}:
          {chips.map(([k, q]) => (
            <span key={k} className="chip-cruzado">
              {k} <b>{fmtNum(q)}</b>
              <span className="cz-cods"> · {txtCods(k)}</span>
            </span>
          ))}
        </span>
      );
    };
    const noDoGrupo = (g: any, pos: number, pai = ""): NoArvore => {
      const f = QS.faixa(g.qb);
      const base = `${dim.id}:${pai}${g.chave}`;
      // modo "todos": códigos de baixa por total (o 1º é o maior ofensor)
      const cods = modo === "todos" ? QS.agrupar(g.itens.filter((a: Atividade) => a.cb), "cb", "total", "(sem código)") : null;
      // v7.12: sem a linha de ofensor/motivo (pedido do setor)
      return {
        id: base,
        classe: f ? `faixa-${f.chave}` : "",
        titulo: (
          <>
            <span className={`rank-pos ${f ? `faixa-${f.chave}` : "faixa-vazio"}`}>{pos}</span>
            <strong>{g.chave}</strong>
            {cruzado(g)}
          </>
        ),
        celulas: [
          fmtNum(g.total),
          ...A_FAZER.map((x) => (g.porStatus?.[x.st] ? <Situacao st={x.st}>{fmtNum(g.porStatus[x.st])}</Situacao> : "")),
          g.concl ? <b className="txt-ok">{fmtNum(g.concl)}</b> : "",
          g.quebras ? <b className="txt-quebra">{fmtNum(g.quebras)}</b> : "",
          <CelulaQb qb={g.qb} />,
        ],
        vazio: modo === "todos" ? "Sem baixas, pendentes, em rota ou iniciadas" : "Sem quebras, pendentes, em rota ou iniciadas",
        filhos: filhosDoGrupo(base, g, modo, cods),
      };
    };
    return grupos.map(({ g, pos }: { g: any; pos: number }): NoArvore => {
      const no = noDoGrupo(g, pos);
      // v7.06: a linha REMOTOS (Receptivo, Ativo, DAC, Canais Eletrônicos...) abre em cada grupo remoto
      if (dim.id === "grupo" && g.chave === BaseParceiros.REMOTOS) {
        const nomes = [...new Set(g.itens.map((a: Atividade) => a.grupoReal))].sort().join(", ");
        no.titulo = (
          <>
            {no.titulo}
            <span className="rank-motivo" title="Grupos de venda remota">
              Remotos: {nomes}
            </span>
          </>
        );
        no.filhos = () => [
          ...QS.agrupar(g.itens, "grupoReal", "qb", "(sem grupo)").map((sg: any, i: number) => noDoGrupo(sg, i + 1, "REMOTOS|")),
          ...nosAFazer(`${dim.id}:${g.chave}`, g),
        ];
      }
      return no;
    });
  }, [lista, dim.id, dim.vazio, modo, soQb, busca, regional]);

  // busca: as atividades encontradas (por qualquer campo), embaixo dos grupos
  const achadas = useMemo(() => (busca.trim() ? lista.filter((a) => buscaCombina(textoDaAtividade(a), busca)) : []), [lista, busca]);
  const nosAchados = achadas.slice(0, ACHADAS_MOSTRA).map(
    (a, i): NoArvore => ({
      id: `achada:${a.id}|${i}`,
      titulo: (
        <>
          <BadgeStatus st={a.st} />
          <Ctr ctr={String(a.ctr || "")} />
          <span className="ra-dados">{[a.cid, a.un, a.login, a.janela, a.cb].filter(Boolean).join(" · ")}</span>
        </>
      ),
      conteudo: () => <Cartoes lista={[a]} />,
    }),
  );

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
          RANKING <span id="ranking-nome">{dim.rotulo.toUpperCase()}</span>
        </h2>
        <input
          type="search"
          id="ranking-busca"
          className="form-control form-control-sm ranking-busca"
          autoComplete="off"
          placeholder="Buscar contrato, cidade, U.N, técnico…"
          aria-label="Buscar em todas as atividades"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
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
      {(nos.length > 0 || !achadas.length) && (
        <Arvore
          id="ranking"
          className="ranking-barras"
          nos={nos}
          colunas={COLUNAS}
          tituloColuna={dim.rotulo.toUpperCase()}
          vazio={busca.trim() ? "Nada encontrado nesta aba, com os filtros atuais" : soQb ? "Nenhum grupo com quebra nas atividades mostradas 🎉" : "Nenhuma atividade com os filtros atuais"}
        />
      )}
      {achadas.length > 0 && (
        <div id="ranking-achadas">
          <div className="ra-topo">
            <h3>
              {fmtNum(achadas.length)} {achadas.length === 1 ? "atividade encontrada" : "atividades encontradas"}
            </h3>
            <button type="button" className="ra-todas" onClick={() => abrir({ titulo: `Busca: ${busca.trim()}`, filtro: (a) => buscaCombina(textoDaAtividade(a), busca) })}>
              Ver na lista
            </button>
          </div>
          <Arvore nos={nosAchados} />
        </div>
      )}
    </section>
  );
}
