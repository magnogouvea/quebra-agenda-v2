// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/BaseParceiros.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { CONFIG } from "./config";
import { ToaLeitor } from "./ToaLeitor";
/**
 * BaseParceiros — o "PROCV" do painel.
 *
 * Lê a agenda D-0 Claro Empresas (aba "Base") — ou a planilha do backlog (aba
 * "Planilha1", reconhecida pelo cabeçalho) — e guarda, para cada contrato:
 *   PARCEIRO (NM_PARCEIRO, o nome da empresa; só a agenda tem),
 *   SUBGRUPO (NM_CANAL_VENDA_SUBGRUPO) e CANAL DE VENDA (NM_CANAL_VENDA_GRUPO).
 * O painel liga esse contrato ao Contrato do TOA. Os dois arquivos se completam:
 * um arquivo sem o nome do parceiro não apaga o nome que já estava guardado.
 *
 *  - Cada agenda importada SOMA à base: o contrato que já existia é atualizado
 *    e os outros continuam (uma atividade do TOA pode ter vindo da agenda de
 *    outro dia).
 *  - Contratos que não aparecem há mais de CONFIG.baseParceiros.manterDias
 *    são descartados.
 *
 * Formato guardado: { formato, versao, atualizadoEm, arquivo, importadoPor,
 *                     contratos: { "<contrato>": [parceiro, subgrupo, vistoEm, canal, cnpj, canalVenda] } }
 *   subgrupo   = NM_CANAL_VENDA_SUBGRUPO
 *   canal      = NM_CANAL_VENDA_GRUPO
 *   canalVenda = NM_CANAL_VENDA (planilha geral). Na tela, o "Canal" é o canalVenda quando
 *                existe; senão (contrato só na agenda PME), o NM_CANAL_VENDA_GRUPO.
 *
 * Nome do parceiro de um contrato (BaseParceiros.dados): o da agenda; senão o nome
 * APRENDIDO pelo CNPJ (outro contrato com o mesmo CNPJ que veio na agenda com o nome);
 * senão o CNPJ formatado; sem CNPJ (canais próprios: lojas, internet...) fica vazio.
 */
class BaseParceiros {
  static get FORMATO() {
    return "quebra-agenda-parceiros";
  }
  static get VERSAO() {
    // 1 = parceiro + subgrupo; 2 = (v6.12) canal de venda NO LUGAR do parceiro — descartada;
    // 3 = parceiro + subgrupo + canal de venda
    return 3;
  }

  /** Colunas lidas, pelo cabeçalho (sem o cabeçalho, o campo fica vazio). */
  static get COLUNAS() {
    return {
      chave: { cabecalho: "NR_CONTRATO" },
      parceiro: { cabecalho: "NM_PARCEIRO" },
      subgrupo: { cabecalho: "NM_CANAL_VENDA_SUBGRUPO" },
      canal: { cabecalho: "NM_CANAL_VENDA_GRUPO" },
      cnpj: { cabecalho: "NR_CNPJ_PARCEIRO" },
      canalVenda: { cabecalho: "NM_CANAL_VENDA" },
    };
  }

  /** A linha de cabeçalho é da planilha geral (NR_CONTRATO + NM_CANAL_VENDA_GRUPO)? */
  static ehCabecalhoCanal(linha: any) {
    const cab = (linha || []).map((c: any) => ToaLeitor.normalizarCabecalho(c));
    return cab.includes("NR_CONTRATO") && cab.includes("NM_CANAL_VENDA_GRUPO");
  }

  /** Arquivo JSON da agenda/canais (.json ou .json.gz, lista de objetos com NR_CONTRATO)? */
  static ehNomeJson(nome: any) {
    return /\.json(\.gz)?$/i.test(String(nome || "")) || /\.gz$/i.test(String(nome || ""));
  }

  /**
   * Lê o .json / .json.gz (gzip pelo DecompressionStream do navegador) e devolve as linhas
   * no formato da planilha: [cabeçalho, ...valores], para o mesmo novoProcessador.
   * Aceita uma lista de objetos ([{ NR_CONTRATO, NM_CANAL_VENDA_GRUPO, ... }]) ou
   * um objeto com essa lista em alguma chave (ex.: { dados: [...] }).
   */
  static async linhasDeJson(file: Dicionario) {
    const buf = new Uint8Array(await file.arrayBuffer());
    let texto;
    if (buf[0] === 0x1f && buf[1] === 0x8b) {
      if (typeof DecompressionStream === "undefined") throw new Error("Este navegador não abre arquivo .gz. Descompacte e envie o .json.");
      const fluxo = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
      texto = await new Response(fluxo).text();
    } else texto = new TextDecoder("utf-8").decode(buf);
    let dados;
    try {
      dados = JSON.parse(texto.replace(/^\uFEFF/, ""));
    } catch (e: any) {
      throw new Error("O arquivo não é um JSON válido.");
    }
    return this.linhasDeObjetos(dados);
  }

  /** Lista de objetos -> [cabeçalho, ...linhas] (cabeçalho = chaves dos primeiros objetos). */
  static linhasDeObjetos(dados: any) {
    let lista = Array.isArray(dados) ? dados : null;
    if (!lista && dados && typeof dados === "object") lista = Object.values<any>(dados).find((v) => Array.isArray(v)) || null;
    if (!lista || !lista.length) throw new Error("A planilha não tem contratos.");
    const cab: string[] = [];
    for (const o of lista.slice(0, 200)) if (o && typeof o === "object") for (const k of Object.keys(o)) if (!cab.includes(k)) cab.push(k);
    return [cab, ...lista.map((o) => cab.map((k) => (o && o[k] != null ? o[k] : "")))];
  }

  /** O arquivo é a agenda antiga (tem a aba configurada, "Base")? */
  static ehAgenda(nomesAbas: any[], cfg: Dicionario = CONFIG) {
    const alvo = ToaLeitor.normalizarCabecalho(cfg.baseParceiros.aba);
    return nomesAbas.some((n: any) => ToaLeitor.normalizarCabecalho(n) === alvo);
  }

  /** Contrato como texto comparável: "0170724793", 170724793 e "170724793.0" dão no mesmo. */
  static chaveContrato(v: string) {
    let s = String(v ?? "").trim();
    if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, "");
    s = s.replace(/\s+/g, "");
    if (/^\d+$/.test(s)) s = s.replace(/^0+(?=\d)/, "");
    return s.slice(0, 40);
  }

  static _indiceLetra(letra: any) {
    const l = String(letra || "").trim().toUpperCase();
    if (!/^[A-Z]{1,3}$/.test(l)) return -1;
    let n = 0;
    for (const c of l) n = n * 26 + (c.charCodeAt(0) - 64);
    return n - 1;
  }

  /**
   * Processador linha a linha (mesmo jeito do ToaLeitor).
   *   p.linha(array) ... p.finalizar() -> { contratos, total }
   */
  static novoProcessador(vistoEm: any, cfg: Dicionario = CONFIG) {
    const self = this;
    const cols = this.COLUNAS;
    const conf: Dicionario = { aba: "", ...((cfg.baseParceiros || {}) as Dicionario), chave: cols.chave };
    const campos: [string, any][] = [
      ["parceiro", cols.parceiro],
      ["subgrupo", cols.subgrupo],
      ["canal", cols.canal],
      ["cnpj", cols.cnpj],
      ["canalVenda", cols.canalVenda],
    ];
    let indices: any = null; // { chave, parceiro, subgrupo }
    let antes = 0;
    const contratos: Dicionario = Object.create(null);
    let total = 0;

    return {
      linha(bruta: any[]) {
        bruta = bruta || [];
        if (!indices) {
          if (antes++ >= 10) return;
          const cab = bruta.map((c: any) => ToaLeitor.normalizarCabecalho(c));
          const iChave = cab.indexOf(ToaLeitor.normalizarCabecalho(conf.chave.cabecalho));
          if (iChave < 0) return;
          indices = { chave: iChave };
          for (const [k, c] of campos) {
            const porNome = cab.indexOf(ToaLeitor.normalizarCabecalho(c.cabecalho));
            indices[k] = porNome; // -1 = o arquivo não tem esta coluna
          }
          return;
        }
        const contrato = self.chaveContrato(bruta[indices.chave]);
        if (!contrato || contrato.length > 30) return;
        total++;
        const val = (k: string) => (indices[k] >= 0 ? ToaLeitor.texto(bruta[indices[k]], 150) : "");
        const naoInf = (v: string) => (/^(n[aã]o informado|-1)$/i.test(v) ? "" : v);
        contratos[contrato] = [naoInf(val("parceiro")), naoInf(val("subgrupo")), vistoEm, naoInf(val("canal")), self.limparCnpj(val("cnpj")), naoInf(val("canalVenda"))];
      },
      finalizar() {
        if (!indices) {
          throw new Error(`Não encontrei a coluna ${conf.chave.cabecalho}. Este arquivo é a agenda D-0 Claro Empresas (canal de venda)?`);
        }
        if (!total) throw new Error("A planilha não tem contratos.");
        return { contratos, total };
      },
    };
  }

  /** Junta duas bases: para cada contrato vale o visto por último. */
  static mesclar(a: Dicionario, b: Dicionario) {
    const out: Dicionario = Object.create(null);
    for (const fonte of [a?.contratos, b?.contratos]) {
      if (!fonte) continue;
      for (const [c, v] of Object.entries<any>(fonte)) {
        const x = out[c];
        if (!x) {
          out[c] = v;
          continue;
        }
        // vale o mais recente, campo a campo: um arquivo sem o nome do parceiro
        // (planilha do backlog) não apaga o nome que veio da agenda
        const [novo, velho] = v[2] > x[2] ? [v, x] : [x, v];
        out[c] = [novo[0] || velho[0] || "", novo[1] || velho[1] || "", novo[2], novo[3] || velho[3] || "", novo[4] || velho[4] || "", novo[5] || velho[5] || ""];
      }
    }
    return out;
  }

  /** Tira os contratos não vistos há mais de "dias". */
  static podar(contratos: any, dias: number, agora = Date.now()) {
    const limite = agora - dias * 86400000;
    const out: Dicionario = Object.create(null);
    for (const [c, v] of Object.entries<any>(contratos)) if (v[2] >= limite) out[c] = v;
    return out;
  }

  /** "2917443001300" / "02.917.443/0013-00" -> "02917443001300" (14 dígitos), ou "" */
  static limparCnpj(v: string) {
    const d = String(v ?? "").replace(/\.0+$/, "").replace(/\D/g, "");
    return d.length >= 11 && d.length <= 14 && !/^0+$/.test(d) ? d.padStart(14, "0") : "";
  }

  static formatarCnpj(d: any) {
    return d && d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : d || "";
  }

  /**
   * Tira QUALQUER CNPJ/CPF do texto que vai à tela (LGPD): a base traz o nome do
   * parceiro às vezes com o número colado ("BRASILCENTER COMUNICACOES 02917443001220")
   * e, sem nome, trazia só o CNPJ. Pega formatado e cru, e os rótulos "CNPJ"/"CPF".
   */
  static semCnpj(nome: any) {
    let s = String(nome ?? "");
    s = s.replace(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g, " "); // CNPJ (com ou sem máscara)
    s = s.replace(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/g, " "); // CPF (com ou sem máscara)
    s = s.replace(/\d{11,14}/g, " "); // qualquer sobra só de dígitos
    s = s.replace(/\bCNPJ\b|\bCPF\b/gi, " "); // rótulos soltos
    return s
      .replace(/\s{2,}/g, " ")
      .replace(/^[\s.\-–,/]+|[\s.\-–,/]+$/g, "")
      .trim();
  }

  /** CNPJ -> nome do parceiro, aprendido dos contratos que têm os dois (o nome mais frequente). */
  static nomesPorCnpj(contratos: any) {
    const cont = new Map<any, any>();
    for (const v of Object.values<any>(contratos || {})) {
      if (!v[0] || !v[4]) continue;
      const m = cont.get(v[4]) || new Map<any, any>();
      m.set(v[0], (m.get(v[0]) || 0) + 1);
      cont.set(v[4], m);
    }
    const out: Dicionario = Object.create(null);
    for (const [cnpj, m] of cont) out[cnpj] = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return out;
  }

  /**
   * Dados de um contrato: { parceiro, subgrupo, canal, cnpj, achou }.
   * parceiro = nome da agenda, ou o nome aprendido pelo CNPJ (SEM o número — veja semCnpj).
   * Nunca devolve CNPJ/CPF à tela: quando só existe o número, parceiro vem vazio.
   */
  static dados(base: any, contrato: any) {
    const v = base && contrato ? base.contratos[this.chaveContrato(contrato)] : null;
    if (!v) return { parceiro: "", subgrupo: "", canal: "", cnpj: "", achou: false };
    const cnpj = v[4] || "";
    const parceiro = this.semCnpj(v[0] || (cnpj && base.nomesCnpj && base.nomesCnpj[cnpj]) || "");
    // Canal: NM_CANAL_VENDA (planilha geral) quando tem; senão o NM_CANAL_VENDA_GRUPO
    return { parceiro, subgrupo: v[1] || "", canal: v[5] || v[3] || "", cnpj, achou: true };
  }

  static montar(contratos: any, extras: Dicionario = {}) {
    let atualizadoEm = 0;
    for (const v of Object.values<any>(contratos)) if (v[2] > atualizadoEm) atualizadoEm = v[2];
    const base = {
      formato: this.FORMATO,
      versao: this.VERSAO,
      atualizadoEm,
      arquivo: extras.arquivo || { nome: "", modificadoEm: 0 },
      importadoPor: extras.importadoPor || null,
      contratos,
    };
    // não é guardado: refeito a cada montagem (não vai para a pasta)
    Object.defineProperty(base, "nomesCnpj", { value: this.nomesPorCnpj(contratos), enumerable: false, writable: true });
    return base;
  }

  /** Confere uma base lida da pasta ou do navegador. Devolve a base limpa ou null. */
  static validar(b: Dicionario) {
    if (!b || typeof b !== "object" || b.formato !== this.FORMATO) return null;
    // v2 (v6.12) guardou o canal de venda NO LUGAR do nome do parceiro: descartada.
    // v1 (só parceiro + subgrupo) continua valendo.
    if (Number(b.versao) === 2) return null;
    if (!b.contratos || typeof b.contratos !== "object" || Array.isArray(b.contratos)) return null;
    const contratos: Dicionario = Object.create(null);
    let n = 0;
    for (const [c, v] of Object.entries<any>(b.contratos)) {
      if (++n > 200000) break;
      if (!Array.isArray(v) || c === "__proto__" || c === "constructor" || c === "prototype") continue;
      const visto = Number(v[2]) || 0;
      contratos[this.chaveContrato(c)] = [String(v[0] ?? "").slice(0, 150), String(v[1] ?? "").slice(0, 150), visto, String(v[3] ?? "").slice(0, 150), this.limparCnpj(v[4]), String(v[5] ?? "").slice(0, 150)];
    }
    const arq = b.arquivo && typeof b.arquivo === "object" ? b.arquivo : {};
    const por = b.importadoPor && typeof b.importadoPor === "object" ? b.importadoPor : null;
    return this.montar(contratos, {
      arquivo: { nome: String(arq.nome || "").slice(0, 200), modificadoEm: Number(arq.modificadoEm) || 0 },
      importadoPor: por ? { id: String(por.id || "").slice(0, 40), nome: String(por.nome || "").slice(0, 60) } : null,
    });
  }

  static assinatura(b: Dicionario) {
    if (!b) return "";
    const vals = Object.values<any>(b.contratos);
    let soma = 0;
    for (const v of vals) soma = (soma + (v[2] % 100000) + v[0].length + v[1].length) % 1e12;
    return `${vals.length}|${b.atualizadoEm}|${soma}`;
  }

  static tamanho(b: Dicionario | null) {
    return b ? Object.keys(b.contratos).length : 0;
  }
}

export { BaseParceiros };
