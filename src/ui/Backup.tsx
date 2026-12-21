// BACKUP — versão React do js/components/Backup.js do Farol (mesmo formato de arquivo,
// mesmas bases, mesma confirmação). Salva num .json tudo o que fica guardado neste
// navegador e restaura a partir desse arquivo. Um backup baixado no Farol abre aqui, e
// vice-versa. Nada sai do navegador: o arquivo é lido e gravado só no IndexedDB local.
import { useEffect, useRef, useState } from "react";
import { ArquivoBruto } from "../core/ArquivoBruto.js";
import { BacklogService } from "../core/BacklogService.js";
import { BaseParceiros } from "../core/BaseParceiros.js";
import { BaseReincidentes } from "../core/BaseReincidentes.js";
import { ToaStorage } from "../core/ToaStorage.js";
import { APP_NOME, APP_VERSION, fmtDataHora, fmtNum, showToast } from "../core/utils";
import { CONFIG } from "./domain";

const FORMATO = "quebra-agenda-backup";
const VERSAO = 1;

const aviso = (msg: string, tipo: string, titulo: string) => showToast(msg, tipo, titulo);
const pl = (n: number, sing: string, plur: string) => `${fmtNum(n)} ${n === 1 ? sing : plur}`;

// ordem de exibição e de gravação — a mesma do Farol
const CHAVES: { k: string; rotulo: string; resumo: (v: any) => string }[] = [
  {
    k: "parceiros",
    rotulo: "Base de parceiros",
    resumo: (v) => (BaseParceiros.validar(v) ? pl(BaseParceiros.tamanho(BaseParceiros.validar(v)), "contrato", "contratos") : ""),
  },
  {
    k: "reincidentes",
    rotulo: "Reincidentes",
    resumo: (v) =>
      BaseReincidentes.validar(v) ? pl(BaseReincidentes.tamanho(BaseReincidentes.validar(v)), "quebra", "quebras") : "",
  },
  {
    k: "backlog",
    rotulo: "Backlog",
    resumo: (v) => (BacklogService.validar(v) ? pl(BacklogService.tamanho(BacklogService.validar(v)), "item", "itens") : ""),
  },
  { k: "dashboard", rotulo: "Dashboard", resumo: (v) => (v && v.dias ? pl(Object.keys(v.dias).length, "dia", "dias") : "") },
  {
    k: "historico",
    rotulo: "Histórico (Painel)",
    resumo: (v) => (v && v.dias ? pl(Object.keys(v.dias).length, "dia", "dias") : ""),
  },
  { k: "retrato", rotulo: "Último arquivo do TOA", resumo: (v) => (v && v.linhas ? pl(v.linhas.length, "linha", "linhas") : "") },
  { k: "usuario", rotulo: "Quem usa o computador", resumo: (v) => (v && v.nome ? String(v.nome) : "") },
];

type Pacote = { formato: string; versao: number; geradoEm: number; app: string; regiao: string; dados: Record<string, any> };

async function coletar(): Promise<Pacote> {
  const dados: Record<string, any> = {};
  for (const c of CHAVES) {
    const v = await ToaStorage.ler(c.k);
    if (v !== undefined && v !== null) dados[c.k] = v;
  }
  return { formato: FORMATO, versao: VERSAO, geradoEm: Date.now(), app: String(APP_VERSION), regiao: CONFIG.regiao, dados };
}

function nomeArquivo() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `backup-quebra-agenda-${CONFIG.regiao || "painel"}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
}

async function gravarTudo(pacote: Pacote) {
  let gravadas = 0;
  for (const c of CHAVES) {
    if (Object.prototype.hasOwnProperty.call(pacote.dados, c.k)) {
      if (await ToaStorage.gravar(c.k, pacote.dados[c.k])) gravadas++;
    }
  }
  return gravadas;
}

function tamanhoHumano(bytes: number) {
  if (!bytes) return "—";
  const u = ["B", "KB", "MB", "GB"];
  let v = bytes,
    i = 0;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 && i ? 1 : 0).replace(".", ",")} ${u[i]}`;
}

function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

type Linha = { k: string; rotulo: string; tem: boolean; res: string };

/** Janela de Backup. `abrir` muda a cada pedido de abertura (o menu lateral incrementa). */
export function Backup({ abrir }: { abrir: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [brutos, setBrutos] = useState<any[] | null>(null);
  const [erroBruto, setErroBruto] = useState(false);
  const [baixando, setBaixando] = useState(false);

  async function atualizarBruto() {
    try {
      setBrutos(await ArquivoBruto.listar());
      setErroBruto(false);
    } catch {
      setErroBruto(true);
    }
  }

  async function atualizar() {
    const pacote = await coletar();
    setLinhas(
      CHAVES.map((c) => {
        const tem = pacote.dados[c.k] !== undefined;
        return { k: c.k, rotulo: c.rotulo, tem, res: tem ? c.resumo(pacote.dados[c.k]) : "" };
      }),
    );
    await atualizarBruto();
  }

  useEffect(() => {
    if (!abrir || !ref.current) return;
    const bs = (window as any).bootstrap;
    if (!bs?.Modal) return;
    bs.Modal.getOrCreateInstance(ref.current).show();
    atualizar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrir]);

  async function baixar() {
    setBaixando(true);
    try {
      const pacote = await coletar();
      if (!Object.keys(pacote.dados).length) {
        aviso("Não há nada guardado neste computador ainda para salvar.", "warning", "Backup");
        return;
      }
      const texto = JSON.stringify(pacote);
      baixarArquivo(new Blob([texto], { type: "application/json" }), nomeArquivo());
      const mb = (texto.length / (1024 * 1024)).toFixed(1).replace(".", ",");
      aviso(`Backup salvo (${mb} MB). Guarde num lugar seguro — contém dados operacionais.`, "success", "Backup");
    } catch (e) {
      console.warn("Falha ao gerar o backup:", e);
      aviso("Não foi possível gerar o backup.", "danger", "Backup");
    } finally {
      setBaixando(false);
    }
  }

  async function aoEscolherArquivo(file: File | undefined) {
    if (!file) return;
    let pacote: Pacote;
    try {
      pacote = JSON.parse(await file.text());
    } catch {
      aviso("Arquivo inválido: não consegui ler o backup (JSON).", "danger", "Restaurar backup");
      return;
    }
    if (!pacote || pacote.formato !== FORMATO || !pacote.dados || typeof pacote.dados !== "object") {
      aviso(`Este arquivo não é um backup do ${APP_NOME}.`, "danger", "Restaurar backup");
      return;
    }
    const itens = CHAVES.filter((c) => pacote.dados[c.k] !== undefined)
      .map((c) => `${c.rotulo}${c.resumo(pacote.dados[c.k]) ? ` (${c.resumo(pacote.dados[c.k])})` : ""}`)
      .join("\n• ");
    const quando = pacote.geradoEm ? fmtDataHora(pacote.geradoEm) : "data desconhecida";
    const ok = window.confirm(
      `Restaurar o backup de ${quando}${pacote.regiao ? ` (${pacote.regiao})` : ""}?\n\n` +
        `Isto vai SUBSTITUIR os dados guardados neste computador por:\n• ${itens}\n\n` +
        `Não dá para desfazer. A página vai recarregar ao terminar. Continuar?`,
    );
    if (!ok) return;
    try {
      const n = await gravarTudo(pacote);
      aviso(`Backup restaurado (${fmtNum(n)} base(s)). Recarregando…`, "success", "Restaurar backup");
      setTimeout(() => location.reload(), 1200);
    } catch (e) {
      console.warn("Falha ao restaurar o backup:", e);
      aviso("Não foi possível restaurar o backup.", "danger", "Restaurar backup");
    }
  }

  async function baixarBruto(id: string) {
    try {
      const file = await ArquivoBruto.obterArquivo(id);
      if (!file) return aviso("Arquivo não encontrado.", "warning", "Arquivo bruto");
      baixarArquivo(file, file.name || "toa.xlsx");
    } catch (e) {
      console.warn("Falha ao baixar o bruto:", e);
      aviso("Não foi possível baixar o arquivo.", "danger", "Arquivo bruto");
    }
  }

  async function removerBruto(id: string) {
    if (!window.confirm("Remover este arquivo bruto do histórico?")) return;
    try {
      await ArquivoBruto.remover(id);
      await atualizarBruto();
    } catch (e) {
      console.warn("Falha ao remover o bruto:", e);
      aviso("Não foi possível remover o arquivo.", "danger", "Arquivo bruto");
    }
  }

  async function limparBruto() {
    if (!window.confirm("Remover TODOS os arquivos brutos do histórico? Não dá para desfazer.")) return;
    try {
      await ArquivoBruto.limpar();
      await atualizarBruto();
    } catch (e) {
      console.warn("Falha ao limpar os brutos:", e);
      aviso("Não foi possível limpar os arquivos.", "danger", "Arquivo bruto");
    }
  }

  const bytesBrutos = (brutos || []).reduce((s, m) => s + (m.tamanho || 0), 0);

  return (
    <div
      className="modal fade"
      id="modal-backup"
      tabIndex={-1}
      aria-labelledby="modal-backup-titulo"
      aria-hidden="true"
      ref={ref}
    >
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title" id="modal-backup-titulo">
              <i className="fas fa-database me-2"></i>Backup dos dados
            </h5>
            <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
          </div>
          <div className="modal-body">
            <p className="small texto-suave mb-2">
              Salva num arquivo tudo o que fica guardado neste computador. Serve para não perder a base ao trocar de computador,
              limpar o navegador ou se der algum problema. Guarde o arquivo num lugar seguro — tem dados operacionais. Um backup
              do Farol também pode ser restaurado aqui.
            </p>
            <div id="backup-corpo" className="mb-3">
              {linhas ? (
                <table className="table table-sm conf-tabela mb-0">
                  <tbody>
                    {linhas.map((l) => (
                      <tr key={l.k}>
                        <td>
                          <i className={`fas ${l.tem ? "fa-circle-check text-success" : "fa-minus text-muted"} me-2`}></i>
                          {l.rotulo}
                        </td>
                        <td className={`text-end ${l.tem ? "" : "text-muted"}`}>{l.tem ? l.res || "guardado" : "vazio"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="small text-muted mb-0">Lendo…</p>
              )}
            </div>
            <p className="small text-muted mb-3">
              <i className="fas fa-circle-info me-1"></i>No v2, só o Painel (último arquivo do TOA e histórico) e a Visão nacional
              usam esses dados por enquanto. As outras bases ficam guardadas para as próximas páginas migradas.
            </p>
            <hr />
            <h6 className="mb-1">
              <i className="fas fa-box-archive me-2"></i>Arquivos brutos do TOA
            </h6>
            <p className="small texto-suave mb-2">
              No Farol, cada arquivo do TOA original e inteiro fica guardado na nuvem, à parte do painel. O v2 não tem a nuvem
              (API): como no Farol sem API, o bruto não é guardado no navegador — para não enchê-lo.
            </p>
            <div id="backup-bruto">
              {erroBruto ? (
                <p className="small text-danger mb-0">Não consegui ler o histórico de arquivos brutos.</p>
              ) : !brutos ? null : !brutos.length ? (
                <p className="small text-muted mb-0">Nenhum arquivo bruto guardado.</p>
              ) : (
                <>
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <small className="text-muted">
                      {pl(brutos.length, "arquivo", "arquivos")} · {tamanhoHumano(bytesBrutos)}
                    </small>
                    <button type="button" className="btn btn-sm btn-link text-danger p-0" id="bruto-limpar" onClick={limparBruto}>
                      Limpar todos
                    </button>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-sm table-hover align-middle mb-0">
                      <thead>
                        <tr>
                          <th>Arquivo</th>
                          <th className="text-end">Linhas × Colunas</th>
                          <th className="text-end">Tamanho</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {brutos.map((m) => (
                          <tr key={m.id}>
                            <td>
                              {m.nome}
                              <br />
                              <small className="text-muted">{fmtDataHora(m.modificadoEm)}</small>
                            </td>
                            <td className="text-end">
                              {m.linhas != null && m.colunas != null ? (
                                `${fmtNum(m.linhas)} × ${fmtNum(m.colunas)}`
                              ) : (
                                <span className="text-muted">só o arquivo</span>
                              )}
                            </td>
                            <td className="text-end">{tamanhoHumano(m.tamanho)}</td>
                            <td className="text-end text-nowrap">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary me-1"
                                title="Baixar o arquivo original"
                                onClick={() => baixarBruto(m.id)}
                              >
                                <i className="fas fa-download"></i>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                title="Remover do histórico"
                                onClick={() => removerBruto(m.id)}
                              >
                                <i className="fas fa-trash"></i>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="modal-footer flex-wrap">
            <input
              type="file"
              id="backup-arquivo"
              accept="application/json,.json"
              hidden
              ref={inputRef}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = ""; // permite escolher o mesmo arquivo de novo
                aoEscolherArquivo(file);
              }}
            />
            <button
              type="button"
              className="btn btn-outline-secondary"
              id="backup-restaurar"
              onClick={() => inputRef.current?.click()}
            >
              <i className="fas fa-rotate-left me-1"></i>Restaurar de um arquivo
            </button>
            <button type="button" className="btn btn-primary" id="backup-baixar" onClick={baixar} disabled={baixando}>
              <i className="fas fa-download me-1"></i>Baixar backup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
