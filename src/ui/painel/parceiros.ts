// Base de parceiros (contrato -> parceiro, canal, subgrupo): mesma leitura do importarBase
// (js/painel/importacao.js) do Farol. Aceita a agenda D-0 Claro Empresas (aba "Base", com o
// nome do parceiro) e a planilha geral (NR_CONTRATO + NM_CANAL_VENDA_GRUPO); uma completa a outra.
// v7.03: a planilha geral também em .csv (exportação do BI) e o casamento pela O.S (contrato
// com várias O.S). O NOME do vendedor (NM_VENDEDOR) é descartado aqui: a v2 é pública e não tem
// modo Adm, então só o CÓDIGO do vendedor fica na base (como no Farol) e nada mostra o nome.
import { BaseParceiros as BaseParceiros_ } from "../../core/BaseParceiros";
import { CONFIG, LeitorXlsx } from "../domain";

const BaseParceiros: any = BaseParceiros_;
const MB = 1024 * 1024;
const vazia = (l: any[] | null) => !l || !l.some((c) => c !== null && c !== undefined && c !== "");

/** Aba a ler ("" = a primeira) se o arquivo for uma base de parceiros; senão null. */
export async function abaDaBase(file: File): Promise<string | null> {
  if (BaseParceiros.ehNomeJson(file.name)) return "";
  // v7.03: planilha geral em .csv — reconhecida só pelo cabeçalho (o CSV do TOA não tem NR_CONTRATO)
  if (BaseParceiros.ehNomeCsv(file.name)) {
    try {
      return BaseParceiros.ehCabecalhoCanal(await BaseParceiros.cabecalhoCsv(file)) ? "" : null;
    } catch {
      return null;
    }
  }
  if (!/\.xls[xm]$/i.test(file.name) || file.size > 30 * MB || !LeitorXlsx.suportado()) return null;
  try {
    if (BaseParceiros.ehAgenda(await LeitorXlsx.listarAbas(file))) return CONFIG.baseParceiros.aba;
    // só espia o cabeçalho de arquivos pequenos (o do TOA é bem maior e não é relido à toa)
    if (file.size > 15 * MB) return null;
    return BaseParceiros.ehCabecalhoCanal(await LeitorXlsx.primeiraLinha(file)) ? "" : null;
  } catch {
    return null;
  }
}

/** Lê o arquivo e SOMA à base que já existe (o mais recente vale; contratos antigos saem). */
export async function lerBase(file: File, aba: string, atual: any): Promise<{ base: any; total: number }> {
  const proc = BaseParceiros.novoProcessador(Date.now());
  if (BaseParceiros.ehNomeJson(file.name)) {
    for (const l of await BaseParceiros.linhasDeJson(file)) proc.linha(l);
  } else if (BaseParceiros.ehNomeCsv(file.name)) {
    for (const l of await BaseParceiros.linhasDeCsv(file)) proc.linha(l);
  } else {
    // a planilha pode "ter" centenas de milhares de linhas só com formatação: para após 2.000 vazias
    const FIM = { fim: true };
    let vazias = 0;
    try {
      await LeitorXlsx.lerLinhas(file, {
        aba: aba || null,
        aoLinha: (l: any[]) => {
          if (vazia(l)) {
            if (++vazias >= 2000) throw FIM;
            return;
          }
          vazias = 0;
          proc.linha(l);
        },
      });
    } catch (e) {
      if (e !== FIM) throw e;
    }
  }
  // "vendedores" (código -> NOME) fica de fora de propósito: a v2 não guarda nem mostra o nome
  const { contratos, os, total } = proc.finalizar();
  const dias = CONFIG.baseParceiros.manterDias;
  const junto = BaseParceiros.podar(BaseParceiros.mesclar(atual, { contratos }), dias);
  return {
    base: BaseParceiros.montar(junto, {
      arquivo: { nome: file.name, modificadoEm: file.lastModified },
      os: BaseParceiros.podar(BaseParceiros.mesclarOs(atual, { os }), dias),
    }),
    total,
  };
}

export const validarBase = (v: unknown) => BaseParceiros.validar(v);
export const tamanhoBase = (b: any): number => BaseParceiros.tamanho(b);
