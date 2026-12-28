// Cartão de detalhes de uma atividade — versão React do js/painel/cartao.js do Farol
// (mesmas classes CSS e os mesmos blocos). Só mostra: não altera a atividade.
// LGPD: aqui aparece só o LOGIN do técnico (o nome fica só no Farol, modo Adm).
import { useState } from "react";
import { BaseParceiros } from "../../core/BaseParceiros";
import { BaseReincidentes } from "../../core/BaseReincidentes";
import { Historico } from "../../core/Historico";
import { fmtHora, horaDoToa } from "../../core/utils";
import { QuebraService as QS } from "../domain";
import type { Atividade } from "../types";

type A = Atividade & Record<string, any>;

const SIGLAS = new Set(["DG", "MDU", "ONT", "HFC", "GPON", "TV", "OS", "O.S", "CTO", "NAP", "IP", "TOA", "ONU", "PABX", "VIP", "CPF", "CNPJ", "SP", "RJ", "BA", "SE"]);
function caixaNormal(txt: unknown): string {
  const t = String(txt || "").trim().toLowerCase();
  return t
    .split(/(\s+|\/)/)
    .map((p, i) => (SIGLAS.has(p.toUpperCase()) ? p.toUpperCase() : i === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p))
    .join("");
}
// "310 - REDE EXTERNA DANIFICADA" -> { num: "310", texto: "Rede externa danificada" }
function partesCodigo(cb: unknown) {
  const m = /^\s*(\d+)\s*[-–:]?\s*(.*)$/.exec(String(cb || ""));
  return m ? { num: m[1], texto: caixaNormal(m[2]) } : { num: "", texto: caixaNormal(cb) };
}

export function BadgeStatus({ st }: { st: string }) {
  const info = QS.infoStatus(st);
  return (
    <span className="badge-status" style={{ "--cor": info.cor } as React.CSSProperties}>
      {info.curto}
    </span>
  );
}

function Selos({ a }: { a: A }) {
  const alarme = a.alarme as string | undefined;
  const q = a.qualificado as { obs?: string } | undefined;
  return (
    <div className="atv-selos">
      <BadgeStatus st={a.st} />
      {alarme && (
        <span className="selo-atv selo-critico" title={`Endereço de alarme: ${alarme}${a.alarmeRegra ? ` · ${a.alarmeRegra}` : ""}`}>
          <i className="fas fa-bell" />
          Alarme · {alarme}
        </span>
      )}
      {a.alarmeFora && (
        <span className="selo-atv selo-critico" title={String(a.alarmeFora)}>
          <i className="fas fa-ban" />
          Fora da regra de acesso
        </span>
      )}
      {a.reinc && (
        <span className="selo-atv selo-alerta" title={BaseReincidentes.resumo(a.reinc)}>
          <i className="fas fa-triangle-exclamation" />
          Reincidente
        </span>
      )}
      {a.critico === "sim" && (
        <span className="selo-atv selo-escuro">
          <i className="fas fa-bullhorn" />
          Ouvidoria
        </span>
      )}
      {a.revertida && (
        <span className="selo-atv selo-ok" title="Teve quebra, voltou para a agenda e foi conectada">
          <i className="fas fa-rotate-left" />
          Revertida
        </span>
      )}
      {a.quebraAntes && !a.revertida && (
        <span className="selo-atv" title="Teve quebra e voltou para a agenda: a quebra saiu da conta. Vira reversão quando for conectada.">
          <i className="fas fa-rotate-left" />
          Voltou de quebra
        </span>
      )}
      {a.voltou && (
        <span className="selo-atv" title="A volta foi cancelada: a quebra continua valendo">
          Voltou · {QS.infoStatus(a.voltou.st).curto}
        </span>
      )}
      {a.saiuDaAgenda && (
        <span
          className="selo-atv"
          title={`Estava na agenda do dia e sumiu do arquivo do TOA sem terminar (ex.: reagendada). ${
            a.quebra ? "Conta como quebra, igual à cancelada." : "Neste tipo de atividade não conta como quebra (igual à cancelada)."
          }`}
        >
          <i className="fas fa-right-from-bracket" />
          Era {QS.infoStatus(a.stAntesDeSair).curto.toLowerCase()}
          {Number(a.saiu) ? ` · saiu às ${fmtHora(horaDoToa(Number(a.saiu)))}` : ""}
        </span>
      )}
      {a.foraDaConta && (
        <span className="selo-atv" title="Atividade sem janela de serviço: não entra no QB% nem nos conectados">
          Fora da conta · sem janela
        </span>
      )}
      {a.ipfixo && (
        <span className="selo-atv selo-ipfixo" title={String(a.ipfixo)}>
          <i className="fas fa-network-wired" />
          IP fixo
        </span>
      )}
      {q && (
        <span className="selo-atv selo-ok" title={`Qualificado: ligação de confirmação no dia anterior (D-1)${q.obs ? ` · Obs.: ${q.obs}` : ""}`}>
          <i className="fas fa-phone-volume" />
          Qualificado{q.obs ? ` · ${q.obs}` : ""}
        </span>
      )}
      {a.concluidoPeloCodigo && (
        <span className="selo-atv" title="Tem código de baixa: contado como concluído">
          No TOA: {a.stToa || "sem status"}
        </span>
      )}
    </div>
  );
}

function BotaoCopiar({ ctr }: { ctr: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className={`atv-copiar${ok ? " copiado" : ""}`}
      title="Copiar contrato"
      aria-label={`Copiar contrato ${ctr}`}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(ctr);
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        } catch {
          /* sem área de transferência: a pessoa copia à mão */
        }
      }}
    >
      <i className={`fas ${ok ? "fa-check" : "fa-copy"}`} />
    </button>
  );
}

function Col({ rotulo, itens }: { rotulo: string; itens: React.ReactNode[] }) {
  const v = itens.filter(Boolean);
  return (
    <div className="atv-col">
      <span className="atv-rot">{rotulo}</span>
      {v.length ? v : <span className="atv-vazio">—</span>}
    </div>
  );
}

function Reincidente({ a }: { a: A }) {
  const [tudo, setTudo] = useState(false);
  const r = a.reinc;
  if (!r) return null;
  const meu = BaseParceiros.chaveContrato(a.ctr);
  const quebras: any[] = BaseReincidentes.quebrasAnteriores(r);
  const VISIVEIS = 2;
  const mais = quebras.length - VISIVEIS;
  const recolhido = mais > 0 && !tudo;
  return (
    <div className={`atv-nota atv-nota-reinc${recolhido ? " atv-reinc-recolhido" : ""}`}>
      <div className="atv-meta atv-reinc">
        <span>
          <i className="fas fa-triangle-exclamation" /> Reincidente: <b>{BaseReincidentes.resumo(r)}</b>
        </span>
      </div>
      <div className="atv-reinc-lista">
        <span className="small">{quebras.length > 1 ? `${quebras.length} quebras anteriores` : "Quebra anterior"}:</span>
        <ul>
          {quebras.map((q, i) => (
            <li key={i}>
              <b>{Historico.rotuloDia(q.dia)}</b>
              {q.cod ? (
                <>
                  {" · "}
                  <span className="cod-quebra">{q.cod}</span>
                </>
              ) : null}
              <span className="reinc-origem">
                {" · "}
                {q.origem}
                {q.ctr && q.ctr !== meu ? ` · contrato ${q.ctr}` : ""}
              </span>
            </li>
          ))}
        </ul>
        {recolhido && (
          <button type="button" className="atv-ver-mais" onClick={() => setTudo(true)}>
            Ver mais {mais}
          </button>
        )}
      </div>
    </div>
  );
}

function Retorno({ a }: { a: A }) {
  const q = a.quebraAntes;
  if (q)
    return (
      <div className="atv-meta atv-retorno">
        <span>
          <i className="fas fa-rotate-left" /> Quebra antes: <b>{q.janela || ""}</b>
          {q.ini ? ` (${q.ini})` : ""}
        </span>
        {q.cb && (
          <span>
            Cód: <b>{q.cb}</b>
          </span>
        )}
        {q.login && <span>Login: {q.login}</span>}
      </div>
    );
  const v = a.voltou;
  if (!v) return null;
  return (
    <div className="atv-meta atv-retorno">
      <span>
        <i className="fas fa-rotate-left" /> Voltou: <b>{v.janela || ""}</b>
        {v.janelaHora ? ` (${v.janelaHora})` : ""}
      </span>
      <span>
        Status agora: <b>{QS.infoStatus(v.st).curto}</b>
      </span>
    </div>
  );
}

export function Cartao({ atividade }: { atividade: Atividade }) {
  const a = atividade as A;
  const ctr = String(a.ctr || "");
  const c = a.cb ? partesCodigo(a.cb) : null;
  return (
    <div className={`atv-card${a.quebra ? " atv-quebra" : ""}`}>
      <div className="atv-cab">
        <div className="atv-end">
          <i className="fas fa-map-pin" /> {a.endCompleto || "Sem endereço"}
        </div>
        <div className="atv-ctr">
          CTR <b>{ctr || "—"}</b>
          {ctr && <BotaoCopiar ctr={ctr} />}
        </div>
      </div>
      {c && (
        <div className={`atv-motivo${a.quebra ? " atv-motivo-quebra" : ""}`} title={`Código de baixa: ${a.cb}`}>
          <i className="fas fa-tag" />
          {c.num && <b>{c.num}</b>}
          <span>{c.texto}</span>
        </div>
      )}
      <Selos a={a} />
      <div className="atv-dados">
        <Col
          rotulo="Quando"
          itens={[
            (a.data || a.janela) && (
              <span key="d">
                {a.data || ""}
                {a.janela ? (
                  <>
                    {" "}
                    <span className="chip-janela">{a.janela}</span>
                  </>
                ) : null}
              </span>
            ),
            (a.janelaHora || a.ini || a.fim) && (
              <span className="atv-horas" key="h">
                {a.janelaHora && (
                  <span title="Janela">
                    <i className="fas fa-clock" /> {a.janelaHora}
                  </span>
                )}
                {(a.ini || a.fim) && (
                  <span title="Início e fim da execução">
                    <i className="fas fa-stopwatch" /> {a.ini || "?"} – {a.fim || "?"}
                  </span>
                )}
              </span>
            ),
          ]}
        />
        <Col rotulo="Onde" itens={[a.cid && <span key="c">{a.cid}</span>, a.node && <span key="n">Node {a.node}</span>]} />
        <Col
          rotulo="Quem"
          itens={[
            a.login && (
              <span key="l">
                <i className="fas fa-user-gear" /> {a.login}
              </span>
            ),
            a.un && <span key="u">U.N {a.un}</span>,
          ]}
        />
      </div>
      {(a.ativ || a.tos || a.stos) && (
        <div className="atv-meta atv-os">
          {a.ativ && <span>{a.ativ}</span>}
          {a.tos && <span>O.S {a.tos}</span>}
          {a.stos && (
            <span>
              Status O.S: <b className={a.quebra ? "txt-quebra" : ""}>{a.stos}</b>
            </span>
          )}
        </div>
      )}
      {a.alarmeRegra && (
        <div className="atv-nota atv-nota-alarme">
          <div className="atv-meta atv-alarme">
            <span>
              <i className="fas fa-door-open" /> Acesso: <b>{a.alarmeRegra}</b>
            </span>
            {a.alarmeOs && (
              <span className="txt-alarme">
                <i className="fas fa-file-signature" /> OS obrigatória · envio até 24h antes
              </span>
            )}
            {a.alarmeFora && (
              <span className="txt-alarme">
                <i className="fas fa-ban" /> {a.alarmeFora}
              </span>
            )}
          </div>
        </div>
      )}
      {(a.parceiro || a.subgrupo || a.canal || a.grupoReal) && (
        <div className="atv-meta atv-parceiro">
          <span>
            <i className="fas fa-handshake" /> Parceiro: <b>{a.parceiro || "—"}</b>
          </span>
          {a.canal && (
            <span>
              <i className="fas fa-store" /> Canal: <b>{a.canal}</b>
            </span>
          )}
          <span title={`Grupo do canal de venda${a.subgrupo ? ` · subgrupo: ${a.subgrupo}` : ""}`}>
            <i className="fas fa-diagram-project" /> Grupo: <b>{a.grupoReal || "—"}</b>
            {a.grupoReal && <span className="selo-atv ms-1">{a.remoto ? "Remoto" : "Local"}</span>}
          </span>
        </div>
      )}
      <Reincidente a={a} />
      <Retorno a={a} />
    </div>
  );
}

export function Cartoes({ lista }: { lista: Atividade[] }) {
  return (
    <>
      {lista.map((a, i) => (
        <Cartao key={`${a.id ?? ""}|${i}`} atividade={a} />
      ))}
    </>
  );
}
