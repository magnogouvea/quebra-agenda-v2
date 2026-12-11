import { useEffect, useMemo, useRef, useState } from "react";
import { ArquivoBruto } from "../core/ArquivoBruto";
import { CONFIG, fmtNum, QuebraService as QS } from "./domain";
import { ArquivoBrutoPanel } from "./painel/ArquivoBrutoPanel";
import { Filtros } from "./painel/Filtros";
import { Graficos } from "./painel/Graficos";
import { KpiCards } from "./painel/KpiCards";
import { Ranking } from "./painel/Ranking";
import { aplicar, daRegionalPrincipal, importarXlsx, processarRetrato, retratoDeExemplo } from "./pipeline";
import type { Atividade, Excluidos } from "./types";

export default function App() {
  const [todasGerais, setTodasGerais] = useState<Atividade[]>([]);
  const [segmento, setSegmento] = useState<string>(CONFIG.segmentoInicial);
  const [excluidos, setExcluidos] = useState<Excluidos>({});
  const [origem, setOrigem] = useState("dados de exemplo");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [brutoVersao, setBrutoVersao] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Sem arquivo real, roda o pipeline de verdade sobre um retrato de exemplo.
    setTodasGerais(processarRetrato(retratoDeExemplo(1600, 42), null));
  }, []);

  const todas = useMemo(() => daRegionalPrincipal(todasGerais), [todasGerais]);
  const { base, filtrada } = useMemo(() => aplicar(todas, segmento, excluidos), [todas, segmento, excluidos]);
  const segmentos: any[] = useMemo(() => QS.segmentosExibidos(CONFIG), []);

  async function aoEscolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErro("");
    setCarregando(true);
    try {
      const retrato = await importarXlsx(file);
      setTodasGerais(processarRetrato(retrato, null));
      setExcluidos({});
      setOrigem(`${file.name} · ${fmtNum(retrato.linhas.length)} linhas`);
      // Armazena TUDO do TOA (arquivo inteiro + todas as colunas), à parte do painel.
      try {
        await ArquivoBruto.arquivar(file);
        setBrutoVersao((v) => v + 1);
      } catch (arqErr) {
        console.warn("não consegui arquivar o bruto:", arqErr);
      }
    } catch (err: any) {
      setErro(err?.message || String(err));
    } finally {
      setCarregando(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <>
      <header className="topo">
        <div className="topo-marca">
          <div className="logo">Q</div>
          <div>
            <h1>Quebra de Agenda · TOA</h1>
            <div className="sub">
              Painel {CONFIG.regiao} · {fmtNum(filtrada.length)} atividades · {origem}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <input ref={inputRef} type="file" accept=".xlsx" hidden onChange={aoEscolherArquivo} />
          <button className="btn-importar" onClick={() => inputRef.current?.click()} disabled={carregando}>
            {carregando ? "Lendo…" : "Importar TOA (.xlsx)"}
          </button>
          <span className="selo">v2 · React + TS</span>
        </div>
      </header>

      <main className="wrap">
        {erro ? <div className="erro">Não consegui ler o arquivo: {erro}</div> : null}

        <div className="segmentos">
          {segmentos.map((s) => (
            <button
              key={s.id}
              className={`seg-tab${s.id === segmento ? " on" : ""}`}
              onClick={() => {
                setSegmento(s.id);
                setExcluidos({});
              }}
            >
              {s.rotulo}
              <small>{fmtNum(QS.aplicarSegmento(todas, s).length)}</small>
            </button>
          ))}
        </div>

        <Filtros base={base} excluidos={excluidos} setExcluidos={setExcluidos} />

        <div className="grade-topo">
          <section className="secao">
            <div className="secao-titulo">
              <h2>Indicadores</h2>
            </div>
            <KpiCards lista={filtrada} />
          </section>
          <Ranking lista={filtrada} />
        </div>

        <Graficos lista={filtrada} />

        <ArquivoBrutoPanel versao={brutoVersao} />

        <div className="rodape">
          <b>quebra-agenda-v2</b> · mesmas regras do núcleo (QuebraService, ToaLeitor, LeitorXlsx) · pipeline 1:1
          (expandir → suspensas → reversões → segmento → filtros)
        </div>
      </main>
    </>
  );
}
