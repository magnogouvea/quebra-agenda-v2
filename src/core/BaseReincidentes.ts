// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/BaseReincidentes.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { BaseParceiros } from "./BaseParceiros";
import { CONFIG } from "./config";
import { Historico } from "./Historico";
/**
 * BaseReincidentes — contratos e endereços que já tiveram QUEBRA.
 *
 * Fonte: a planilha de histórico do TOA (ex.: reincidentes-toa.xlsx, várias datas)
 * e, se CONFIG.reincidentes.aprenderComOTOA, cada arquivo do TOA importado no dia.
 * Guarda só as QUEBRAS (uma por dia + contrato + O.S), sem nome de ninguém.
 *
 * Na tela, cada atividade do dia é conferida com as quebras de DIAS ANTERIORES:
 *  - contrato: o mesmo contrato já teve quebra;
 *  - endereço: o mesmo endereço + complemento já teve quebra com OUTRO contrato
 *    (o contrato muda, o endereço continua);
 *  - local (DESLIGADO por padrão, dá falso positivo): o mesmo endereço sem o
 *    complemento (prédio, shopping) teve quebras em outros contratos/salas
 *    (só se CONFIG.reincidentes.minimoLocal > 0).
 *
 * Formato guardado: { formato, versao, atualizadoEm, arquivo, importadoPor,
 *   eventos: { "<dia>|<contrato>|<O.S>":
 *     [dia, contrato, chaveEnd, chaveLocal, código, endereço, UF, U.N., canal, cidade] } }
 */
class BaseReincidentes {
  static get FORMATO() {
    return "quebra-agenda-reincidentes";
  }
  static get VERSAO() {
    return 3;
  }

  /** Regras (js/config.js -> reincidentes); sem a linha no config.js valem estes padrões. */
  static conf(cfg: Dicionario = CONFIG) {
    return {
      aprenderComOTOA: true, // cada arquivo do TOA importado soma as quebras do dia à base
      manterDias: 180, // quebras mais antigas que isso saem da base
      minimoContrato: 1, // quebras antes no MESMO contrato para avisar
      minimoEndereco: 1, // quebras antes no MESMO endereço + complemento (outro contrato)
      minimoLocal: 0, // 0 = desligado. Se > 0: avisa também pelo endereço SEM complemento (prédio, shopping)
      minimoDiasHistorico: 3, // arquivo com tantas datas diferentes = histórico (vai para a base)
      ...((cfg && cfg.reincidentes) || {}),
    };
  }

  /** Texto comparável: sem acento, maiúsculo, só letras/números separados por um espaço. */
  static normalizar(v: any) {
    return String(v ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, " ")
      .trim();
  }

  static chaveLocal(end: any) {
    return this.normalizar(end).slice(0, 200);
  }

  static chaveEndereco(end: any, compl: any) {
    const l = this.chaveLocal(end);
    return l ? `${l}|${this.normalizar(compl).slice(0, 120)}` : "";
  }

  /**
   * Quebras de uma lista de atividades já expandidas (QuebraService.expandir).
   * Conta a quebra mesmo que a visita tenha voltado depois (a quebra aconteceu).
   */
  static eventosDe(atividades: any) {
    const eventos: Dicionario = Object.create(null);
    for (const a of atividades) {
      if (!a.quebra) continue;
      const dia = Historico.diaIso(a.data);
      const ctr = BaseParceiros.chaveContrato(a.ctr);
      if (!dia || (!ctr && !a.end)) continue;
      const k = `${dia}|${ctr}|${a.os || a.id || ""}`;
      eventos[k] = [
        dia,
        ctr,
        this.chaveEndereco(a.end, a.compl),
        this.chaveLocal(a.end),
        String(a.cb || "").slice(0, 80),
        String(a.endCompleto || a.end || "").slice(0, 200),
        String(a.uf || "").toUpperCase().slice(0, 2),
        String(a.un || "").trim().slice(0, 120),
        String(a.canal || "").trim().slice(0, 150),
        String(a.cid || "").trim().slice(0, 120),
      ];
    }
    return eventos;
  }

  /** O arquivo é um histórico (várias datas) e não o arquivo do dia? */
  static ehHistorico(retrato: Dicionario, cfg: Dicionario = CONFIG) {
    const j = retrato.colunas.indexOf("data");
    if (j < 0) return false;
    const dias = new Set<any>();
    for (const l of retrato.linhas) {
      if (l[j]) dias.add(l[j]);
      if (dias.size >= this.conf(cfg).minimoDiasHistorico) return true;
    }
    return false;
  }

  static mesclar(a: Dicionario | null, b: Dicionario) {
    const out: Dicionario = Object.create(null);
    for (const fonte of [a?.eventos, b?.eventos]) if (fonte) Object.assign(out, fonte);
    return out;
  }

  static podar(eventos: any, dias: number, hoje = new Date()) {
    const limite = new Date(hoje.getTime() - dias * 86400000).toISOString().slice(0, 10);
    const out: Dicionario = Object.create(null);
    for (const [k, e] of Object.entries<any>(eventos)) if (e[0] >= limite) out[k] = e;
    return out;
  }

  static montar(eventos: any, extras: Dicionario = {}) {
    return {
      formato: this.FORMATO,
      versao: this.VERSAO,
      atualizadoEm: extras.atualizadoEm || Date.now(),
      arquivo: extras.arquivo || { nome: "", modificadoEm: 0 },
      importadoPor: extras.importadoPor || null,
      eventos,
    };
  }

  /** Confere uma base lida da pasta ou do navegador. Devolve a base limpa ou null. */
  static validar(b: Dicionario) {
    if (!b || typeof b !== "object" || b.formato !== this.FORMATO) return null;
    if (!b.eventos || typeof b.eventos !== "object" || Array.isArray(b.eventos)) return null;
    const eventos: Dicionario = Object.create(null);
    let n = 0;
    for (const [k, e] of Object.entries<any>(b.eventos)) {
      if (++n > 300000) break;
      if (!Array.isArray(e) || !/^\d{4}-\d{2}-\d{2}$/.test(String(e[0]))) continue;
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      eventos[String(k).slice(0, 120)] = [
        String(e[0]),
        String(e[1] ?? "").slice(0, 40),
        String(e[2] ?? "").slice(0, 330),
        String(e[3] ?? "").slice(0, 200),
        String(e[4] ?? "").slice(0, 80),
        String(e[5] ?? "").slice(0, 200),
        String(e[6] ?? "").toUpperCase().slice(0, 2),
        String(e[7] ?? "").trim().slice(0, 120),
        String(e[8] ?? "").trim().slice(0, 150),
        String(e[9] ?? "").trim().slice(0, 120),
      ];
    }
    const arq = b.arquivo && typeof b.arquivo === "object" ? b.arquivo : {};
    const por = b.importadoPor && typeof b.importadoPor === "object" ? b.importadoPor : null;
    return this.montar(eventos, {
      atualizadoEm: Number(b.atualizadoEm) || 0,
      arquivo: { nome: String(arq.nome || "").slice(0, 200), modificadoEm: Number(arq.modificadoEm) || 0 },
      importadoPor: por ? { id: String(por.id || "").slice(0, 40), nome: String(por.nome || "").slice(0, 60) } : null,
    });
  }

  static assinatura(b: Dicionario) {
    if (!b) return "";
    const ks = Object.keys(b.eventos);
    let soma = 0;
    for (const k of ks) for (let i = 0; i < k.length; i += 7) soma = (soma * 31 + k.charCodeAt(i)) % 1e12;
    return `${ks.length}|${soma}`;
  }

  static tamanho(b: Dicionario | null) {
    return b ? Object.keys(b.eventos).length : 0;
  }

  /** Índices para a consulta: contrato / endereço / local -> quebras. */
  static indexar(b: Dicionario) {
    const porCtr = new Map<any, any>();
    const porEnd = new Map<any, any>();
    const porLocal = new Map<any, any>();
    const add = (m: Map<any, any>, k: any, e: any) => {
      if (!k) return;
      let l = m.get(k);
      if (!l) m.set(k, (l = []));
      l.push(e);
    };
    if (b) {
      for (const e of Object.values<any>(b.eventos)) {
        add(porCtr, e[1], e);
        add(porEnd, e[2], e);
        add(porLocal, e[3], e);
      }
    }
    return { porCtr, porEnd, porLocal };
  }

  /**
   * Marca a.reinc nas atividades (só quebras de dias ANTERIORES ao dia da atividade).
   * a.reinc = { ctr: [quebras], end: [quebras], endContratos, local: [quebras], localContratos, ultima }
   */
  static marcar(atividades: any[], indice: any, cfg: Dicionario = CONFIG) {
    const conf = this.conf(cfg);
    for (const a of atividades) {
      delete a.reinc;
      if (!indice) continue;
      const dia = Historico.diaIso(a.data);
      if (!dia) continue;
      const ctr = BaseParceiros.chaveContrato(a.ctr);
      const kEnd = this.chaveEndereco(a.end, a.compl);
      const kLocal = this.chaveLocal(a.end);
      const antes = (l: any) => (l || []).filter((e: any[]) => e[0] < dia);
      const doCtr = ctr ? antes(indice.porCtr.get(ctr)) : [];
      const doEnd = kEnd ? antes(indice.porEnd.get(kEnd)).filter((e: string[]) => e[1] !== ctr) : [];
      let doLocal = kLocal ? antes(indice.porLocal.get(kLocal)).filter((e: string[]) => e[1] !== ctr && e[2] !== kEnd) : [];
      if (!conf.minimoLocal || doLocal.length < conf.minimoLocal) doLocal = [];
      if (doCtr.length < (conf.minimoContrato || 1) && doEnd.length < (conf.minimoEndereco || 1) && !doLocal.length) continue;
      const todas = [...doCtr, ...doEnd, ...doLocal];
      const ultima = todas.reduce((x, y) => (y[0] > x[0] ? y : x));
      a.reinc = {
        ctr: doCtr.length >= (conf.minimoContrato || 1) ? doCtr : [],
        end: doEnd.length >= (conf.minimoEndereco || 1) ? doEnd : [],
        endContratos: new Set(doEnd.map((e: any[]) => e[1])).size,
        local: doLocal,
        localContratos: new Set(doLocal.map((e: any[]) => e[1])).size,
        ultima: { dia: ultima[0], cod: ultima[4], ctr: ultima[1] },
      };
    }
    return atividades;
  }

  /** Resumo + última quebra: "contrato com 1 quebra antes · última 12/11 · 106 - CLIENTE AUSENTE" */
  static resumoCompleto(r: any) {
    if (!r) return "";
    const todas = this.quebrasAnteriores(r);
    const MAX = 10;
    const lista = todas
      .slice(0, MAX)
      .map((q) => `${this._dm(q.dia)}${q.cod ? ` ${q.cod}` : ""}${q.origem !== "contrato" ? ` (${q.origem}${q.ctr ? ` · contrato ${q.ctr}` : ""})` : ""}`)
      .join("; ");
    return `${this.resumo(r)}${lista ? ` · quebras: ${lista}` : ""}${todas.length > MAX ? `; +${todas.length - MAX}` : ""}`;
  }

  static _dm(iso: any) {
    const [, m, d] = String(iso || "").split("-");
    return m ? `${d}/${m}` : "";
  }

  /**
   * TODAS as quebras anteriores do reincidente, da mais nova para a mais antiga:
   * [{ dia, cod, ctr, origem: "contrato" | "endereço" | "mesmo local" }]
   */
  static quebrasAnteriores(r: Dicionario) {
    if (!r) return [];
    const out: { dia: any; ctr: any; cod: any; origem: any; }[] = [];
    const juntar = (lista: any, origem: string) => {
      for (const e of lista || []) out.push({ dia: e[0], ctr: e[1], cod: e[4] || "", origem });
    };
    juntar(r.ctr, "contrato");
    juntar(r.end, "endereço");
    juntar(r.local, "mesmo local");
    return out.sort((a, b) => (a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : 0));
  }

  /** UFs de uma regional (sigla em CONFIG.regionais). Vazio = sem UF fixa (ex.: capital SP). */
  static ufsDaRegional(sigla: any, cfg: Dicionario = CONFIG) {
    const r = (((cfg && cfg.regionais) || {}) as Dicionario)[sigla];
    return new Set((r && r.ufs) || []);
  }

  /**
   * Ranking dos CRÔNICOS: contratos (ou endereços) com mais quebras na base,
   * do que mais quebra para o que menos quebra. Sobre toda a base (todos os dias).
   * por: "contrato" (agrupa por contrato) | "endereco" (agrupa por endereço + complemento).
   * opcoes.regional: sigla da regional (padrão CONFIG.regiao) — conta só as quebras
   *   dessa regional (pela UF guardada na quebra). null = todas as regionais.
   * opcoes.parceiros: base de parceiros atual, usada apenas para completar o canal
   *   pelo contrato quando o evento histórico ainda não o guardava.
   * Devolve [{ chave, quebras, primeiro, ultimo, contratos, endereco,
   *   cidades: [...], canais: [...], codigos: [[cod, n], ...] }],
   *   com .deOutrasRegionais e .semRegional (quebras que ficaram de fora do filtro).
   */
  static ranking(base: Dicionario, por = "contrato", limite = 300, opcoes: Dicionario = {}) {
    const regional = opcoes.regional === undefined ? (typeof CONFIG !== "undefined" && CONFIG.regiao) : opcoes.regional;
    const ufs = regional ? this.ufsDaRegional(regional) : null;
    const filtra = !!(ufs && ufs.size); // só filtra quando a regional tem UF fixa
    let deOutras = 0;
    let semReg = 0;
    const mapa = new Map<any, any>();
    const parceiros = opcoes.parceiros || null;
    const canalDoContrato = (contrato: any) => {
      if (!parceiros || !contrato || typeof BaseParceiros === "undefined") return "";
      const d = BaseParceiros.dados(parceiros, contrato);
      return d && d.achou ? String(d.canal || "").trim() : "";
    };
    const eventos = base && base.eventos ? base.eventos : null;
    if (eventos) {
      for (const e of Object.values<any>(eventos)) {
        if (filtra) {
          const uf = String(e[6] || "").toUpperCase();
          if (!uf) {
            semReg++;
            continue;
          }
          if (!ufs.has(uf)) {
            deOutras++;
            continue;
          }
        }
        const k = por === "endereco" ? e[2] : e[1];
        if (!k) continue;
        let g = mapa.get(k);
        if (!g)
          mapa.set(
            k,
            (g = {
              chave: k,
              quebras: 0,
              primeiro: e[0],
              ultimo: e[0],
              codigos: Object.create(null),
              contratos: new Set<any>(),
              endereco: "",
              cidades: new Set<any>(),
              canais: new Set<any>(),
            }),
          );
        g.quebras++;
        if (e[0] < g.primeiro) g.primeiro = e[0];
        if (e[0] >= g.ultimo) {
          g.ultimo = e[0];
          if (e[5]) g.endereco = e[5]; // endereço da quebra mais recente
        }
        if (e[1]) g.contratos.add(e[1]);
        const cidade = String(e[9] || "").trim();
        if (cidade) g.cidades.add(cidade);
        // A base de parceiros atual é a fonte preferencial. O valor guardado no
        // evento serve de fallback quando a base não está disponível neste acesso.
        const canal = canalDoContrato(e[1]) || String(e[8] || "").trim();
        if (canal) g.canais.add(canal);
        const cod = String(e[4] || "").trim();
        if (cod) g.codigos[cod] = (g.codigos[cod] || 0) + 1;
      }
    }
    const lista = [...mapa.values()].map((g) => ({
      chave: g.chave,
      quebras: g.quebras,
      primeiro: g.primeiro,
      ultimo: g.ultimo,
      contratos: g.contratos.size,
      endereco: g.endereco,
      cidades: [...g.cidades].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })),
      canais: [...g.canais].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })),
      codigos: Object.entries<any>(g.codigos).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "pt-BR", { numeric: true })),
    }));
    lista.sort((a, b) => b.quebras - a.quebras || (a.ultimo < b.ultimo ? 1 : a.ultimo > b.ultimo ? -1 : 0));
    const out: Dicionario = limite ? lista.slice(0, limite) : lista;
    out.deOutrasRegionais = deOutras;
    out.semRegional = semReg;
    return out;
  }

  /** Texto curto para a tela: "contrato: 2 quebras · endereço: 3 quebras em 2 contratos". */
  static resumo(r: Dicionario) {
    if (!r) return "";
    const p = [];
    if (r.ctr.length) p.push(`contrato com ${r.ctr.length} quebra${r.ctr.length > 1 ? "s" : ""} antes`);
    if (r.end.length)
      p.push(`endereço com ${r.end.length} quebra${r.end.length > 1 ? "s" : ""} em ${r.endContratos} outro${r.endContratos > 1 ? "s" : ""} contrato${r.endContratos > 1 ? "s" : ""}`);
    if (r.local.length) p.push(`mesmo prédio/local: ${r.local.length} quebras em ${r.localContratos} contratos`);
    return p.join(" · ");
  }
}

export { BaseReincidentes };
