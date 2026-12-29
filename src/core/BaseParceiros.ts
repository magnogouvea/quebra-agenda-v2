// CONVERTIDO para TypeScript a partir do Farol v7.03 (js/services/BaseParceiros.js).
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
 * Lê a planilha geral do backlog (v7.04: a única que chega; .csv do BI, com NM_PARCEIRO e
 * NM_VENDEDOR) — ou a agenda D-0 Claro Empresas antiga (aba "Base"), ou a planilha do backlog (aba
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
 *                     contratos: { "<contrato>": [parceiro, subgrupo, vistoEm, canal, cnpj, canalVenda, vendedor] },
 *                     os: { "<número da O.S>": [o mesmo registro] } }
 *   vendedor   = CÓDIGO do vendedor (v7.03, codigoVendedor(NM_VENDEDOR)). O NOME nunca vai para
 *                esta base (ela é lida sem login): no Farol fica na base "nomestec" (só Adm). A v2
 *                é pública: nunca guarda nem mostra o nome (só o código, quando muito).
 *   os         = (v7.03) só os contratos com várias O.S de canal/parceiro/vendedor DIFERENTES: a
 *                atividade do TOA casa primeiro pela O.S (Número da O.S 1–10) e, sem ela, pelo
 *                contrato. Dentro de um arquivo, o campo preenchido vence o vazio (a mesma O.S
 *                pode vir em duas linhas, ex.: "Assinatura" e "Novos Domicílios").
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
      vendedor: { cabecalho: "NM_VENDEDOR" },
      os: { cabecalho: "NR_ORDEM_SERVICO" },
    };
  }

  /**
   * Código do vendedor a partir do NOME (v7.03): "V" + hash FNV-1a do nome normalizado (sem
   * acento, maiúsculas, espaços simples). Só o código vai para as bases que todos leem; o nome
   * fica na base só-Adm do Farol. O mesmo nome dá sempre o mesmo código, em qualquer computador.
   */
  static codigoVendedor(nome: any) {
    const n = this.nomeVendedorLimpo(nome).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (!n) return "";
    let h = 0x811c9dc5;
    for (let i = 0; i < n.length; i++) {
      h ^= n.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return "V" + h.toString(36).toUpperCase().padStart(7, "0");
  }

  /** Nome do vendedor como guardado (maiúsculas, espaços simples); "Não informado"/"-1" = vazio. */
  static nomeVendedorLimpo(v: any) {
    const s = String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 80);
    return /^(N[AÃ]O INFORMADO|-1|0)$/.test(s) ? "" : s;
  }

  /**
   * Grupo do canal de venda (NM_CANAL_VENDA_GRUPO, coluna AJ) — v7.06: LOCAIS (venda presencial)
   * e REMOTOS (todos os demais: Receptivo, Ativo, DAC, Canais Eletrônicos, Distribuidor...).
   * Comparação sem acento e pelo começo do nome ("Porta Porta Exclusivo" e "Porta Porta
   * Indireto" são locais). Sem grupo ("Não Informado", contrato fora da base ou sem contrato) é
   * "Não Informado" e LOCAL — v7.07: "sem grupo" e "Não Informado" viraram uma linha só.
   */
  static get GRUPOS_LOCAIS(): string[] {
    return ["AGENTE AUTORIZADO", "PORTA PORTA", "LOJAS PROPRIAS", "CANAIS EXCLUSIVO", "VAREJO", "OUTROS", "NAO INFORMADO"];
  }
  static get REMOTOS(): string {
    return "REMOTOS";
  }
  static ehGrupoLocal(grupo: any): boolean {
    const g = String(grupo ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
    return this.GRUPOS_LOCAIS.some((l) => g === l || g.startsWith(`${l} `));
  }

  /**
   * { grupo, chave, remoto } de um contrato: grupo = o nome do grupo ("Não Informado" quando não
   * tem grupo e a base está carregada; "" sem base); chave = o que o Painel agrupa (o grupo
   * local, ou "REMOTOS" para todos os remotos juntos).
   */
  static grupoCanal(grupo: any, achou: boolean): { grupo: string; chave: string; remoto: boolean } {
    const g = String(grupo || "").trim() || (achou ? "Não Informado" : "");
    if (!g) return { grupo: "", chave: "", remoto: false };
    const remoto = !this.ehGrupoLocal(g);
    return { grupo: g, chave: remoto ? this.REMOTOS : g, remoto };
  }

  /**
   * v7.14: canal de venda (NM_CANAL_VENDA, em maiúsculas) → grupo (NM_CANAL_VENDA_GRUPO), tirado da
   * planilha do backlog. Serve para traduzir o "canal" guardado nos dias antigos do Dashboard
   * (antes da v7.06 ele guardava o canal, não o grupo).
   */
  static get GRUPO_DO_CANAL(): Record<string, string> {
    return {
      "AA - ACOES ESPECIAIS": "Agente Autorizado",
      "AGENTE AUTORIZ - REGIONAL CTF": "Distribuidor",
      "AGENTE AUTORIZADO": "Porta Porta Indireto",
      "AGENTE AUTORIZADO - ACE": "Canais Exclusivo Empresas",
      "AGENTE AUTORIZADO - CLARO": "Agente Autorizado",
      "AGENTE AUTORIZADO - CTF": "Ativo",
      "AGENTE AUTORIZADO - NACIONAL": "Receptivo",
      "AGENTE AUTORIZADO - PME": "Canais Exclusivo Empresas",
      "APP_COMERCIAL_FLEX": "Outros",
      "ATIVO - ACOES ESPECIAIS": "Ativo",
      "ATIVO - MIGRACAO": "DAC",
      "ATIVO AQUISICAO INDIRETO": "Ativo",
      "ATIVO LOCAL": "Ativo",
      "ATIVO LOCAL GB": "Ativo",
      "ATIVO NACIONAL": "Ativo",
      "ATP": "Lojas Proprias",
      "ATP - ATP/RECEP/FUNC OPER": "Lojas Proprias",
      "BACKOFFICE": "DAC",
      "CHAT": "Receptivo",
      "CRN - ADEQUACAO DE PACOTE": "DAC",
      "CRN LOCAL": "DAC",
      "CRN NACIONAL": "DAC",
      "D2D - CONDOMINIO": "Porta Porta Exclusivo",
      "D2D - CONVERSAO MDU": "Outros",
      "D2D - ESPECIALISTA": "Porta Porta Exclusivo",
      "D2D - PME": "Canais Exclusivo Empresas",
      "EMBRATEL CORPORATIVO": "Outros",
      "FUNCIONARIO": "DAC",
      "INSIDE SALES": "Canais Exclusivo Empresas",
      "INTERNET": "Canais Eletronicos",
      "LOJAS - CLARO": "Lojas Proprias",
      "LOJAS - CLARO AA": "Porta Porta Indireto",
      "NOWONLINE": "Outros",
      "OUVIDORIA": "DAC",
      "POS VENDA": "Outros",
      "RETENCAO/REVERSAO": "DAC",
      "RETENÇÃO": "DAC",
      "SAC SINERGIA": "DAC",
      "TECNICA": "Outros",
      "TLV NAC - RECEP RENTABILIZACAO": "Receptivo",
      "TLV NACIONAL - RECEPTIVO": "Receptivo",
      "TOP PME": "Canais Exclusivo Empresas",
      "VAREJO": "Varejo",
    };
  }

  /**
   * Chave de grupo (como o Painel agrupa: o grupo local, ou "REMOTOS") de um "canal" guardado num
   * dia antigo do Dashboard. Nome de grupo vale como está; canal conhecido vira o grupo dele;
   * "(sem canal)", "REMOTOS" e o que não for conhecido ficam como estão.
   */
  static grupoDoCanalGuardado(canal: any): string {
    const c = String(canal ?? "").trim();
    if (!c || c.startsWith("(") || c === this.REMOTOS) return c;
    const sem = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    const grupos = ["Agente Autorizado", "Ativo", "Canais Eletronicos", "Canais Exclusivo Empresas", "DAC", "Distribuidor", "Lojas Proprias", "Não Informado", "Outros", "Porta Porta Exclusivo", "Porta Porta Indireto", "Receptivo", "Varejo"];
    const g = grupos.find((x) => sem(x) === sem(c)) || this.GRUPO_DO_CANAL[c.toUpperCase()];
    return g ? this.grupoCanal(g, true).chave : c;
  }

  /** Código válido de vendedor ("V" + 7 letras/números) ou "". */
  static limparCodigoVendedor(v: any) {
    const s = String(v ?? "").trim().toUpperCase();
    return /^V[0-9A-Z]{1,12}$/.test(s) ? s : "";
  }

  /** Chave do vendedor na base de nomes (só Adm, no Farol). */
  static chaveNomeVendedor(codigo: string) {
    return codigo ? `V:${codigo}` : "";
  }

  /** Número da O.S como texto comparável (como o contrato). */
  static chaveOs(v: any) {
    return this.chaveContrato(v);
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

  /** Arquivo .csv / .txt? */
  static ehNomeCsv(nome: any) {
    return /\.(csv|txt)$/i.test(String(nome || ""));
  }

  /** Texto do arquivo: UTF-8 quando é válido; senão a acentuação do Windows (o BI exporta assim). */
  static textoDeBytes(buf: Uint8Array) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^\uFEFF/, "");
    } catch (e: any) {
      return new TextDecoder("windows-1252").decode(buf);
    }
  }

  /**
   * CSV -> [cabeçalho, ...linhas]. Separador ";" (padrão do BI), "," ou tab, pelo cabeçalho.
   * Aceita campos entre aspas (com ; e quebra de linha dentro) e aspas duplicadas ("").
   */
  static linhasDeCsvTexto(texto: any) {
    const t = String(texto || "");
    const fimCab = t.search(/\r?\n/);
    const cab = fimCab < 0 ? t : t.slice(0, fimCab);
    const sep = [";", "\t", ","].map((c): [string, number] => [c, cab.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const linhas: string[][] = [];
    let linha: string[] = [];
    let campo = "";
    let aspas = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (aspas) {
        if (c === '"') {
          if (t[i + 1] === '"') {
            campo += '"';
            i++;
          } else aspas = false;
        } else campo += c;
      } else if (c === '"' && campo === "") aspas = true;
      else if (c === sep) {
        linha.push(campo);
        campo = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && t[i + 1] === "\n") i++;
        linha.push(campo);
        campo = "";
        if (linha.some((x) => x !== "")) linhas.push(linha);
        linha = [];
      } else campo += c;
    }
    linha.push(campo);
    if (linha.some((x) => x !== "")) linhas.push(linha);
    return linhas;
  }

  static async linhasDeCsv(file: Dicionario) {
    return this.linhasDeCsvTexto(this.textoDeBytes(new Uint8Array(await file.arrayBuffer())));
  }

  /** Só o cabeçalho de um CSV (para reconhecer a planilha geral sem ler tudo). */
  static async cabecalhoCsv(file: Dicionario) {
    const texto = this.textoDeBytes(new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer()));
    return this.linhasDeCsvTexto(texto.split(/\r?\n/)[0])[0] || [];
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
   *   p.linha(array) ... p.finalizar() -> { contratos, os, total, vendedores }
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
      ["vendedor", cols.vendedor],
      ["os", cols.os],
    ];
    let indices: any = null; // { chave, parceiro, subgrupo }
    let antes = 0;
    const contratos: Dicionario = Object.create(null);
    const porOs: Dicionario = Object.create(null); // O.S -> registro (v7.03)
    const osDoContrato: Dicionario<Set<string>> = Object.create(null); // contrato -> Set(O.S)
    const vendedores: Dicionario<string> = Object.create(null); // código -> NOME (a v2 não guarda nem mostra)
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
        const nomeVend = self.nomeVendedorLimpo(val("vendedor"));
        const vend = self.codigoVendedor(nomeVend);
        if (vend) vendedores[vend] = nomeVend;
        const reg = [naoInf(val("parceiro")), naoInf(val("subgrupo")), vistoEm, naoInf(val("canal")), self.limparCnpj(val("cnpj")), naoInf(val("canalVenda")), vend];
        // o mesmo contrato (várias O.S) ou a mesma O.S (duas linhas) aparece mais de uma vez:
        // o campo preenchido vence o vazio
        contratos[contrato] = self.juntarRegistro(contratos[contrato], reg);
        const os = self.chaveOs(val("os"));
        if (os && os !== "-1") {
          porOs[os] = self.juntarRegistro(porOs[os], reg);
          (osDoContrato[contrato] = osDoContrato[contrato] || new Set<string>()).add(os);
        }
      },
      finalizar() {
        if (!indices) {
          throw new Error(`Não encontrei a coluna ${conf.chave.cabecalho}. Este arquivo é a planilha geral do backlog (canal de venda)?`);
        }
        if (!total) throw new Error("A planilha não tem contratos.");
        // guarda por O.S só os contratos cujas O.S divergem (canal, parceiro, vendedor...)
        const os: Dicionario = Object.create(null);
        for (const lista of Object.values(osDoContrato)) {
          if (lista.size < 2) continue;
          const regs = [...lista].map((o) => porOs[o]);
          if (regs.some((r) => !self.mesmoRegistro(r, regs[0]))) for (const o of lista) os[o] = porOs[o];
        }
        return { contratos, os, total, vendedores };
      },
    };
  }

  /** Registro novo sobre o antigo, campo a campo: o preenchido vence o vazio (vistoEm = o maior). */
  static juntarRegistro(velho: any[] | null | undefined, novo: any[]) {
    if (!velho) return novo;
    const out = novo.map((v, i) => (i === 2 ? Math.max(Number(v) || 0, Number(velho[2]) || 0) : v || velho[i] || ""));
    return out;
  }

  /** Dois registros dizem o mesmo (ignorando o vistoEm e os campos vazios)? */
  static mesmoRegistro(a: any[], b: any[]) {
    for (const i of [0, 1, 3, 4, 5, 6]) if (a[i] && b[i] && a[i] !== b[i]) return false;
    return true;
  }

  /** Junta duas bases: para cada contrato vale o visto por último. */
  static mesclar(a: Dicionario | null | undefined, b: Dicionario | null | undefined) {
    return this._mesclarMapas(a?.contratos, b?.contratos);
  }

  /** Mesmo que mesclar(), para o mapa por O.S (v7.03). */
  static mesclarOs(a: Dicionario | null | undefined, b: Dicionario | null | undefined) {
    return this._mesclarMapas(a?.os, b?.os);
  }

  static _mesclarMapas(ma: any, mb: any) {
    const out: Dicionario = Object.create(null);
    for (const fonte of [ma, mb]) {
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
        out[c] = [novo[0] || velho[0] || "", novo[1] || velho[1] || "", novo[2], novo[3] || velho[3] || "", novo[4] || velho[4] || "", novo[5] || velho[5] || "", novo[6] || velho[6] || ""];
      }
    }
    return out;
  }

  /** Tira os contratos não vistos há mais de "dias". */
  static podar(contratos: any, dias: number, agora = Date.now()) {
    const limite = agora - dias * 86400000;
    const out: Dicionario = Object.create(null);
    for (const [c, v] of Object.entries<any>(contratos || {})) if (v[2] >= limite) out[c] = v;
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
   * Nome do parceiro para a tela (v7.05): o BI grava cada filial com o final do CNPJ colado no
   * nome ("CLARO SA4022540", "CLARO S/A 0703", "BRASILCENTER COMUNICACOES0339"), o que separava
   * o mesmo parceiro em várias linhas. Tira esse número do fim (não o de um código no meio, como
   * "N6040026"), os espaços dobrados e a pontuação solta, e junta as grafias da Claro em "CLARO S.A".
   */
  static nomeParceiroLimpo(nome: any): string {
    const s = String(nome ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/(?:[\s.]+|(?<=[A-Z]{2}|[/.]A))\d{3,}$/i, "")
      .replace(/[\s.\-–,/]+$/, "")
      .trim();
    return /^CLARO(?:\s*S\.?\s*\/?\s*A\.?)?$/i.test(s) ? "CLARO S.A" : s;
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
   * Dados de um contrato: { parceiro, subgrupo, canal, cnpj, vendedor, achou }.
   * oss = Números da O.S da atividade (v7.03): a O.S vence o contrato; vendedor = só o CÓDIGO.
   * parceiro = nome da agenda, ou o nome aprendido pelo CNPJ (SEM o número — veja semCnpj).
   * Nunca devolve CNPJ/CPF à tela: quando só existe o número, parceiro vem vazio.
   */
  static dados(base: any, contrato: any, oss: any[] | null = null) {
    const vc = base && contrato ? base.contratos[this.chaveContrato(contrato)] : null;
    // v7.03: a O.S da atividade (Número da O.S 1–10) vence o contrato; o vazio dela vem do contrato
    let vo: any = null;
    if (base && base.os && oss) for (const o of oss) if (o && (vo = base.os[this.chaveOs(o)])) break;
    const v = vo && vc ? this.juntarRegistro(vc, vo) : vo || vc;
    if (!v) return { parceiro: "", subgrupo: "", canal: "", grupo: "", cnpj: "", vendedor: "", achou: false };
    const cnpj = v[4] || "";
    const parceiro = this.nomeParceiroLimpo(this.semCnpj(v[0] || (cnpj && base.nomesCnpj && base.nomesCnpj[cnpj]) || ""));
    // Canal: NM_CANAL_VENDA (planilha geral) quando tem; senão o NM_CANAL_VENDA_GRUPO
    return { parceiro, subgrupo: v[1] || "", canal: v[5] || v[3] || "", grupo: v[3] || "", cnpj, vendedor: v[6] || "", achou: true };
  }

  static montar(contratos: any, extras: Dicionario = {}) {
    let atualizadoEm = 0;
    for (const v of Object.values<any>(contratos)) if (v[2] > atualizadoEm) atualizadoEm = v[2];
    const base: Dicionario = {
      formato: this.FORMATO,
      versao: this.VERSAO,
      atualizadoEm,
      arquivo: extras.arquivo || { nome: "", modificadoEm: 0 },
      importadoPor: extras.importadoPor || null,
      contratos,
    };
    if (extras.os && Object.keys(extras.os).length) base.os = extras.os;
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
    const limpo = (mapa: any, max: number) => {
      const out: Dicionario = Object.create(null);
      let n = 0;
      for (const [c, v] of Object.entries<any>(mapa || {})) {
        if (++n > max) break;
        if (!Array.isArray(v) || c === "__proto__" || c === "constructor" || c === "prototype") continue;
        const visto = Number(v[2]) || 0;
        out[this.chaveContrato(c)] = [String(v[0] ?? "").slice(0, 150), String(v[1] ?? "").slice(0, 150), visto, String(v[3] ?? "").slice(0, 150), this.limparCnpj(v[4]), String(v[5] ?? "").slice(0, 150), this.limparCodigoVendedor(v[6])];
      }
      return out;
    };
    const contratos = limpo(b.contratos, 200000);
    const os = b.os && typeof b.os === "object" && !Array.isArray(b.os) ? limpo(b.os, 100000) : null;
    const arq = b.arquivo && typeof b.arquivo === "object" ? b.arquivo : {};
    const por = b.importadoPor && typeof b.importadoPor === "object" ? b.importadoPor : null;
    return this.montar(contratos, {
      arquivo: { nome: String(arq.nome || "").slice(0, 200), modificadoEm: Number(arq.modificadoEm) || 0 },
      importadoPor: por ? { id: String(por.id || "").slice(0, 40), nome: String(por.nome || "").slice(0, 60) } : null,
      os,
    });
  }

  static assinatura(b: Dicionario) {
    if (!b) return "";
    const vals = Object.values<any>(b.contratos);
    let soma = 0;
    for (const v of vals) soma = (soma + (v[2] % 100000) + v[0].length + v[1].length + (v[6] ? v[6].length : 0)) % 1e12;
    return `${vals.length}|${b.atualizadoEm}|${soma}|${b.os ? Object.keys(b.os).length : 0}`;
  }

  static tamanho(b: Dicionario | null) {
    return b ? Object.keys(b.contratos).length : 0;
  }
}

export { BaseParceiros };
