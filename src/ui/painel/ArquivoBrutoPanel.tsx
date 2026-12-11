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
    <section className="secao">
      <div className="secao-titulo">
        <h2>Arquivo bruto do TOA</h2>
        <span className="nota">tudo que vem do TOA, guardado inteiro (todas as colunas e linhas) — à parte do que o painel mostra</span>
      </div>
      {erro ? <div className="erro">{erro}</div> : null}
      {!itens.length ? (
        <p className="vazio-bruto">Nenhum arquivo bruto guardado ainda. Importe uma extração do TOA para arquivar.</p>
      ) : (
        <table className="tabela-bruto">
          <thead>
            <tr>
              <th>Arquivo</th>
              <th>Gerado em</th>
              <th>Importado</th>
              <th>Linhas</th>
              <th>Colunas</th>
              <th>Tamanho</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {itens.map((m) => (
              <tr key={m.id}>
                <td className="tb-nome">{m.nome}</td>
                <td>{dataHora(m.modificadoEm)}</td>
                <td>{dataHora(m.importadoEm)}</td>
                <td className="tb-num">{fmtNum(m.linhas)}</td>
                <td className="tb-num">{fmtNum(m.colunas)}</td>
                <td className="tb-num">{tamanho(m.tamanho)}</td>
                <td className="tb-acoes">
                  <button className="mini" onClick={() => baixar(m)}>Baixar</button>
                  <button className="mini mini-del" onClick={() => remover(m)}>Remover</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
