// Aba Migração: chave "Visão por O.S" — versão React do renderVisaoPorOS (js/painel.js) do Farol.
// Desligada = painel normal, sem mudança. Ligada: volumes por contrato distinto e
// % quebra = O.S com quebra ÷ (O.S com quebra + O.S finalizadas) (QuebraService.visaoPorOS).
import { useEffect, useMemo, useState } from "react";
import { corFaixa } from "../../core/utils.js";
import { fmtNum, fmtPct, QuebraService as QS } from "../domain";
import type { Atividade } from "../types";

const CHAVE = "farol.v2.visaoPorOS";

function Card({ rotulo, valor, cor, sub }: { rotulo: string; valor: string; cor: string; sub?: string }) {
  return (
    <div className="kpi" style={{ "--cor": cor } as React.CSSProperties}>
      <span className="kpi-label">{rotulo}</span>
      <strong className="kpi-valor">{valor}</strong>
      {sub ? <span className="kpi-sub">{sub}</span> : null}
    </div>
  );
}

export function VisaoPorOS({ lista }: { lista: Atividade[] }) {
  const [ligado, setLigado] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHAVE) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(CHAVE, ligado ? "1" : "0");
    } catch {
      /* sem localStorage: só não lembra */
    }
  }, [ligado]);

  const v = useMemo(() => (ligado ? QS.visaoPorOS(lista || []) : null), [ligado, lista]);

  return (
    <div className="visao-os mb-3" id="visao-os">
      <div className="form-check form-switch visao-os-chave">
        <input
          className="form-check-input"
          type="checkbox"
          role="switch"
          id="chave-visao-os"
          checked={ligado}
          onChange={(e) => setLigado(e.target.checked)}
        />
        <label className="form-check-label" htmlFor="chave-visao-os">
          <strong>Visão por O.S</strong>{" "}
          <span className="text-muted">
            — volumes por contrato distinto e % quebra = O.S com quebra ÷ (O.S com quebra + O.S finalizadas)
          </span>
        </label>
      </div>
      {v && (
        <div className="visao-os-grade">
          <Card rotulo="Em rota" valor={fmtNum(v.contratos.rota)} cor="#7a3fb0" sub="contratos" />
          <Card rotulo="Em campo" valor={fmtNum(v.contratos.campo)} cor="#1c5fb8" sub="contratos" />
          <Card rotulo="Finalizadas" valor={fmtNum(v.contratos.finalizada)} cor="#146b35" sub="contratos" />
          <Card rotulo="Pendentes" valor={fmtNum(v.contratos.pendente)} cor="#e07800" sub="contratos" />
          <Card rotulo="Quebras" valor={fmtNum(v.contratos.quebra)} cor="#c8281e" sub="contratos" />
          <Card
            rotulo="% quebra por O.S"
            valor={v.qb === null || v.qb === undefined ? "—" : fmtPct(v.qb)}
            cor={corFaixa(QS.faixa(v.qb))}
            sub={`${fmtNum(v.osQuebra)} O.S quebra ÷ (${fmtNum(v.osQuebra)} + ${fmtNum(v.osFinalizada)} finalizadas)`}
          />
        </div>
      )}
    </div>
  );
}
