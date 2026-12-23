// "Mais gráficos": o que é de análise, e não do dia, fica fechado até a pessoa pedir.
// A escolha fica lembrada; fechado, os gráficos nem são montados.
import { useState, type ReactNode } from "react";

const CHAVE = "farol.v2.mais-graficos";

export function MaisGraficos({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(() => {
    try {
      return localStorage.getItem(CHAVE) === "1";
    } catch {
      return false;
    }
  });
  const alternar = () => {
    try {
      localStorage.setItem(CHAVE, aberto ? "0" : "1");
    } catch {
      /* sem localStorage: só não lembra */
    }
    setAberto(!aberto);
  };
  return (
    <section className="mb-4" id="mais-graficos">
      <button type="button" className="painel mg-botao" aria-expanded={aberto} onClick={alternar}>
        <i className={`fas fa-chevron-${aberto ? "up" : "down"}`} aria-hidden="true" />
        <strong>{aberto ? "Menos gráficos" : "Mais gráficos"}</strong>
        <span className="texto-suave">Produção ao longo do dia, QB% por U.N e evolução diária</span>
      </button>
      {aberto ? <div className="mt-3">{children}</div> : null}
    </section>
  );
}
