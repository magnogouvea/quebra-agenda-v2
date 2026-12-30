import { useEffect, useMemo, useRef, useState } from "react";
import { ArquivoAcumulado, diaDe } from "../core/AcumuladoUf";
import { ArquivoBruto } from "../core/ArquivoBruto";
import { Historico, type HistoricoDados } from "../core/Historico";
import { ToaStorage } from "../core/ToaStorage";
import { APP_VERSION, fmtDataHora, showToast, horaDoToa } from "../core/utils";
import { PaginaNacional } from "./mapa/PaginaNacional";
import { CONFIG, fmtNum, QuebraService as QS, ToaLeitor } from "./domain";
import { Evolucao } from "./painel/Evolucao";
import { Filtros, regionaisComDados } from "./painel/Filtros";
import { GraficosAnalise } from "./painel/Graficos";
import { MaisGraficos } from "./painel/MaisGraficos";
import { Navbar, type Aba } from "./painel/Navbar";
import { Alertas } from "./painel/Alertas";
import { guardarAlertas, lerAlertas, registrarAlertas, verAlertas, type EstadoAlertas } from "./painel/alertas.ts";
import { copiarTexto, montarResumo } from "./painel/copiarResumo";
import { CHAVE_MOTIVOS, registrarDia, validarDias, type DiasMotivos } from "./painel/diasMotivos";
import { Janelas, Motivos } from "./painel/PorQueOnde";
import { minutoDosDados } from "./painel/resumoDia";
import { Avisos } from "./painel/Avisos";
import { Lista, type ListaAberta } from "./painel/Lista";
import { abaDaBase, lerBase, tamanhoBase, validarBase } from "./painel/parceiros";
import { QuemQuebra } from "./painel/QuemQuebra";
import { Ranking } from "./painel/Ranking";
import { Regionais } from "./painel/Regionais";
import { CabecalhoDia, ResumoDia } from "./painel/ResumoDia";
import { VisaoPorOS } from "./painel/VisaoPorOS";
import { Vitrine } from "./vitrine/Vitrine";
import { aplicar, lerArquivo, processarRetrato } from "./pipeline";
import { Backup } from "./Backup";
import type { Atividade, Excluidos } from "./types";

// Monta a linha "Regras do segmento ..." igual ao painel.js do sistema.
const CHAVE_VISAO = "farol.v2.visao";
const TAMANHO_MAX = 200 * 1024 * 1024; // igual ao Farol

// Lembrar as escolhas ao reabrir (segmento, regional e filtros) — carregarPreferencias do Farol
const CHAVE_PREFERENCIAS = "farol.v2.preferencias";
type Preferencias = { segmento: string; regional: string; excluidos: Excluidos };
function carregarPreferencias(): Preferencias {
  const pref: Preferencias = { segmento: CONFIG.segmentoInicial, regional: CONFIG.regiao, excluidos: {} };
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE_PREFERENCIAS) || "null");
    if (!p || typeof p !== "object") return pref;
    if (QS.segmentoValido(p.segmento)) pref.segmento = p.segmento;
    if (typeof p.regional === "string" && (CONFIG.regionais || {})[p.regional]) pref.regional = p.regional;
    if (p.excluidos && typeof p.excluidos === "object") {
      for (const [k, v] of Object.entries(p.excluidos)) if (Array.isArray(v)) pref.excluidos[k] = new Set(v.map(String));
    }
  } catch {
    /* preferências corrompidas: usa o padrão */
  }
  return pref;
}
function salvarPreferencias({ segmento, regional, excluidos }: Preferencias) {
  try {
    const ex: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(excluidos)) if (v && v.size) ex[k] = [...v];
    localStorage.setItem(CHAVE_PREFERENCIAS, JSON.stringify({ segmento, regional, excluidos: ex }));
  } catch {
    /* navegador sem localStorage: segue sem lembrar */
  }
}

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
  const [prefIniciais] = useState(carregarPreferencias);
  const [segmento, setSegmento] = useState<string>(prefIniciais.segmento);
  const [excluidos, setExcluidos] = useState<Excluidos>(prefIniciais.excluidos);
  // último arquivo do TOA (retrato) e de onde veio: importado agora | guardado neste navegador
  const [retrato, setRetrato] = useState<any>(null);
  const [origem, setOrigem] = useState<"importado" | "navegador" | "">("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [prog, setProg] = useState<{ f: number; texto: string } | null>(null);
  const [acumVersao, setAcumVersao] = useState(0);
  const [aba, setAba] = useState<Aba>("painel");
  const [abrirBackup, setAbrirBackup] = useState(0);
  const [regional, setRegional] = useState<string>(prefIniciais.regional);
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
  // o histórico e o retrato também em ref: a importação de vários arquivos roda em sequência
  const historicoRef = useRef<HistoricoDados>(historico);
  const retratoRef = useRef<any>(null);
  // códigos de quebra por dia ("era 27%"), só do v2
  const [motivos, setMotivos] = useState<DiasMotivos>({});
  const motivosRef = useRef<DiasMotivos>({});
  // contrato -> parceiro, canal e subgrupo (agenda D-0 e planilha geral)
  const parceirosRef = useRef<any>(null);
  // sino: quebras que entraram desde o último arquivo visto
  const [alertas, setAlertas] = useState<EstadoAlertas | null>(lerAlertas);
  const mudarAlertas = (f: (e: EstadoAlertas | null) => EstadoAlertas | null) =>
    setAlertas((e) => {
      const novo = f(e);
      if (novo !== e) guardarAlertas(novo);
      return novo;
    });
  const importandoRef = useRef(false);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const naFila = (tarefa: () => Promise<unknown>) => {
    fila.current = fila.current.then(tarefa).catch((e) => console.warn("Resumo do dia não foi gravado:", e));
    return fila.current;
  };

  // Ao abrir: histórico + o último arquivo guardado neste navegador — igual ao iniciar() do Farol
  useEffect(() => {
    (async () => {
      const [hist, ret, mot, parc] = await Promise.all([
        ToaStorage.ler("historico").catch((e: any) => console.warn("histórico não foi lido:", e)),
        ToaStorage.ler("retrato").catch((e: any) => console.warn("retrato não foi lido:", e)),
        ToaStorage.ler(CHAVE_MOTIVOS).catch((e: any) => console.warn("motivos não foram lidos:", e)),
        ToaStorage.ler("parceiros").catch((e: any) => console.warn("parceiros não foram lidos:", e)),
      ]);
      historicoRef.current = Historico.mesclar(historicoRef.current, Historico.validar(hist) || Historico.vazio());
      setHistorico(historicoRef.current);
      if (!parceirosRef.current) parceirosRef.current = validarBase(parc);
      motivosRef.current = { ...validarDias(mot), ...motivosRef.current };
      setMotivos(motivosRef.current);
      const local = ToaLeitor.validarRetrato(ret);
      if (local && !retratoRef.current) aplicarRetrato(local, "navegador");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Versões antigas do v2 guardavam o TOA bruto inteiro (arquivo + matriz) no banco
  // "quebra-agenda-v2" deste navegador. A regra agora é a do Farol (sem API, não guarda):
  // apaga esse banco, que só o bruto usava.
  useEffect(() => {
    try {
      indexedDB.deleteDatabase("quebra-agenda-v2");
    } catch {
      /* sem IndexedDB: nada a apagar */
    }
  }, []);

  // Versões antigas do v2 abriam com 1.600 atividades FICTÍCIAS e as gravavam no acumulado
  // por UF (aba Nacional). Apaga esses dias falsos que tenham ficado neste navegador.
  useEffect(() => {
    ArquivoAcumulado.limparExemplo()
      .then((n) => n && setAcumVersao((v) => v + 1))
      .catch(() => {});
  }, []);

  useEffect(() => salvarPreferencias({ segmento, regional, excluidos }), [segmento, regional, excluidos]);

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
    const files = e.target.files;
    if (files?.length) await importarVarios([...files]);
    if (inputRef.current) inputRef.current.value = "";
  }

  // Resumo do dia no histórico (vale o arquivo gerado mais tarde no dia) — registrarHistorico do Farol
  async function registrarHistorico(r: any, atividades: Atividade[]) {
    const resumo = Historico.resumir(r, atividades);
    if (!resumo) return;
    const atual = historicoRef.current;
    const novo = Historico.podar(Historico.adicionar(atual, resumo), CONFIG.historicoDias || 60);
    if (Historico.assinatura(novo) === Historico.assinatura(atual)) return;
    historicoRef.current = novo;
    setHistorico(novo);
    await ToaStorage.gravar("historico", novo);
  }

  // Quantas quebras de cada código houve no dia, por segmento e regional
  async function registrarMotivos(r: any, atividades: Atividade[]) {
    const gerado = Number(r.arquivo?.modificadoEm) || 0;
    const porSegmento = Object.fromEntries(segmentos.map((s) => [s.id, QS.aplicarSegmento(atividades, s) as Atividade[]]));
    const novo = registrarDia(motivosRef.current, Historico.diaIso(r.dataRef, gerado), gerado, porSegmento);
    if (novo === motivosRef.current) return;
    motivosRef.current = novo;
    setMotivos(novo);
    await ToaStorage.gravar(CHAVE_MOTIVOS, novo);
  }

  // Põe o retrato na tela e registra os resumos do dia (aplicarRetrato do Farol)
  function aplicarRetrato(r: any, de: "importado" | "navegador") {
    const atividades = processarRetrato(r, parceirosRef.current);
    retratoRef.current = r;
    setRetrato(r);
    setOrigem(de);
    const geradoToa = horaDoToa(r.arquivo?.modificadoEm);
    const diaToa = Historico.diaIso(r.dataRef, r.arquivo?.modificadoEm);
    mudarAlertas((e) => registrarAlertas(e, atividades.filter((a) => a.quebra), diaToa, geradoToa, minutoDosDados(diaToa, geradoToa)));
    setTodasGerais(atividades);
    setDataRef(r.dataRef);
    setUfsArquivo(r.ufs);
    naFila(() => registrarHistorico(r, atividades));
    naFila(() => registrarMotivos(r, atividades));
    // Acumula por UF (aba Nacional, só do v2), pelo dia do arquivo — só o que foi importado agora
    if (de === "importado") {
      naFila(async () => {
        await ArquivoAcumulado.registrar(atividades, diaDe(r.arquivo?.modificadoEm || Date.now()));
        setAcumVersao((v) => v + 1);
      });
    }
  }

  // Agenda D-0 ou planilha geral: soma à base e refaz as atividades com canal e parceiro
  async function importarBase(file: File, aba: string) {
    importandoRef.current = true;
    setErro("");
    try {
      const { base, total } = await lerBase(file, aba, parceirosRef.current);
      parceirosRef.current = base;
      const guardou = await ToaStorage.gravar("parceiros", base);
      let achou = "";
      if (retratoRef.current) {
        const atividades = processarRetrato(retratoRef.current, base);
        setTodasGerais(atividades);
        achou = ` ${fmtNum(atividades.filter((a) => a.regional === regional && a.temParceiro).length)} atividades ${regional} encontradas na base.`;
      }
      showToast(`${fmtNum(total)} contratos lidos. A base tem ${fmtNum(tamanhoBase(base))}.${achou}`, "success", "Base de parceiros");
      if (!guardou) showToast("Não foi possível guardar a base neste navegador.", "warning");
    } catch (err: any) {
      console.error(err);
      setErro(`Não foi possível ler a base de parceiros: ${err?.message || String(err)}`);
    } finally {
      importandoRef.current = false;
    }
  }

  // Importa um arquivo do TOA — mesmas regras do importarArquivo (js/painel/importacao.js) do Farol
  async function importarArquivo(file: File) {
    if (!file || importandoRef.current) return;
    const aba = await abaDaBase(file);
    if (aba !== null) return importarBase(file, aba);
    if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name)) {
      setErro("Arquivo não aceito. Anexe o arquivo de atividades do TOA (.xlsx).");
      return;
    }
    if (file.size > TAMANHO_MAX) {
      setErro("Arquivo muito grande (máximo 200 MB).");
      return;
    }
    importandoRef.current = true;
    setErro("");
    setCarregando(true);
    setProg({ f: 0, texto: "Abrindo…" });
    const inicio = performance.now();
    try {
      const r = await lerArquivo(file, (f, texto) => setProg(f == null ? null : { f, texto: texto || "" }));
      // Só entra a carga da Regional Cabo Leste completa (RRE, RMG, RCO, RBS, RNE, RNO).
      // Um arquivo de uma regional só (ex.: só BA/SE) apagaria as outras da aba Regionais.
      const faltam: { sigla: string }[] = QS.faltamCaboLeste(r);
      if (faltam.length) {
        const tem = (QS.CABO_LESTE as string[]).filter((s) => !faltam.some((f) => f.sigla === s));
        throw new Error(
          `este arquivo não é a carga da Regional Cabo Leste. Faltam ${faltam.map((f) => f.sigla).join(", ")}` +
            (tem.length ? ` (o arquivo só tem ${tem.join(", ")})` : "") +
            ". Exporte do TOA a Regional Cabo Leste completa e importe de novo.",
        );
      }
      setProg({ f: 1, texto: "Montando o painel…" });
      r.importadoPor = null; // v2: sem login
      const anterior = retratoRef.current;
      // v7.02: atividades que estavam na agenda do dia (arquivo anterior) e sumiram do novo
      const saidas = ToaLeitor.levarSaidas(anterior, r);
      if (saidas) console.info(`Saíram da agenda desde o arquivo anterior: ${saidas} atividade(s) (contam como quebra).`);
      const guardou = await ToaStorage.gravar("retrato", ToaLeitor.compactar(r));
      aplicarRetrato(r, "importado");
      setLista(null);
      // Arquiva o TOA BRUTO à parte do painel, em segundo plano (mesma regra do Farol:
      // sem API — como no v2 — nada pesado fica no navegador; ele só registra no console).
      ArquivoBruto.arquivar(file)
        .then((m: any) => {
          if (!m || m.guardado === false) {
            console.info("TOA bruto: não guardado (modo local — fica só na nuvem quando há API).");
            return;
          }
          const onde = m.nuvem ? "na nuvem" : "guardado";
          const cont =
            m.linhas != null && m.colunas != null ? ` (${fmtNum(m.linhas)} linhas × ${fmtNum(m.colunas)} colunas)` : "";
          console.info(`TOA bruto arquivado ${onde}: ${m.nome}${cont}`);
        })
        .catch((e: any) => console.warn("Não consegui arquivar o TOA bruto:", e));
      const seg = ((performance.now() - inicio) / 1000).toFixed(1).replace(".", ",");
      const atividades = processarRetrato(r, parceirosRef.current);
      const daReg = atividades.filter((a) => a.regional === regional).length;
      showToast(
        `${fmtNum(daReg)} atividades ${regional} e ${fmtNum(atividades.length)} no total das regionais (lido em ${seg} s).` +
          (anterior ? " O arquivo anterior foi substituído." : ""),
        "success",
        "Arquivo importado",
      );
      if (!guardou)
        showToast("Não foi possível guardar neste navegador: ao fechar a página, será preciso importar de novo.", "warning");
    } catch (err: any) {
      console.error(err);
      setErro(
        `Não foi possível importar: ${err?.message || String(err)}` +
          (retratoRef.current ? " — o painel continua com o arquivo anterior." : ""),
      );
    } finally {
      importandoRef.current = false;
      setCarregando(false);
      setProg(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  // Vários arquivos de uma vez: um por vez, do mais antigo ao mais novo; no fim fica o mais novo
  async function importarVarios(files: File[]) {
    const lista = files.filter(Boolean).sort((a, b) => (a.lastModified || 0) - (b.lastModified || 0));
    if (lista.length <= 1) return importarArquivo(lista[0]);
    let maisNovo: any = null;
    for (const f of lista) {
      const antes = retratoRef.current;
      await importarArquivo(f);
      await fila.current;
      if (retratoRef.current && retratoRef.current !== antes) maisNovo = ToaLeitor.maisNovo(maisNovo, retratoRef.current);
    }
    if (maisNovo && maisNovo !== retratoRef.current) {
      await ToaStorage.gravar("retrato", ToaLeitor.compactar(maisNovo));
      aplicarRetrato(maisNovo, "importado");
      await fila.current;
    }
    showToast(`${fmtNum(lista.length)} arquivos importados.`, "success", "Vários arquivos");
  }

  async function limpar() {
    if (!confirm("Apagar o painel guardado neste navegador?")) return;
    await ToaStorage.gravar("retrato", undefined);
    retratoRef.current = null;
    setRetrato(null);
    setOrigem("");
    setTodasGerais([]);
    setLista(null);
    setErro("");
  }

  const dia = Historico.diaIso(dataRef);
  const gerado = horaDoToa(retrato?.arquivo?.modificadoEm);
  const temFiltro = filtrada.length !== base.length;
  // do segmento da aba aberta, sem os outros filtros da tela
  const quebrasDaAba = useMemo(() => base.filter((a) => a.quebra), [base]);
  function abrirDoAlerta(l: ListaAberta) {
    setAba("painel");
    if (visao === "regionais") setVisao("painel");
    setLista(l);
  }
  async function copiarResumo() {
    const copiou = await copiarTexto(montarResumo({ lista: filtrada, dia, gerado, regional, segmento, temFiltro }));
    if (copiou) showToast("É só colar no WhatsApp, no Teams ou no e-mail.", "success", "Resumo copiado");
    else showToast("O navegador não deixou copiar o resumo.", "warning");
  }

  const fonte = { importado: "importado agora", navegador: "guardado neste navegador", "": "" }[origem];

  const acoes =
    aba === "painel" && retrato ? (
      <div className="dropdown">
        <button
          type="button"
          className="btn btn-outline-light btn-sm dropdown-toggle acoes-menu-toggle"
          id="btn-acoes-menu"
          data-bs-toggle="dropdown"
          aria-expanded="false"
          title="Ações do painel: anexar arquivo, limpar"
        >
          <i className="fas fa-bars me-1"></i>Ações
        </button>
        <ul className="dropdown-menu dropdown-menu-end acoes-menu" aria-labelledby="btn-acoes-menu">
          <li>
            <button type="button" className="dropdown-item" id="btn-novo-arquivo" onClick={() => inputRef.current?.click()}>
              <i className="fas fa-file-upload fa-fw me-2"></i>Anexar arquivo do TOA ou planilha do backlog
            </button>
          </li>
          <li>
            <hr className="dropdown-divider" />
          </li>
          <li>
            <button type="button" className="dropdown-item text-danger" id="btn-limpar" onClick={limpar}>
              <i className="fas fa-trash-alt fa-fw me-2"></i>Limpar
            </button>
          </li>
        </ul>
      </div>
    ) : null;

  return (
    <>
      <Navbar
        aba={aba}
        setAba={setAba}
        alertas={
          retrato ? (
            <Alertas
              quebras={quebrasDaAba}
              segmento={QS.segmento(segmento).rotulo}
              estado={alertas?.dia === dia ? alertas : null}
              onVer={(chaves) => mudarAlertas((e) => verAlertas(e, chaves))}
              abrirContrato={(ctr) => abrirDoAlerta({ titulo: `Contrato ${ctr}`, filtro: (a) => a.ctr === ctr, tudo: true })}
              abrirTodas={() => abrirDoAlerta({ titulo: "Quebras", filtro: (a) => a.quebra, tudo: true })}
            />
          ) : null
        }
        acoes={acoes} onBackup={() => setAbrirBackup((n) => n + 1)} />
      <Backup abrir={abrirBackup} />
      <input
        ref={inputRef}
        type="file"
        id="arquivo"
        accept=".xlsx,.xlsm,.xls,.csv,.json,.gz"
        multiple
        hidden
        aria-label="Selecionar o arquivo do TOA (pode escolher vários)"
        onChange={aoEscolherArquivo}
      />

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
          {retrato ? (
            <CabecalhoDia
              retrato={retrato}
              regional={regional}
              total={todas.length}
              totalGeral={todasGerais.length}
              regionais={regionaisComDados(todasGerais, "").length}
              fonte={fonte}
              regras={regras}
              onCopiar={visao === "painel" && filtrada.length ? copiarResumo : undefined}
            />
          ) : (
            <header className="dashboard-header">
              <h1 className="h3 mb-1 titulo-compacto">
                Painel de acompanhamento - TOA{" "}
                <span className="fw-normal texto-suave" id="titulo-regiao">
                  · {regional}
                </span>
              </h1>
              <p className="mb-0 small texto-suave" id="subtitulo">
                Arraste o arquivo de atividades exportado do TOA
              </p>
            </header>
          )}

          <div id="import-mensagem" className="mb-3" role="status" aria-live="polite">
            {erro ? <div className="alert alert-danger py-2 mb-0">{erro}</div> : null}
            {carregando ? (
              <div className="alert alert-info py-2 mb-0">
                <i className="fas fa-spinner fa-spin me-2"></i>Lendo o arquivo do TOA…
              </div>
            ) : null}
          </div>

          {!retrato || carregando ? (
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
                const fs = [...(e.dataTransfer.files || [])];
                if (fs.length && !carregando) importarVarios(fs);
              }}
            >
              <i className={`fas ${carregando ? "fa-spinner fa-spin" : "fa-file-excel"} fa-2x mb-2`} aria-hidden="true"></i>
              <p className="mb-1 fw-semibold">
                {carregando ? "Lendo o arquivo do TOA…" : "Arraste aqui o arquivo de atividades do TOA ou clique para escolher"}
              </p>
              <p className="mb-0 small text-muted">
                Ex.: <em>Atividades-Regional_Leste_-_Cabo_04_11_26.xlsx</em> (a carga da <strong>Regional Cabo Leste</strong>{" "}
                completa). Cada arquivo novo <strong>substitui</strong> o anterior e fica guardado neste navegador (nada é
                enviado). A aba <strong>Regionais</strong> compara todas as regionais.
                <br />
                Pode escolher <strong>vários arquivos de uma vez</strong> (dias diferentes): cada um acrescenta o dia dele na{" "}
                <strong>Evolução</strong> e na aba <strong>Nacional</strong>.
              </p>
              {prog ? (
                <div className="progresso mt-3" id="progresso">
                  <div className="progress">
                    <div
                      className="progress-bar progress-bar-striped progress-bar-animated"
                      id="progresso-barra"
                      style={{ width: `${Math.round(prog.f * 100)}%` }}
                    ></div>
                  </div>
                  <small className="text-muted" id="progresso-texto">
                    {prog.texto}
                  </small>
                </div>
              ) : null}
            </div>
          ) : null}
          {retrato ? (
            <section id="area-resultado">
              {(retrato.avisos || []).map((a: string, i: number) => (
                <div key={i} className="alert alert-warning py-2 small mb-3">
                  {a}
                </div>
              ))}

              <div className="segmentos mb-3" role="tablist" aria-label="Segmento">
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
              {segmento === "MIGRACAO" && visao !== "regionais" && <VisaoPorOS lista={filtrada} />}

              {visao === "regionais" ? (
                <Regionais
                  todasGerais={todasGerais}
                  segmento={segmento}
                  historico={historico}
                  ufsDoArquivo={ufsArquivo}
                  diaArquivo={Historico.diaIso(retrato?.dataRef, retrato?.arquivo?.modificadoEm)}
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

                  <ResumoDia
                    lista={filtrada}
                    retrato={retrato}
                    historico={historico}
                    segmento={segmento}
                    regional={regional}
                    abrir={setLista}
                  />
                  <Avisos lista={filtrada} abrir={setLista} />

                  <div className="mb-4">
                    <Ranking lista={filtrada} regionalPrincipal={regional === CONFIG.regiao} regional={regional} abrir={setLista} />
                  </div>

                  <div className="row g-3 mb-4">
                    <div className="col-lg-6">
                      <Motivos lista={filtrada} dias={motivos} dia={dia} segmento={segmento} regional={regional} temFiltro={temFiltro} abrir={setLista} />
                    </div>
                    <div className="col-lg-6">
                      <Janelas lista={filtrada} minuto={minutoDosDados(dia, gerado)} gerado={gerado} abrir={setLista} />
                    </div>
                  </div>

                  <QuemQuebra lista={filtrada} abrir={setLista} onImportar={() => inputRef.current?.click()} />

                  <MaisGraficos>
                    <GraficosAnalise lista={filtrada} />
                    <Evolucao historico={historico} segmento={segmento} regional={regional} dataRef={dataRef} />
                  </MaisGraficos>

                  {lista && <Lista lista={lista} filtrada={lista.tudo ? base : filtrada} dataRef={dataRef} onFechar={() => setLista(null)} />}
                </div>
              )}

              <footer className="text-center small text-muted mt-4">
                Desenvolvido por Magno Gouvêa · quebra-agenda-v2 · Farol v{String(APP_VERSION)} em React + TypeScript · mesmas
                regras do núcleo (QuebraService, ToaLeitor, LeitorXlsx) · pipeline 1:1
              </footer>
            </section>
          ) : null}
        </main>
      )}
    </>
  );
}
