// Sino na barra do topo: as últimas quebras do TOA, com as novas piscando até a pessoa abrir.
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtNum } from "../domain";
import type { Atividade } from "../types";
import { chaveDe, maisRecentes, minutoDaBaixa, type EstadoAlertas } from "./alertas.ts";
import { codigoFrase } from "./motivo.ts";
import "./alertas.css";

const MOSTRA = 12;
const motivoDe = (a: Atividade) => (!String(a.cb || "").trim() && a.st === "cancelado" ? "Cancelada" : codigoFrase(a.cb));
const cidade = (c: unknown) => String(c || "").toLowerCase().replace(/(^|[\s-])([a-zà-ú])/g, (_, s, l) => s + l.toUpperCase());

export function Alertas({
  quebras,
  segmento,
  estado,
  onVer,
  abrirContrato,
  abrirTodas,
}: {
  quebras: Atividade[]; // da regional e do segmento da aba aberta, sem os outros filtros
  segmento: string;
  estado: EstadoAlertas | null; // null quando é de outro dia
  onVer: (chaves: string[]) => void;
  abrirContrato: (ctr: string) => void;
  abrirTodas: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState<Set<string>>(new Set());
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const novas = useMemo(() => {
    const s = new Set(estado?.novas);
    return quebras.map(chaveDe).filter((k) => s.has(k));
  }, [quebras, estado]);
  const linhas = useMemo(() => {
    const ord = maisRecentes(quebras);
    const nova = (a: Atividade) => destaque.has(chaveDe(a));
    return [...ord.filter(nova), ...ord.filter((a) => !nova(a))].slice(0, Math.max(MOSTRA, Math.min(destaque.size, 50)));
  }, [quebras, destaque]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!e.composedPath().includes(caixa.current!)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAberto(false);
      botao.current?.focus();
    };
    document.addEventListener("click", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("click", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  const n = novas.length;
  const rotulo = n === 1 ? "quebra nova" : "quebras novas";
  const texto = n ? `${fmtNum(n)} ${rotulo}` : "Últimas quebras";
  function alternar() {
    if (!aberto) {
      setDestaque(new Set(novas));
      if (n) onVer(novas); // vistas: param de piscar
    }
    setAberto(!aberto);
  }
  return (
    <div className="alertas" id="alertas" ref={caixa}>
      <button type="button" ref={botao} className={`btn-alertas${n ? " piscando" : ""}`} id="btn-alertas" aria-expanded={aberto} aria-controls="alertas-lista" aria-label={texto} title={texto} onClick={alternar}>
        <i className="fas fa-bell" aria-hidden="true" />
        {n ? (
          <>
            <span className="al-n">{fmtNum(n)}</span>
            <span className="al-texto">{rotulo}</span>
          </>
        ) : null}
      </button>
      <span className="visually-hidden" id="alertas-aviso" role="status">
        {n ? texto : ""}
      </span>
      {aberto ? (
        <div className="alertas-lista" id="alertas-lista" role="region" aria-label="Últimas quebras">
          <h2>Últimas quebras · {segmento}</h2>
          {linhas.length ? (
            <>
              <ul>
                {linhas.map((a) => (
                  <li key={chaveDe(a)}>
                    <button
                      type="button"
                      className={`al-item${destaque.has(chaveDe(a)) ? " nova" : ""}`}
                      title={String(a.cb || "")}
                      onClick={() => {
                        setAberto(false);
                        abrirContrato(String(a.ctr));
                      }}
                    >
                      <span className="al-motivo">{motivoDe(a)}</span>
                      <span className="al-hora">{minutoDaBaixa(a) === null ? "" : String(a.fim).slice(0, 5)}</span>
                      <span className="al-dados">{[a.ctr, cidade(a.cid), a.janela, a.login].filter(Boolean).map(String).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="al-todas"
                onClick={() => {
                  setAberto(false);
                  abrirTodas();
                }}
              >
                Ver todas ({fmtNum(quebras.length)})
              </button>
            </>
          ) : (
            <p className="texto-suave">Nenhuma quebra</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
