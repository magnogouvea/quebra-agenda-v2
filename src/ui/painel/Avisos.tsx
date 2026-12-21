// Avisos do topo do Painel — versão React dos avisos de js/painel/cartoes.js do Farol:
// IP FIXO, endereços de alarme, qualificados e reincidentes. Cada um só aparece quando
// há atividade daquele tipo; os botões abrem a lista de atividades.
// (No v2 público a lista de alarme vem vazia e não há base de qualificados/reincidentes
// na nuvem: esses avisos ficam prontos para quando os dados existirem.)
import { useState } from "react";
import { Alarme } from "../../core/Alarme.js";
import { fmtNum } from "../domain";
import type { Atividade } from "../types";
import type { ListaAberta } from "./Lista";

type A = Atividade & Record<string, any>;
const ABERTOS = new Set(["pendente", "em rota", "iniciado"]);
export const emAberto = (a: Atividade) => !a.concl && ABERTOS.has(a.st);
type Abrir = (l: ListaAberta) => void;

function Simples({
  lista,
  campo,
  classe,
  icone,
  titulo,
  sub,
  abertosTitulo,
  todosTitulo,
  btn,
  abrir,
}: {
  lista: A[];
  campo: string;
  classe: string;
  icone: string;
  titulo: (n: number) => string;
  sub?: string;
  abertosTitulo: string;
  todosTitulo: string;
  btn: string;
  abrir: Abrir;
}) {
  const itens = lista.filter((a) => a[campo]);
  if (!itens.length) return null;
  const abertos = itens.filter(emAberto);
  const quebras = itens.filter((a) => a.quebra).length;
  return (
    <div className={`${classe} mb-3`}>
      <span>
        <i className={`fas ${icone} me-1`} />
        <strong>{titulo(itens.length)}</strong>
        {sub && <span className="small text-muted"> ({sub})</span>}
        {abertos.length ? (
          <>
            {" · "}
            <strong>{fmtNum(abertos.length)} em aberto</strong>
          </>
        ) : null}
        {quebras ? (
          <>
            {" · "}
            <span className="txt-quebra">{fmtNum(quebras)} quebra(s)</span>
          </>
        ) : null}
      </span>
      <span className="d-flex gap-2">
        {abertos.length ? (
          <button type="button" className={`btn btn-sm btn-${btn}`} onClick={() => abrir({ titulo: abertosTitulo, filtro: (a: A) => !!a[campo] && emAberto(a) })}>
            Ver em aberto
          </button>
        ) : null}
        <button type="button" className={`btn btn-sm btn-outline-${btn}`} onClick={() => abrir({ titulo: todosTitulo, filtro: (a: A) => !!a[campo] })}>
          Ver todas
        </button>
      </span>
    </div>
  );
}

// Endereços de alarme (recolhido por padrão; a escolha fica lembrada, como no Farol)
const ALARME_ABERTO_KEY = "quebra-agenda:alarme-locais-aberto";
function AvisoAlarme({ lista, abrir }: { lista: A[]; abrir: Abrir }) {
  const [aberto, setAberto] = useState(() => {
    try {
      return localStorage.getItem(ALARME_ABERTO_KEY) === "1";
    } catch {
      return false;
    }
  });
  const alarmes = lista.filter((a) => a.alarme);
  if (!alarmes.length) return null;
  const abertos = alarmes.filter(emAberto).length;
  const quebras = alarmes.filter((a) => a.quebra).length;
  const fora = alarmes.filter((a) => a.alarmeFora && emAberto(a)).length;
  const curta = (a: A) => {
    const r = Alarme.regraDe(a.alarme, a.compl);
    return r ? `${r.local ? `${r.local}: ` : ""}${r.texto}${r.os ? " · OS obrigatória" : ""}` : "";
  };
  const porLocal = new Map<string, A[]>();
  for (const a of alarmes) porLocal.set(a.alarme, [...(porLocal.get(a.alarme) || []), a]);
  const locais = [...porLocal.entries()].sort((x, y) => y[1].length - x[1].length);
  const alternar = () => {
    setAberto((v) => {
      try {
        localStorage.setItem(ALARME_ABERTO_KEY, v ? "0" : "1");
      } catch {
        /* sem localStorage */
      }
      return !v;
    });
  };
  return (
    <div className={`aviso-alarme mb-3${aberto ? " aberto" : ""}`}>
      <div className="aviso-alarme-topo">
        <span>
          <i className="fas fa-bell me-1" />
          <strong>{fmtNum(alarmes.length)} em endereços de alarme</strong>
          {abertos ? (
            <>
              {" · "}
              <strong>{fmtNum(abertos)} em aberto</strong>
            </>
          ) : null}
          {fora ? (
            <>
              {" · "}
              <span className="txt-alarme">{fmtNum(fora)} fora da regra</span>
            </>
          ) : null}
          {quebras ? (
            <>
              {" · "}
              <span className="txt-quebra">{fmtNum(quebras)} quebra(s)</span>
            </>
          ) : null}
        </span>
        <button type="button" className="btn btn-sm btn-outline-secondary alarme-toggle" aria-expanded={aberto} onClick={alternar}>
          <i className={`fas fa-chevron-${aberto ? "up" : "down"} me-1`} />
          <span className="alarme-toggle-txt">{aberto ? "Ocultar locais" : `Ver locais (${fmtNum(locais.length)})`}</span>
        </button>
      </div>
      {aberto && (
        <div className="aviso-alarme-corpo">
          <div className="aviso-alarme-acoes">
            {fora ? (
              <button type="button" className="btn btn-sm btn-danger" onClick={() => abrir({ titulo: "Endereços de alarme · fora da regra de acesso", filtro: (a: A) => !!a.alarmeFora && emAberto(a) })}>
                <i className="fas fa-ban me-1" />
                {fmtNum(fora)} fora da regra
              </button>
            ) : null}
            {abertos ? (
              <button type="button" className="btn btn-sm btn-danger" onClick={() => abrir({ titulo: "Endereços de alarme · ainda em aberto", filtro: (a: A) => !!a.alarme && emAberto(a) })}>
                Ver em aberto
              </button>
            ) : null}
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => abrir({ titulo: "Endereços de alarme (shoppings e empresariais)", filtro: (a: A) => !!a.alarme })}>
              Ver todas
            </button>
          </div>
          <div className="aviso-alarme-locais">
            {locais.map(([nome, itens]) => {
              const ab = itens.filter(emAberto).length;
              const qb = itens.filter((a) => a.quebra).length;
              const fr = itens.filter((a) => a.alarmeFora && emAberto(a)).length;
              const regras = [...new Set(itens.map((a) => a.alarmeRegra).filter(Boolean))].join("\n");
              return (
                <button
                  key={nome}
                  type="button"
                  className={`alarme-local${fr ? " alarme-local-fora" : ""}`}
                  title={`${fmtNum(ab)} em aberto${qb ? ` · ${fmtNum(qb)} quebra(s)` : ""}${fr ? ` · ${fmtNum(fr)} fora da regra` : ""}${regras ? `\nAcesso: ${regras}` : ""}`}
                  onClick={() => abrir({ titulo: `Alarme · ${nome}`, filtro: (a: A) => a.alarme === nome })}
                >
                  {nome} <b>{fmtNum(itens.length)}</b>
                  {fr ? <i className="fas fa-ban txt-alarme ms-1" /> : null}
                  {qb ? <i className="fas fa-circle-exclamation txt-quebra ms-1" /> : null}
                  {curta(itens[0]) ? <small className="alarme-regra">{curta(itens[0])}</small> : null}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function Avisos({ lista, abrir }: { lista: Atividade[]; abrir: Abrir }) {
  const l = lista as A[];
  return (
    <>
      <Simples
        lista={l}
        campo="reinc"
        classe="aviso-reinc"
        icone="fa-triangle-exclamation"
        titulo={(n) => `${fmtNum(n)} reincidente${n > 1 ? "s" : ""}`}
        sub="já quebrou antes"
        abertosTitulo="Reincidentes ainda em aberto"
        todosTitulo="Reincidentes (contrato ou endereço com quebra antes)"
        btn="warning"
        abrir={abrir}
      />
      <AvisoAlarme lista={l} abrir={abrir} />
      <Simples
        lista={l}
        campo="ipfixo"
        classe="aviso-ipfixo"
        icone="fa-network-wired"
        titulo={(n) => `${fmtNum(n)} com IP FIXO`}
        abertosTitulo="IP FIXO · ainda em aberto"
        todosTitulo="IP FIXO (produto com IP fixo no contrato)"
        btn="ipfixo"
        abrir={abrir}
      />
      <Simples
        lista={l}
        campo="qualificado"
        classe="aviso-qualif"
        icone="fa-phone-volume"
        titulo={(n) => `${fmtNum(n)} qualificado${n > 1 ? "s" : ""}`}
        sub="confirmado no D-1"
        abertosTitulo="Qualificados · ainda em aberto"
        todosTitulo="Qualificados (confirmados na ligação do D-1)"
        btn="qualif"
        abrir={abrir}
      />
    </>
  );
}
