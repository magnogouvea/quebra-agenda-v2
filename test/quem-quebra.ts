// Canais/parceiros que mais quebram e leitura da base de parceiros (dados fictícios)
import assert from "node:assert/strict";
import { campoCanal, quemMaisQuebra } from "../src/ui/painel/quemQuebra.ts";
import { abaDaBase, lerBase } from "../src/ui/painel/parceiros.ts";
import { BaseParceiros } from "../src/core/BaseParceiros";
const A = "106 - CLIENTE AUSENTE", B = "203 - REDE EXTERNA COM PROBLEMA";
const at = (canal: string, quebra: boolean, cb: string, n: number) => Array.from({ length: n }, () => ({ canal, quebra, cb, concl: true, st: "concluído" }));
{
  const l = [...at("Varejo", true, A, 3), ...at("Varejo", true, B, 1), ...at("Varejo", false, "409", 12), ...at("Ativo", true, B, 2), ...at("DAC", false, "409", 5), ...at("", true, A, 4)];
  const r = quemMaisQuebra(l, "canal");
  assert.deepEqual(r.linhas.map((x) => [x.nome, x.quebras, x.concl, x.qb, `${x.ofensor!.texto}: ${x.ofensor!.conta}`]), [
    ["Varejo", 4, 16, 25, "Cliente ausente: 3 das 4 quebras"], // mais quebras primeiro, mesmo com QB% menor
    ["Ativo", 2, 2, 100, "Rede externa com problema: todas as 2 quebras"],
  ]);
  assert.equal(r.semNome, 4);
  assert.deepEqual([campoCanal(l), campoCanal([{ canalVenda: "X" } as any]), campoCanal([{} as any])], ["canal", "canalVenda", null]);
}
{
  const json = (nome: string, linhas: { NR_CONTRATO: string; NM_CANAL_VENDA_GRUPO: string; NM_CANAL_VENDA_SUBGRUPO: string; }[] | { NR_CONTRATO: number; NM_PARCEIRO: string; }[] | { A: number; }[]) => new File([JSON.stringify(linhas)], nome);
  const geral = json("geral.json", [{ NR_CONTRATO: "0123", NM_CANAL_VENDA_GRUPO: "Varejo", NM_CANAL_VENDA_SUBGRUPO: "S1" }]);
  const agenda = json("agenda.json", [{ NR_CONTRATO: 123, NM_PARCEIRO: "PARCEIRO EXEMPLO 11222333000181" }, { NR_CONTRATO: 456, NM_PARCEIRO: "OUTRO EXEMPLO" }]);
  assert.equal(await abaDaBase(geral), "");
  assert.equal(await abaDaBase(new File(["x"], "toa.csv")), null);
  const um = await lerBase(geral, "", null);
  const dois = await lerBase(agenda, "", um.base);
  assert.deepEqual([um.total, dois.total, BaseParceiros.tamanho(dois.base)], [1, 2, 2]);
  const d = BaseParceiros.dados(dois.base, "123"); // um arquivo completa o outro, e o CNPJ não vai para a tela
  assert.deepEqual([d.parceiro, d.canal, d.subgrupo], ["PARCEIRO EXEMPLO", "Varejo", "S1"]);
  await assert.rejects(() => lerBase(json("x.json", [{ A: 1 }]), "", null), /NR_CONTRATO/);
}
console.log("canais e parceiros: ok");
