// CONVERTIDO para TypeScript a partir do Farol (js/services/ToaLeitor.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e o script avisa quando ele muda lá (aí a mudança tem
// de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes dele
// (npm run test:farol) conferem.
import { CONFIG } from "./config";
import { fmtNum } from "./utils";

/** Coluna do TOA que o painel lê: chave interna -> cabeçalho no TOA. */
export interface ColunaToa {
  k: string;
  h: string;
  /** o TOA repete alguns nomes: qual ocorrência usar (1 = a primeira) */
  ocorrencia?: number;
  /** sem a ocorrência pedida, NÃO cai na última (fica sem a coluna) */
  somenteEssa?: boolean;
  obrigatoria?: boolean;
}

export interface ArquivoInfo {
  nome?: string;
  tamanho?: number;
  modificadoEm?: number;
}

/** Retrato: a planilha do TOA reduzida às colunas usadas (linhas = valores em texto). */
export interface Retrato {
  formato: string;
  versao: number;
  arquivo: { nome: string; tamanho: number; modificadoEm: number };
  importadoEm: number;
  importadoPor: { id: string; nome: string } | null;
  regiao: string;
  versaoPainel?: string;
  ufs: string[];
  dataRef: string;
  totalArquivo: number;
  foraDaRegiao: number;
  colunas: string[];
  linhas: string[][];
  avisos: string[];
}

/** Retrato no formato compacto (colunas repetitivas viram dicionário + índice). */
export type RetratoCompacto = Omit<Retrato, "linhas"> & { dic: Record<string, string[]>; linhas: (string | number | undefined)[][] };

export interface MapaColunas {
  linhaCabecalho: number;
  indices: Record<string, number>;
  faltando: string[];
  idxRec: number | undefined;
}

export interface ProcessadorToa {
  readonly temCabecalho: boolean;
  indicesUteis(): number[] | null;
  linha(bruta: unknown[] | null | undefined): void;
  finalizar(): Retrato;
}

interface ConfigLeitor {
  regiao: string;
  ufs: string[];
  regionais?: Record<string, { ufs?: string[] }>;
  regionalSP?: { uf?: string };
}

type Celula = unknown;

/**
 * ToaLeitor — transforma a planilha exportada do TOA em um "retrato" enxuto.
 *
 *  - Lê só as colunas usadas pelo painel (as outras ~150 são descartadas,
 *    inclusive CEP, coordenadas e fotos).
 *  - Guarda as atividades das UFs de todas as regionais (CONFIG.regionais).
 *  - Não depende de tela: recebe a matriz de linhas e devolve o retrato.
 */
export class ToaLeitor {
  /** nomes de técnico (login -> NOME) da última importação; nunca vão para o retrato */
  static _ultimosNomes: Record<string, string> | undefined;

  static get FORMATO(): string {
    return "quebra-agenda-toa";
  }
  static get VERSAO(): number {
    return 1;
  }

  // chave interna -> cabeçalho no TOA. "ocorrencia": o TOA repete alguns nomes
  // (há duas "Janela de Serviço" e dois "Tipo de Atividade").
  static get COLUNAS(): ColunaToa[] {
    return [
      { k: "id", h: "ID da Atividade" },
      { k: "login", h: "Login do Técnico" },
      { k: "data", h: "Data" },
      { k: "st", h: "Status da Atividade", obrigatoria: true },
      { k: "end", h: "Endereço" },
      { k: "compl", h: "Complemento Endereço" },
      { k: "bairro", h: "Bairro" },
      { k: "cid", h: "Cidade", obrigatoria: true },
      { k: "uf", h: "UF", obrigatoria: true },
      { k: "janela", h: "Janela de Serviço", ocorrencia: 1 },
      { k: "janelaHora", h: "Janela de Serviço", ocorrencia: 2, somenteEssa: true },
      { k: "ini", h: "Início" },
      { k: "fim", h: "Fim" },
      { k: "desloc", h: "Tempo de Deslocamento" },
      { k: "ativ", h: "Tipo de Atividade", ocorrencia: 2 },
      { k: "ctr", h: "Contrato", obrigatoria: true },
      { k: "cap", h: "Categorias da Capacidade" },
      // Habilidade de Trabalho (coluna Z), ex.: "Inst Cabo(1/100), PON(1/100), Sem Sinergia(1/100)"
      { k: "hab", h: "Habilidade de Trabalho" },
      { k: "seg", h: "Segmentação", obrigatoria: true },
      { k: "node", h: "Node" },
      { k: "un", h: "Recurso Pai", obrigatoria: true },
      { k: "os", h: "Número da O.S 1" },
      { k: "tos", h: "Tipo O.S 1", obrigatoria: true },
      // A aba BL precisa reconhecer a Banda Larga mesmo quando o TOA grava a
      // tarefa 43/44 em outra posição da atividade (na amostra, normalmente na O.S 2).
      { k: "tos2", h: "Tipo O.S 2" },
      { k: "tos3", h: "Tipo O.S 3" },
      { k: "tos4", h: "Tipo O.S 4" },
      { k: "tos5", h: "Tipo O.S 5" },
      { k: "tos6", h: "Tipo O.S 6" },
      { k: "tos7", h: "Tipo O.S 7" },
      { k: "tos8", h: "Tipo O.S 8" },
      { k: "tos9", h: "Tipo O.S 9" },
      { k: "tos10", h: "Tipo O.S 10" },
      { k: "stos", h: "Status da O.S 1", obrigatoria: true },
      { k: "cb", h: "Cód de Baixa 1", obrigatoria: true },
      { k: "ntar", h: "Total de tarefas" },
      { k: "critico", h: "Caso crítico (ouvidoria)" },
      // Produto (coluna CY): guarda SÓ os produtos com IP FIXO (o campo inteiro é enorme)
      { k: "ipfixo", h: "Produto" },
      // --- Campos operacionais extras do TOA (v6.39): guardados para não perder a fonte,
      // mesmo que o painel ainda não os use. Só campos curtos e operacionais; nada de foto,
      // geolocalização ou dado pessoal (esses ficam só no arquivo bruto arquivado). ---
      { k: "os2", h: "Número da O.S 2" },
      { k: "os3", h: "Número da O.S 3" },
      { k: "os4", h: "Número da O.S 4" },
      { k: "os5", h: "Número da O.S 5" },
      { k: "os6", h: "Número da O.S 6" },
      { k: "os7", h: "Número da O.S 7" },
      { k: "os8", h: "Número da O.S 8" },
      { k: "os9", h: "Número da O.S 9" },
      { k: "os10", h: "Número da O.S 10" },
      { k: "stos2", h: "Status da O.S 2" },
      { k: "stos3", h: "Status da O.S 3" },
      { k: "stos4", h: "Status da O.S 4" },
      { k: "stos5", h: "Status da O.S 5" },
      { k: "stos6", h: "Status da O.S 6" },
      { k: "stos7", h: "Status da O.S 7" },
      { k: "stos8", h: "Status da O.S 8" },
      { k: "stos9", h: "Status da O.S 9" },
      { k: "stos10", h: "Status da O.S 10" },
      { k: "cb2", h: "Cód de Baixa 2" },
      { k: "cb3", h: "Cód de Baixa 3" },
      { k: "cb4", h: "Cód de Baixa 4" },
      { k: "cb5", h: "Cód de Baixa 5" },
      { k: "cb6", h: "Cód de Baixa 6" },
      { k: "cb7", h: "Cód de Baixa 7" },
      { k: "cb8", h: "Cód de Baixa 8" },
      { k: "cb9", h: "Cód de Baixa 9" },
      { k: "cb10", h: "Cód de Baixa 10" },
      { k: "tipoOs", h: "Tipo de O.S" },
      { k: "canalVenda", h: "Canal de Venda" },
      { k: "wo", h: "Número da WO" },
      { k: "slaIni", h: "Início do SLA" },
      { k: "slaFim", h: "Fim do SLA" },
      { k: "duracao", h: "Duração" },
      { k: "cep", h: "CEP/Código Postal" },
      { k: "ibge", h: "Código IBGE" },
      { k: "motivoFech", h: "Motivo de Fechamento Externo" },
      { k: "tecContrato", h: "Tecnologia do Contrato" },
      // v7.02: NÃO vem do TOA. Hora (ms) em que a atividade sumiu da agenda do dia: posta por
      // levarSaidas() quando uma atividade do arquivo anterior (mesmo dia) não vem no novo.
      { k: "saiu", h: "(Farol) Saiu da agenda" },
    ];
  }

  /**
   * Produtos com IP FIXO da coluna "Produto" do TOA. O campo vem como
   * "33687753|ACESSO VIRTUA|pendente33687754|BL 600M IP FIXO EMP PME PON FID|pendente33687754|..."
   * (id|NOME|status, colados). Devolve "BL 600M IP FIXO EMP PME PON FID (pendente)" ou "".
   */
  static ipFixo(v: Celula): string {
    const s = String(v ?? "");
    if (!/IP\s*FIXO/i.test(s)) return "";
    const partes = s.split("|");
    const achados: string[] = [];
    for (let i = 1; i < partes.length; i++) {
      const nome = partes[i].replace(/\s+/g, " ").trim();
      if (!/IP\s*FIXO/i.test(nome)) continue;
      const st = /^\s*([A-Za-zÀ-ÿ ]+?)\s*\d*\s*$/.exec(partes[i + 1] || "");
      const item = `${nome}${st && st[1] ? ` (${st[1].trim().toLowerCase()})` : ""}`;
      if (!achados.includes(item)) achados.push(item);
    }
    return (achados.join(" + ") || "IP FIXO").slice(0, 200);
  }

  static normalizarCabecalho(v: Celula): string {
    return String(v ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  static texto(v: Celula, max = 300): string {
    if (v === null || v === undefined) return "";
    if (v instanceof Date) {
      if (Number.isNaN(v.getTime())) return "";
      const p = (n: number) => String(n).padStart(2, "0");
      return `${p(v.getDate())}/${p(v.getMonth() + 1)}/${String(v.getFullYear()).slice(-2)}`;
    }
    return String(v).replace(/\s+/g, " ").trim().slice(0, max);
  }

  /** Acha a linha de cabeçalho (até a 10ª linha) e o índice de cada coluna. */
  static mapearColunas(matriz: Celula[][]): MapaColunas | null {
    for (let r = 0; r < Math.min(10, matriz.length); r++) {
      const linha = matriz[r] || [];
      const posicoes = new Map<string, number[]>(); // cabeçalho normalizado -> [índices]
      linha.forEach((c, i) => {
        const n = this.normalizarCabecalho(c);
        if (!n) return;
        if (!posicoes.has(n)) posicoes.set(n, []);
        posicoes.get(n)!.push(i);
      });
      if (!posicoes.has(this.normalizarCabecalho("Status da Atividade"))) continue;

      const indices: Record<string, number> = {};
      const faltando: string[] = [];
      for (const col of this.COLUNAS) {
        const lista = posicoes.get(this.normalizarCabecalho(col.h)) || [];
        const n = col.ocorrencia || 1;
        let idx: number | undefined = lista[n - 1];
        if (idx === undefined && !col.somenteEssa) idx = lista[lista.length - 1];
        if (idx === undefined) {
          if (col.obrigatoria) faltando.push(col.h);
          continue;
        }
        indices[col.k] = idx;
      }
      // Coluna "Recurso" = NOME do técnico. NÃO entra no retrato (LGPD): fica só
      // numa base separada, visível apenas no modo Adm. Casa com "Recurso", não
      // com "Recurso Pai" (equipe) nem "ID do Recurso".
      const idxRec = (posicoes.get(this.normalizarCabecalho("Recurso")) || [])[0];
      return { linhaCabecalho: r, indices, faltando, idxRec };
    }
    return null;
  }

  /**
   * Data "dd/mm/aa" conferida com o dia em que o arquivo foi gerado (refMs).
   * Se o arquivo veio com a data no formato americano (mm/dd/aa — ex.: TOA ou Excel
   * em inglês), "11/12/26" seria 11 de dezembro: troca dia e mês quando só a troca
   * fica perto do dia em que o arquivo foi gerado. Devolve a data corrigida (dd/mm/aa).
   */
  static corrigirData<T extends string | null | undefined>(d: T, refMs: number | null | undefined): T | string {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(d || "").trim());
    if (!m || !refMs) return d;
    const ano = Number(m[3].length === 2 ? "20" + m[3] : m[3]);
    const a = Number(m[1]);
    const b = Number(m[2]);
    const longe = (dia: number, mes: number) =>
      mes < 1 || mes > 12 || dia < 1 || dia > 31 ? Infinity : Math.abs(Date.UTC(ano, mes - 1, dia) - refMs) / 86400000;
    const LIMITE = 3; // dias
    if (longe(a, b) > LIMITE && longe(b, a) <= LIMITE) {
      return `${String(b).padStart(2, "0")}/${String(a).padStart(2, "0")}/${m[3]}`;
    }
    return d;
  }

  /** Corrige dataRef e a coluna Data do retrato (formato americano), pelo dia em que o arquivo foi gerado. */
  static ajustarDatas<R extends Retrato | null | undefined>(r: R): R {
    const ref = r && r.arquivo && r.arquivo.modificadoEm;
    if (!r || !ref || !r.dataRef) return r;
    const jd = r.colunas.indexOf("data");
    if (jd >= 0 && new Set(r.linhas.slice(0, 5000).map((l) => l[jd])).size > 2) return r; // histórico (várias datas): não mexe
    const novo = this.corrigirData(r.dataRef, ref);
    if (novo === r.dataRef) return r;
    const j = r.colunas.indexOf("data");
    if (j >= 0) for (const l of r.linhas) if (l[j]) l[j] = this.corrigirData(l[j], ref);
    r.dataRef = novo;
    return r;
  }

  /** Data do Excel guardada como número (dias desde 1900) -> dd/mm/aa */
  static dataDeSerial(n: Celula): string | null {
    if (typeof n !== "number" || n < 20000 || n > 80000) return null;
    const d = new Date(Math.round((n - 25569) * 86400000));
    const p = (x: number) => String(x).padStart(2, "0");
    return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${String(d.getUTCFullYear()).slice(-2)}`;
  }

  /**
   * Processador linha a linha (usado pelo leitor rápido, que não monta a planilha inteira).
   *   p.linha(array)    -> envie as linhas na ordem (a de cabeçalho primeiro)
   *   p.indicesUteis()  -> depois do cabeçalho: colunas que precisam ser lidas
   *   p.finalizar()     -> retrato pronto (lança erro se o arquivo não servir)
   */
  /** UFs guardadas na importação: as de todas as regionais (ou só CONFIG.ufs, se não houver regionais). */
  static ufsImportadas(cfg: ConfigLeitor = CONFIG): string[] {
    const ufs = new Set<string>();
    for (const r of Object.values(cfg.regionais || {})) for (const u of r.ufs || []) ufs.add(u.toUpperCase());
    if (cfg.regionalSP && cfg.regionalSP.uf) ufs.add(cfg.regionalSP.uf.toUpperCase());
    if (!ufs.size) for (const u of cfg.ufs) ufs.add(u.toUpperCase());
    return [...ufs];
  }

  static novoProcessador(arquivo: ArquivoInfo = {}, cfg: ConfigLeitor = CONFIG): ProcessadorToa {
    const self = this;
    const ufs = new Set(this.ufsImportadas(cfg));
    const linhas: string[][] = [];
    const contagemData = new Map<string, number>();
    const nomes = new Map<string, string>(); // login -> NOME do técnico (coluna "Recurso"); fica à parte do retrato
    let mapa: MapaColunas | null = null;
    let chaves: string[] = [];
    let antesDoCabecalho = 0;
    let totalArquivo = 0;
    let foraDaRegiao = 0;

    return {
      get temCabecalho() {
        return !!mapa;
      },
      indicesUteis() {
        if (!mapa) return null;
        const us = Object.values(mapa.indices);
        if (mapa.idxRec !== undefined) us.push(mapa.idxRec); // precisa ler o NOME do técnico
        return us;
      },
      linha(bruta) {
        if (!mapa) {
          if (antesDoCabecalho++ >= 10) return;
          const m = self.mapearColunas([bruta || []]);
          if (!m) return;
          if (m.faltando.length) throw new Error(`Faltam colunas no arquivo: ${m.faltando.join(", ")}.`);
          mapa = m;
          chaves = self.COLUNAS.map((c) => c.k).filter((k) => k in m.indices);
          return;
        }
        if (!bruta || !bruta.some((c) => c !== null && c !== undefined && c !== "")) return;
        totalArquivo++;
        const ix = mapa.indices;
        // NOME do técnico (coluna "Recurso") por login — guardado à parte, nunca no retrato.
        if (ix.login !== undefined && mapa.idxRec !== undefined) {
          const login = self.texto(bruta[ix.login], 40);
          const nome = self.texto(bruta[mapa.idxRec], 80);
          if (login && nome) nomes.set(login, nome);
        }
        const uf = self.texto(bruta[ix.uf], 5).toUpperCase();
        if (!ufs.has(uf)) {
          foraDaRegiao++;
          return;
        }
        const linha = chaves.map((k) => {
          const bruto = bruta[ix[k]];
          let v =
            k === "ipfixo"
              ? self.ipFixo(bruto)
              : k === "data" && typeof bruto === "number"
                ? self.dataDeSerial(bruto) || self.texto(bruto)
                : self.texto(bruto);
          if (k === "st") v = v.toLowerCase();
          if (k === "uf") v = uf;
          if (k === "cid") v = v.toUpperCase();
          return v;
        });
        linhas.push(linha);
        const d = linha[chaves.indexOf("data")];
        if (d) contagemData.set(d, (contagemData.get(d) || 0) + 1);
      },
      finalizar() {
        if (!mapa) {
          throw new Error('Não encontrei a coluna "Status da Atividade". Este arquivo é a exportação de atividades do TOA?');
        }
        self._ultimosNomes = Object.fromEntries(nomes); // nomes desta importação (p/ a base Adm)
        return self._montarRetrato({ arquivo, cfg, chaves, linhas, contagemData, totalArquivo, foraDaRegiao });
      },
    };
  }

  /**
   * matriz: linhas da planilha (a primeira com os cabeçalhos).
   * arquivo: { nome, tamanho, modificadoEm } (só para registro).
   * Devolve o retrato pronto para guardar/compartilhar. Lança erro se não for do TOA.
   */
  static processarMatriz(matriz: Celula[][], arquivo: ArquivoInfo = {}, cfg: ConfigLeitor = CONFIG): Retrato {
    if (!Array.isArray(matriz) || matriz.length < 2) {
      throw new Error("A planilha está vazia.");
    }
    const p = this.novoProcessador(arquivo, cfg);
    for (const linha of matriz) p.linha(linha);
    return p.finalizar();
  }

  static _montarRetrato({
    arquivo,
    cfg,
    chaves,
    linhas,
    contagemData,
    totalArquivo,
    foraDaRegiao,
  }: {
    arquivo: ArquivoInfo;
    cfg: ConfigLeitor;
    chaves: string[];
    linhas: string[][];
    contagemData: Map<string, number>;
    totalArquivo: number;
    foraDaRegiao: number;
  }): Retrato {
    if (totalArquivo === 0) throw new Error("A planilha não tem atividades.");

    let dataRef = "";
    let maior = 0;
    for (const [d, n] of contagemData) if (n > maior) [dataRef, maior] = [d, n];

    const avisos: string[] = [];
    if (!linhas.length) {
      avisos.push(`Nenhuma atividade das UFs das regionais no arquivo (${fmtNum(totalArquivo)} atividades sem UF reconhecida).`);
    }
    if (contagemData.size > 1) {
      avisos.push(`O arquivo tem atividades de ${contagemData.size} datas diferentes; o painel mostra todas juntas.`);
    }

    return {
      formato: this.FORMATO,
      versao: this.VERSAO,
      arquivo: {
        nome: String(arquivo.nome || "").slice(0, 200),
        tamanho: Number(arquivo.tamanho) || 0,
        modificadoEm: Number(arquivo.modificadoEm) || Date.now(),
      },
      importadoEm: Date.now(),
      importadoPor: null,
      regiao: cfg.regiao,
      ufs: [...new Set(linhas.map((l) => l[chaves.indexOf("uf")]))].sort(),
      dataRef,
      totalArquivo,
      foraDaRegiao,
      colunas: chaves,
      linhas,
      avisos,
    };
  }

  /**
   * Confere um retrato lido da pasta ou do navegador (nunca confia no conteúdo).
   * Devolve o retrato limpo ou null.
   */
  static validarRetrato(entrada: unknown): Retrato | null {
    const r = entrada as Record<string, any> | null;
    if (!r || typeof r !== "object" || r.formato !== this.FORMATO) return null;
    if (!Array.isArray(r.colunas) || !Array.isArray(r.linhas) || r.linhas.length > 300000) return null;
    if (!r.colunas.every((k: unknown) => typeof k === "string")) return null;
    const colunas = r.colunas as string[];
    for (const k of ["st", "uf", "cid", "stos"]) if (!colunas.includes(k)) return null;

    // Formato compacto (r.dic): a coluna guarda o índice do valor no dicionário
    const dic = r.dic && typeof r.dic === "object" && !Array.isArray(r.dic) ? (r.dic as Record<string, unknown>) : null;
    const dicDe = colunas.map((k) => (dic && Array.isArray(dic[k]) ? (dic[k] as unknown[]) : null));

    // Só as colunas conhecidas ficam. Colunas antigas (ex.: "tec", o nome do técnico,
    // retirado por LGPD) são descartadas ao carregar arquivos importados antes.
    const conhecidas = new Set(this.COLUNAS.map((c) => c.k));
    const manter = colunas.map((k, i) => (conhecidas.has(k) ? i : -1)).filter((i) => i >= 0);
    const n = colunas.length;
    const linhas: string[][] = [];
    for (const l of r.linhas as unknown[]) {
      if (!Array.isArray(l) || l.length !== n) continue;
      linhas.push(
        manter.map((i) => {
          let v: unknown = l[i];
          const d = dicDe[i];
          if (d) v = Number.isInteger(v) && (v as number) >= 0 && (v as number) < d.length ? d[v as number] : "";
          return typeof v === "string" ? v.slice(0, 300) : typeof v === "number" ? String(v) : "";
        }),
      );
    }
    const arq = r.arquivo && typeof r.arquivo === "object" ? r.arquivo : {};
    const por = r.importadoPor && typeof r.importadoPor === "object" ? r.importadoPor : null;
    return this.ajustarDatas({
      formato: this.FORMATO,
      versao: this.VERSAO,
      arquivo: {
        nome: typeof arq.nome === "string" ? arq.nome.slice(0, 200) : "",
        tamanho: Number(arq.tamanho) || 0,
        modificadoEm: Number(arq.modificadoEm) || 0,
      },
      importadoEm: Number(r.importadoEm) || 0,
      importadoPor: por ? { id: String(por.id || "").slice(0, 40), nome: String(por.nome || "").slice(0, 60) } : null,
      regiao: String(r.regiao || "").slice(0, 20),
      versaoPainel: String(r.versaoPainel || "").slice(0, 10),
      ufs: Array.isArray(r.ufs) ? r.ufs.map((u: unknown) => String(u).slice(0, 5)) : [],
      dataRef: String(r.dataRef || "").slice(0, 20),
      totalArquivo: Number(r.totalArquivo) || 0,
      foraDaRegiao: Number(r.foraDaRegiao) || 0,
      colunas: manter.map((i) => colunas[i]),
      linhas,
      avisos: Array.isArray(r.avisos) ? r.avisos.map((a: unknown) => String(a).slice(0, 300)).slice(0, 20) : [],
    });
  }

  /**
   * Formato compacto para guardar/compartilhar: colunas com poucos valores diferentes
   * (status, cidade, U.N, janela...) viram um dicionário, e cada linha guarda só o índice.
   * validarRetrato() desfaz isso ao ler.
   */
  static compactar(r: Retrato): RetratoCompacto {
    const n = r.linhas.length;
    const dic: Record<string, string[]> = {};
    const indice = r.colunas.map((k, j) => {
      const valores = new Map<string, number>();
      for (const l of r.linhas) if (!valores.has(l[j])) valores.set(l[j], valores.size);
      if (valores.size > Math.max(50, n * 0.5)) return null; // quase tudo diferente: não compensa
      dic[k] = [...valores.keys()];
      return valores;
    });
    return {
      ...r,
      dic,
      linhas: r.linhas.map((l) => l.map((v, j) => (indice[j] ? indice[j]!.get(v) : v))),
    };
  }

  /** Chave de uma atividade numa linha do retrato: a WO; sem ela, contrato + O.S 1. */
  static chaveLinha(colunas: string[]): (l: string[]) => string {
    const iw = colunas.indexOf("wo"),
      ic = colunas.indexOf("ctr"),
      io = colunas.indexOf("os");
    return (l) => (iw >= 0 && l[iw]) || `${ic >= 0 ? l[ic] : ""}|${io >= 0 ? l[io] : ""}`;
  }

  /**
   * "Saiu da agenda" (v7.02): o TOA não guarda as atividades tiradas da agenda do dia (ex.:
   * reagendadas) — elas só somem do arquivo. Ao importar um arquivo MAIS NOVO do MESMO dia,
   * toda atividade do anterior que não veio no novo é levada para o novo com a coluna "saiu"
   * (hora em que sumiu). As que já tinham saído continuam (guardam a hora da 1ª vez); se a
   * atividade voltar para a agenda, vem no arquivo novo e deixa de ser levada.
   * A regra de contagem fica em QuebraService.expandir (aberta que saiu = quebra, como a
   * cancelada). Muda "novo" e devolve quantas atividades foram levadas.
   */
  static levarSaidas(anterior: Retrato | null | undefined, novo: Retrato | null | undefined): number {
    if (!anterior || !novo || !anterior.linhas || !anterior.linhas.length) return 0;
    if (!anterior.dataRef || anterior.dataRef !== novo.dataRef) return 0;
    if (!(Number(novo.arquivo.modificadoEm) > Number(anterior.arquivo.modificadoEm))) return 0;
    const chaveNova = this.chaveLinha(novo.colunas),
      chaveAnt = this.chaveLinha(anterior.colunas);
    const presentes = new Set(novo.linhas.map(chaveNova));
    if (!novo.colunas.includes("saiu")) {
      novo.colunas = [...novo.colunas, "saiu"];
      novo.linhas = novo.linhas.map((l) => [...l, ""]);
    }
    const de = novo.colunas.map((k) => anterior.colunas.indexOf(k));
    const iSaiu = novo.colunas.indexOf("saiu");
    const quando = String(novo.arquivo.modificadoEm);
    let n = 0;
    for (const l of anterior.linhas) {
      const k = chaveAnt(l);
      if (presentes.has(k)) continue;
      presentes.add(k); // a mesma atividade repetida no anterior entra uma vez só
      const nova = de.map((j) => (j >= 0 ? (l[j] ?? "") : ""));
      if (!nova[iSaiu]) nova[iSaiu] = quando;
      novo.linhas.push(nova);
      n++;
    }
    return n;
  }

  /** Qual retrato é mais novo: o arquivo do TOA mais recente; empate = importado por último. */
  static maisNovo<T extends Retrato>(a: T | null | undefined, b: T | null | undefined): T | null | undefined {
    if (!a) return b;
    if (!b) return a;
    if (a.arquivo.modificadoEm !== b.arquivo.modificadoEm) {
      return a.arquivo.modificadoEm > b.arquivo.modificadoEm ? a : b;
    }
    return a.importadoEm >= b.importadoEm ? a : b;
  }

  static assinatura(r: Retrato | null | undefined): string {
    return r ? `${r.arquivo.modificadoEm}|${r.importadoEm}|${r.linhas.length}` : "";
  }

  /** Nomes de técnico (login -> NOME) da última importação. Nunca vão para o retrato. */
  static ultimosNomes(): Record<string, string> {
    return this._ultimosNomes || {};
  }
}
