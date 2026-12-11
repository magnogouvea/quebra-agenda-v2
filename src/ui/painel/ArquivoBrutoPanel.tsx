import { useEffect, useState } from "react";
import { ArquivoBruto, type MetaBruto } from "../../core/ArquivoBruto";
import { fmtNum } from "../domain";

function tamanho(bytes: number): string {
  if (!bytes) return "—";
  const u = ["B", "KB", "MB", "GB"];
  let v = bytes, i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v < 10 && i ? 1 : 0)} ${u[i]}`;
}
const dataHora = (ms: number) =>
  new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

// Expõe um recarregar para o App chamar depois de arquivar
export function ArquivoBrutoPanel({ versao }: { versao: number }) {
  const [itens, setItens] = useState<MetaBruto[]>([]);
  const [erro, setErro] = useState("");

  async function recarregar() {
    try {
      setItens(await ArquivoBruto.listar());
    } catch (e: any) {
      setErro(e?.message || String(e));
    }
  }
  useEffect(() => {
    recarregar();
  }, [versao]);

  async function baixar(m: MetaBruto) {
    const file = await ArquivoBruto.obterArquivo(m.id);
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = m.nome;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function remover(m: MetaBruto) {
    await ArquivoBruto.remover(m.id);
    recarregar();
  }

  return (
    <div className="row g-3 mb-4">
      <div className="col-12">
        <div className="card">
          <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
            <h2 className="h6 mb-0">
              <i className="fas fa-box-archive me-2" aria-hidden="true"></i>Arquivo bruto do TOA
            </h2>
            <small className="text-muted fw-normal">
              tudo que vem do TOA, guardado inteiro (todas as colunas e linhas) — à parte do que o painel mostra
            </small>
          </div>
          <div className="card-body">
            {erro ? (
              <div className="alert alert-danger py-2" role="alert">
                {erro}
              </div>
            ) : null}
            {!itens.length ? (
              <p className="text-muted mb-0">Nenhum arquivo bruto guardado ainda. Importe uma extração do TOA para arquivar.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle mb-0">
                  <thead>
                    <tr>
                      <th>Arquivo</th>
                      <th>Gerado em</th>
                      <th>Importado</th>
                      <th className="text-end">Linhas</th>
                      <th className="text-end">Colunas</th>
                      <th className="text-end">Tamanho</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {itens.map((m) => (
                      <tr key={m.id}>
                        <td className="fw-semibold">{m.nome}</td>
                        <td>{dataHora(m.modificadoEm)}</td>
                        <td>{dataHora(m.importadoEm)}</td>
                        <td className="text-end">{fmtNum(m.linhas)}</td>
                        <td className="text-end">{fmtNum(m.colunas)}</td>
                        <td className="text-end">{tamanho(m.tamanho)}</td>
                        <td className="text-end text-nowrap">
                          <button className="btn btn-sm btn-outline-primary me-1" onClick={() => baixar(m)}>
                            <i className="fas fa-download me-1"></i>Baixar
                          </button>
                          <button className="btn btn-sm btn-outline-danger" onClick={() => remover(m)}>
                            <i className="fas fa-trash me-1"></i>Remover
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
