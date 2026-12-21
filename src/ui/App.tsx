import { useEffect, useMemo, useRef, useState } from "react";
import { ArquivoAcumulado, diaDe } from "../core/AcumuladoUf";
import { ArquivoBruto } from "../core/ArquivoBruto";
import { Historico, type HistoricoDados } from "../core/Historico";
import { ToaStorage } from "../core/ToaStorage.js";
import { APP_NOME, APP_VERSION } from "../core/utils";
import { PaginaNacional } from "./mapa/PaginaNacional";
import { CONFIG, fmtNum, QuebraService as QS } from "./domain";
import { ArquivoBrutoPanel } from "./painel/ArquivoBrutoPanel";
import { Evolucao } from "./painel/Evolucao";
import { Filtros, regionaisComDados } from "./painel/Filtros";
import { Graficos } from "./painel/Graficos";
import { KpiCards } from "./painel/KpiCards";
import { Navbar, type Aba } from "./painel/Navbar";
import { Avisos } from "./painel/Avisos";
import { Lista, type ListaAberta } from "./painel/Lista";
import { Ranking } from "./painel/Ranking";
import { Regionais } from "./painel/Regionais";
import { VisaoPorOS } from "./painel/VisaoPorOS";
import { Vitrine } from "./vitrine/Vitrine";
import { aplicar, importarXlsx, processarRetrato } from "./pipeline";
import type { Atividade, Excluidos } from "./types";

// Monta a linha "Regras do segmento ..." igual ao painel.js do sistema.
const CHAVE_VISAO = "farol.v2.visao";

function regrasDoSegmento(s: any): string {
  if (!s) return "";
  const regras: string[] = [];
  if (s.segmentacao?.length) regras.push(`Segmentação: ${s.segmentacao.map((v: string) => v || "(vazio)").join(", ")}`);
  if (s.tiposOS?.length) regras.push(`${s.qualquerTipoOS ? "Tipo O.S 1–10" : "Tipo O.S 1"}: ${s.tiposOS.join(", ")}`);
  if (s.tiposAtividade?.length) regras.push(`Tipo de atividade: ${s.tiposAtividade.join(", ")}`);
  if (s.capacidade?.length) regras.push("Capacidade: Classe 1");
  return regras.length
    ? `Regras do segmento ${s.rotulo} — ${regras.join(" · ")}`
    : "Todas as atividades do arquivo, sem regra de segmento.";
}

export default function App() {
  const [todasGerais, setTodasGerais] = useState<Atividade[]>([]);
  const [segmento, setSegmento] = useState<string>(CONFIG.segmentoInicial);
  const [excluidos, setExcluidos] = useState<Excluidos>({});
  const [origem, setOrigem] = useState("");
  const [nomeArquivo, setNomeArquivo] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [brutoVersao, setBrutoVersao] = useState(0);
  const [acumVersao, setAcumVersao] = useState(0);
  const [aba, setAba] = useState<Aba>("painel");
  const [regional, setRegional] = useState<string>(CONFIG.regiao);
  const [lista, setLista] = useState<ListaAberta | null>(null);
  const [dataRef, setDataRef] = useState<string | undefined>(undefined);
  const [ufsArquivo, setUfsArquivo] = useState<string[] | undefined>(undefined);
  // resumo de cada dia importado (evolução), guardado neste navegador — igual ao Farol
  const [historico, setHistorico] = useState<HistoricoDados>(() => Historico.vazio());
  // painel da regional | aba "Regionais" (comparação)
  const [visao, setVisaoEstado] = useState<"painel" | "regionais">(() => {
    try {
      return localStorage.getItem(CHAVE_VISAO) === "regionais" ? "regionais" : "painel";
    } catch {
      return "painel";
    }
  });
  const setVisao = (v: "painel" | "regionais") => {
    setVisaoEstado(v);
    try {
      localStorage.setItem(CHAVE_VISAO, v);
    } catch {
      /* sem localStorage: só não lembra */
    }
  };
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ToaStorage.ler("historico")
      .then((h: unknown) => setHistorico((atual) => Historico.mesclar(atual, Historico.validar(h) || Historico.vazio())))
      .catch((e: any) => console.warn("histórico não foi lido:", e));
  }, []);

  // Versões antigas do v2 abriam com 1.600 atividades FICTÍCIAS e as gravavam no acumulado
  // por UF (aba Nacional). Apaga esses dias falsos que tenham ficado neste navegador.
  useEffect(() => {
    ArquivoAcumulado.limparExemplo()
      .then((n) => n && setAcumVersao((v) => v + 1))
      .catch(() => {});
  }, []);

  // regional mostrada no painel (a principal ou outra escolhida em Filtros)
  const todas = useMemo(() => todasGerais.filter((a) => a.regional === regional), [todasGerais, regional]);
  const trocarRegional = (r: string) => {
    setRegional(r);
    setExcluidos({});
    setLista(null);
  };
  const { base, filtrada } = useMemo(() => aplicar(todas, segmento, excluidos), [todas, segmento, excluidos]);
  const segmentos: any[] = useMemo(() => QS.segmentosExibidos(CONFIG), []);
  const regras = useMemo(() => regrasDoSegmento(segmentos.find((s) => s.id === segmento)), [segmentos, segmento]);

  async function aoEscolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) await importarArquivo(file);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function importarArquivo(file: File) {
    setErro("");
    setCarregando(true);
    try {
      const retrato = await importarXlsx(file);
      const processado = processarRetrato(retrato, null);
      setTodasGerais(processado);
      setDataRef(retrato.dataRef);
      setUfsArquivo(retrato.ufs);
      // resumo do dia no histórico (vale o arquivo gerado mais tarde no dia) — igual ao Farol
      try {
        const resumo = Historico.resumir(retrato, processado);
        if (resumo) {
          const atual = historico;
          const novo = Historico.podar(Historico.adicionar(atual, resumo), CONFIG.historicoDias || 60);
          if (Historico.assinatura(novo) !== Historico.assinatura(atual)) {
            setHistorico(novo);
            await ToaStorage.gravar("historico", novo);
          }
        }
      } catch (hErr) {
        console.warn("histórico não foi atualizado:", hErr);
      }
      setExcluidos({});
      setLista(null);
      setOrigem(`${fmtNum(retrato.linhas.length)} linhas · importado agora`);
      setNomeArquivo(file.name);
      try {
        await ArquivoBruto.arquivar(file);
        setBrutoVersao((v) => v + 1);
      } catch (arqErr) {
        console.warn("não consegui arquivar o bruto:", arqErr);
      }
      // Acumula por UF (visão Nacional), usando o dia do arquivo.
      try {
        await ArquivoAcumulado.registrar(processado, diaDe(file.lastModified || Date.now()));
        setAcumVersao((v) => v + 1);
      } catch (acErr) {
        console.warn("não consegui acumular por UF:", acErr);
      }
    } catch (err: any) {
      setErro(err?.message || String(err));
    } finally {
      setCarregando(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const hoje = new Date().toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });

  return (
    <>
      <Navbar onImportar={() => inputRef.current?.click()} aba={aba} setAba={setAba} />
      <input ref={inputRef} type="file" accept=".xlsx,.xlsm,.xls,.csv" hidden onChange={aoEscolherArquivo} />

      {aba === "nacional" ? (
        <main className="container-fluid mt-3 mb-4">
          <PaginaNacional versao={acumVersao} />
        </main>
      ) : aba === "vitrine" ? (
        <main className="container-fluid mt-3 mb-4">
          <Vitrine />
        </main>
      ) : (
        <main className="container-fluid mt-3 mb-4" id="conteudo">
          <header className="dashboard-header d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <h1 className="h3 mb-1 titulo-compacto">
                {String(APP_NOME)} <span className="fw-normal texto-suave">· {regional}</span>
              </h1>
              <p className="mb-0 small texto-suave">Atividades de {hoje}</p>
            </div>
            <span className="badge bg-secondary">v{String(APP_VERSION)} · React + TS</span>
          </header>

          {erro ? (
            <div className="alert alert-danger py-2 my-2" role="alert">
              Não consegui ler o arquivo: {erro}
            </div>
          ) : null}

          {!todasGerais.length ? (
            <div
              className="dropzone"
              id="dropzone"
              tabIndex={0}
              role="button"
              aria-label="Anexar o arquivo do TOA (clique ou arraste)"
              onClick={() => !carregando && inputRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !carregando && inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f && !carregando) importarArquivo(f);
              }}
            >
              <i className={`fas ${carregando ? "fa-spinner fa-spin" : "fa-file-excel"} fa-2x mb-2`} aria-hidden="true"></i>
              <p className="mb-1 fw-semibold">
                {carregando ? "Lendo o arquivo do TOA…" : "Arraste aqui o arquivo de atividades do TOA ou clique para escolher"}
              </p>
              <p className="mb-0 small text-muted">
                Ex.: <em>Atividades-Regional_Leste_-_Cabo_04_11_26.xlsx</em>. O arquivo é lido só neste navegador (nada é enviado).
                Cada arquivo importado guarda o resumo do dia para a <strong>Evolução</strong> e a aba <strong>Nacional</strong>.
              </p>
            </div>
          ) : (
          <section id="area-resultado">
            <div className="status-arquivo mb-3">
              <div className="status-atualizacao" title="Quando os dados foram importados pela última vez">
                <i className="fas fa-clock-rotate-left" aria-hidden="true"></i>
                <span className="status-atualizacao-rotulo">Última atualização</span>
                <strong className="status-atualizacao-valor">{carregando ? "lendo…" : "agora"}</strong>
              </div>
              <div className="status-detalhe">
                <span>
                  <strong>{fmtNum(todas.length)}</strong> atividades {regional}
                </span>
                <span>{fmtNum(filtrada.length)} no recorte atual</span>
                <span title="Arquivo do TOA">
                  <i className="fas fa-file-excel me-1" aria-hidden="true"></i>
                  {nomeArquivo}
                </span>
                <span>{origem}</span>
              </div>
            </div>

            <Avisos lista={filtrada} abrir={setLista} />

            <div className="segmentos mb-2" role="tablist" aria-label="Segmento">
              {segmentos.map((s) => {
                const ativo = s.id === segmento;
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`segmento${ativo ? " ativo" : ""}`}
                    role="tab"
                    aria-selected={ativo}
                    data-segmento={s.id}
                    onClick={() => {
                      setSegmento(s.id);
                      setExcluidos({});
                      setLista(null);
                    }}
                  >
                    <i className={`fas ${s.icone || "fa-layer-group"}`}></i> {s.rotulo}{" "}
                    <span className="segmento-qtd">
                      {fmtNum(QS.aplicarSegmento(visao === "regionais" ? todasGerais : todas, s).length)}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                className={`segmento segmento-regionais${visao === "regionais" ? " ativo" : ""}`}
                data-visao="regionais"
                aria-pressed={visao === "regionais"}
                title="Comparar o desempenho de todas as regionais"
                onClick={() => setVisao(visao === "regionais" ? "painel" : "regionais")}
              >
                <i className="fas fa-earth-americas"></i> Regionais{" "}
                <span className="segmento-qtd">{fmtNum(regionaisComDados(todasGerais, "").length)}</span>
              </button>
            </div>
            {regras ? (
              <p className="small text-muted mb-3" id="segmento-regras">
                {regras}
              </p>
            ) : null}
            {segmento === "MIGRACAO" && visao !== "regionais" && <VisaoPorOS lista={filtrada} />}

            {visao === "regionais" ? (
              <Regionais
                todasGerais={todasGerais}
                segmento={segmento}
                historico={historico}
                ufsDoArquivo={ufsArquivo}
                onVoltar={() => setVisao("painel")}
              />
            ) : (
              <div id="visao-painel">
                <Filtros
                  base={base}
                  excluidos={excluidos}
                  setExcluidos={setExcluidos}
                  regional={regional}
                  setRegional={trocarRegional}
                  todasGerais={todasGerais}
                />

                {/* Cartões (esquerda) + ranking (direita) */}
                <div className="row g-3 mb-4 topo-painel">
                  <div className="col-xl-4">
                    <KpiCards lista={filtrada} onAbrir={setLista} />
                  </div>
                  <div className="col-xl-8">
                    <Ranking lista={filtrada} regionalPrincipal={regional === CONFIG.regiao} />
                  </div>
                </div>

                <Graficos lista={filtrada} />

                <Evolucao historico={historico} segmento={segmento} regional={regional} dataRef={dataRef} />

                {lista && <Lista lista={lista} filtrada={filtrada} dataRef={dataRef} onFechar={() => setLista(null)} />}
              </div>
            )}

            <ArquivoBrutoPanel versao={brutoVersao} />

            <footer className="text-center small text-muted mt-4">
              Desenvolvido por Magno Gouvêa · quebra-agenda-v2 (fundação da v2) · mesmas regras do núcleo (QuebraService,
              ToaLeitor, LeitorXlsx) · pipeline 1:1
            </footer>
          </section>
          )}
        </main>
      )}
    </>
  );
}
