import { useEffect, useMemo, useRef, useState } from "react";
import { ArquivoAcumulado, diaDe } from "../core/AcumuladoUf";
import { ArquivoBruto } from "../core/ArquivoBruto";
import { APP_NOME, APP_VERSION } from "../core/utils.js";
import { PaginaNacional } from "./mapa/PaginaNacional";
import { CONFIG, fmtNum, QuebraService as QS } from "./domain";
import { ArquivoBrutoPanel } from "./painel/ArquivoBrutoPanel";
import { Filtros } from "./painel/Filtros";
import { Graficos } from "./painel/Graficos";
import { KpiCards } from "./painel/KpiCards";
import { Navbar, type Aba } from "./painel/Navbar";
import { Ranking } from "./painel/Ranking";
import { Vitrine } from "./vitrine/Vitrine";
import { aplicar, daRegionalPrincipal, importarXlsx, processarRetrato, retratoDeExemplo } from "./pipeline";
import type { Atividade, Excluidos } from "./types";

// Monta a linha "Regras do segmento ..." igual ao painel.js do sistema.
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
  const [origem, setOrigem] = useState("dados de exemplo");
  const [nomeArquivo, setNomeArquivo] = useState("exemplo");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [brutoVersao, setBrutoVersao] = useState(0);
  const [acumVersao, setAcumVersao] = useState(0);
  const [aba, setAba] = useState<Aba>("painel");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const retrato = processarRetrato(retratoDeExemplo(1600, 42), null);
    setTodasGerais(retrato);
    // Semeia o acumulado com o exemplo (dia de hoje), só pra a aba Nacional não nascer vazia.
    ArquivoAcumulado.registrar(retrato, diaDe(Date.now()))
      .then(() => setAcumVersao((v) => v + 1))
      .catch(() => {});
  }, []);

  const todas = useMemo(() => daRegionalPrincipal(todasGerais), [todasGerais]);
  const { base, filtrada } = useMemo(() => aplicar(todas, segmento, excluidos), [todas, segmento, excluidos]);
  const segmentos: any[] = useMemo(() => QS.segmentosExibidos(CONFIG), []);
  const regras = useMemo(() => regrasDoSegmento(segmentos.find((s) => s.id === segmento)), [segmentos, segmento]);

  async function aoEscolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErro("");
    setCarregando(true);
    try {
      const retrato = await importarXlsx(file);
      const processado = processarRetrato(retrato, null);
      setTodasGerais(processado);
      setExcluidos({});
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

  const hoje = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });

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
              {String(APP_NOME)} <span className="fw-normal texto-suave">· {CONFIG.regiao}</span>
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

        <section id="area-resultado">
          <div className="status-arquivo mb-3">
            <div className="status-atualizacao" title="Quando os dados foram importados pela última vez">
              <i className="fas fa-clock-rotate-left" aria-hidden="true"></i>
              <span className="status-atualizacao-rotulo">Última atualização</span>
              <strong className="status-atualizacao-valor">{carregando ? "lendo…" : "agora"}</strong>
            </div>
            <div className="status-detalhe">
              <span>
                <strong>{fmtNum(todas.length)}</strong> atividades {CONFIG.regiao}
              </span>
              <span>{fmtNum(filtrada.length)} no recorte atual</span>
              <span title="Arquivo do TOA">
                <i className="fas fa-file-excel me-1" aria-hidden="true"></i>
                {nomeArquivo}
              </span>
              <span>{origem}</span>
            </div>
          </div>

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
                  }}
                >
                  <i className={`fas ${s.icone || "fa-layer-group"}`}></i> {s.rotulo}{" "}
                  <span className="segmento-qtd">{fmtNum(QS.aplicarSegmento(todas, s).length)}</span>
                </button>
              );
            })}
          </div>
          {regras ? (
            <p className="small text-muted mb-3" id="segmento-regras">
              {regras}
            </p>
          ) : null}

          <Filtros base={base} excluidos={excluidos} setExcluidos={setExcluidos} regional={CONFIG.regiao} qtdRegional={todas.length} />

          {/* Cartões (esquerda) + ranking (direita) */}
          <div className="row g-3 mb-4 topo-painel">
            <div className="col-xl-4">
              <KpiCards lista={filtrada} />
            </div>
            <div className="col-xl-8">
              <Ranking lista={filtrada} />
            </div>
          </div>

          <Graficos lista={filtrada} />

          <ArquivoBrutoPanel versao={brutoVersao} />

          <footer className="text-center small text-muted mt-4">
            Desenvolvido por Magno Gouvêa · quebra-agenda-v2 (fundação da v2) · mesmas regras do núcleo (QuebraService, ToaLeitor,
            LeitorXlsx) · pipeline 1:1
          </footer>
        </section>
      </main>
      )}
    </>
  );
}
