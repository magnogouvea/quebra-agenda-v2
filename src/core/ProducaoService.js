// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v6.87 (js/services/ProducaoService.js).
// Não edite à mão: mude no Farol e rode o script de novo.
/* eslint-disable */
// @ts-nocheck
import { CODIGOS_TECNICOS } from "./codigos-tecnicos.js";
import { CONFIG } from "./config.js";
import { QuebraService } from "./QuebraService.js";
/**
 * ProducaoService — cálculos puros da página Produção RBS.
 *
 * A página usa o mesmo retrato e as mesmas regras de conclusão/quebra do Painel.
 * As colunas de cidade são definidas pelo prefixo de "Recurso Pai"
 * (ex.: SAL-ESTRATEGIC), não pelo parceiro da base de contratos.
 * A classificação por responsabilidade reutiliza CODIGOS_TECNICOS: COMERCIAL e
 * CANCELAMENTO viram Comercial; MDU, IMPLANTACAO, REDES e INSTALACAO viram
 * Área Técnica. Exceções confirmadas ficam em CONFIG.producao; o restante é Outros.
 */
class ProducaoService {
  static conf(cfg = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    const padrao = {
      segmentoInicial: "PME+CONSUMO",
      regional: cfg.regiao || "RBS",
      ufBahia: "BA",
      ufSergipe: "SE",
      cidadesCapital: ["SALVADOR"],
      rotuloCapital: "SAL",
      rotuloSergipe: "AJU",
      campoRecursoPai: "un",
      cidadesInteriorOrdem: [],
      produtividade: { verdeAPartir: 80, amareloAPartir: 64 },
      canais: [],
      responsabilidadePorCodigo: {},
    };
    const recebido = (cfg && cfg.producao) || {};
    const cidadesInteriorOrdem = Array.isArray(recebido.cidadesInteriorOrdem)
      ? recebido.cidadesInteriorOrdem
      : padrao.cidadesInteriorOrdem;
    return {
      ...padrao,
      ...recebido,
      produtividade: { ...padrao.produtividade, ...(recebido.produtividade || {}) },
      canais: Array.isArray(recebido.canais) ? recebido.canais : padrao.canais,
      cidadesInteriorOrdem,
    };
  }

  static normalizar(v) {
    return String(v ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  static codigoDe(cb) {
    const m = /^\s*([A-Z]{2,}|\d+)/i.exec(String(cb || ""));
    return m ? (/^\d+$/.test(m[1]) ? String(Number(m[1])) : m[1].toUpperCase()) : "SEM";
  }

  static descricaoDe(cb) {
    const texto = String(cb || "").replace(/\s+/g, " ").trim();
    if (!texto) return "Sem código de baixa";
    const semCodigo = texto.replace(/^\s*(?:[A-Z]{2,}|\d+)\s*[-–:]?\s*/i, "").trim();
    return semCodigo || texto;
  }

  /** Categoria exibida no primeiro bloco. Uma atividade entra em uma única categoria. */
  static categoria(a) {
    if (a.quebra) return "liberada";
    if (a.concl) return "finalizada";
    const st = this.normalizar(a.st);
    if (st === "CANCELADO") return "cancelada";
    if (st === "INICIADO" || st === "EM ROTA") return "campo";
    if (st === "PENDENTE") return "pendente";
    return "fora";
  }

  static metricas(lista) {
    const n = { finalizadas: 0, liberadas: 0, canceladas: 0, campo: 0, pendentes: 0, fora: 0 };
    for (const a of lista || []) {
      const c = this.categoria(a);
      if (c === "finalizada") n.finalizadas++;
      else if (c === "liberada") n.liberadas++;
      else if (c === "cancelada") n.canceladas++;
      else if (c === "campo") n.campo++;
      else if (c === "pendente") n.pendentes++;
      else n.fora++;
    }
    n.rota = n.finalizadas + n.liberadas + n.canceladas + n.campo + n.pendentes;
    n.previsao = n.finalizadas + n.campo + n.pendentes;
    n.produtividade = n.rota ? (n.previsao * 100) / n.rota : null;
    const concluidas = n.finalizadas + n.liberadas;
    n.qb = concluidas ? (n.liberadas * 100) / concluidas : null;
    return n;
  }

  /** Recurso Pai "SAL-ESTRATEGIC" / "sal - estrategic" -> "SAL". Sem hífen, não inventa cidade. */
  static prefixoCidade(a, conf) {
    const campo = conf.campoRecursoPai || "un";
    const nome = this.normalizar(a && a[campo]);
    const m = /^([A-Z0-9]+)\s*[-–—]/.exec(nome);
    return m ? m[1] : "";
  }

  static cidadesInterior(lista, conf) {
    const configuradas = conf.cidadesInteriorOrdem || [];
    const ordem = new Map(configuradas.map((u, i) => [this.normalizar(u), i]));
    const porChave = new Map();
    const capital = this.normalizar(conf.rotuloCapital);
    const sergipe = this.normalizar(conf.rotuloSergipe);
    for (const a of lista || []) {
      const chave = this.prefixoCidade(a, conf);
      if (!chave || chave === capital || chave === sergipe) continue;
      if (!ordem.has(chave) || porChave.has(chave)) continue;
      porChave.set(chave, String(configuradas[ordem.get(chave)] || chave).trim() || chave);
    }
    return [...porChave.entries()]
      .sort((a, b) => {
        const ia = ordem.has(a[0]) ? ordem.get(a[0]) : Number.MAX_SAFE_INTEGER;
        const ib = ordem.has(b[0]) ? ordem.get(b[0]) : Number.MAX_SAFE_INTEGER;
        return ia - ib || a[1].localeCompare(b[1], "pt-BR", { numeric: true });
      })
      .map(([chave, rotulo]) => ({ chave, rotulo }));
  }

  /** Prefixos presentes no escopo RBS que não pertencem a BA CAP, BA INT ou SE. */
  static cidadesSemGrupo(lista, conf) {
    const mapeadas = new Set((conf.cidadesInteriorOrdem || []).map((u) => this.normalizar(u)).filter(Boolean));
    mapeadas.add(this.normalizar(conf.rotuloCapital));
    mapeadas.add(this.normalizar(conf.rotuloSergipe));
    const extras = new Map();
    for (const a of lista || []) {
      const chave = this.prefixoCidade(a, conf);
      if (chave && !mapeadas.has(chave) && !extras.has(chave)) extras.set(chave, chave);
    }
    return [...extras.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], "pt-BR", { numeric: true }))
      .map(([chave, rotulo]) => ({ chave, rotulo }));
  }

  static colunas(lista, cfg = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    const conf = this.conf(cfg);
    const prefixoCapital = this.normalizar(conf.rotuloCapital);
    const prefixoSergipe = this.normalizar(conf.rotuloSergipe);
    const cidadesInterior = this.cidadesInterior(lista, conf);
    const cidadesSemGrupo = this.cidadesSemGrupo(lista, conf);
    const prefixosInterior = new Set(cidadesInterior.map((c) => c.chave));
    const prefixoDe = (a) => this.prefixoCidade(a, conf);
    const prefixosPresentes = new Set((lista || []).map(prefixoDe).filter(Boolean));
    const colunas = [{ id: "rbs", rotulo: conf.regional, grupo: "regional", filtrar: () => true }];
    if (prefixosPresentes.has(prefixoCapital)) {
      colunas.push({ id: "sal", rotulo: conf.rotuloCapital, grupo: "capital", filtrar: (a) => prefixoDe(a) === prefixoCapital });
    }
    colunas.push({ id: "ba-cap", rotulo: "BA CAP", grupo: "capital", destaque: true, filtrar: (a) => prefixoDe(a) === prefixoCapital });
    for (const u of cidadesInterior) {
      colunas.push({
        id: `cidade-${u.chave}`,
        rotulo: u.rotulo,
        grupo: "interior",
        filtrar: (a) => prefixoDe(a) === u.chave,
      });
    }
    colunas.push({ id: "ba-int", rotulo: "BA INT", grupo: "interior", destaque: true, filtrar: (a) => prefixosInterior.has(prefixoDe(a)) });
    if (prefixosPresentes.has(prefixoSergipe)) {
      colunas.push({ id: "aju", rotulo: conf.rotuloSergipe, grupo: "sergipe", filtrar: (a) => prefixoDe(a) === prefixoSergipe });
    }
    colunas.push({ id: "se", rotulo: "SE", grupo: "sergipe", destaque: true, filtrar: (a) => prefixoDe(a) === prefixoSergipe });
    for (const cidade of cidadesSemGrupo) {
      colunas.push({
        id: `cidade-sem-grupo-${cidade.chave}`,
        rotulo: cidade.rotulo,
        grupo: "sem-grupo",
        filtrar: (a) => prefixoDe(a) === cidade.chave,
      });
    }
    return colunas;
  }

  static aplicarSegmento(lista, segmento, cfg = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    const base = (lista || []).filter((a) => !a.repetida && a.regional === this.conf(cfg).regional);
    if (!segmento || segmento === "TODOS") return base;
    const regra = typeof QuebraService !== "undefined" ? QuebraService.segmento(segmento, cfg) : null;
    return regra ? QuebraService.aplicarSegmento(base, regra, { porOS: false }) : base;
  }

  static canalDe(a) {
    return String(a.canal || "").trim() || "Não informado";
  }

  static canais(lista, conf) {
    const configurados = [];
    const vistos = new Set();
    for (const item of conf.canais || []) {
      const obj = typeof item === "string" ? { rotulo: item } : item || {};
      const rotulo = String(obj.rotulo || "").trim();
      if (!rotulo) continue;
      const valores = (obj.valores || [rotulo]).map((v) => this.normalizar(v));
      valores.forEach((v) => vistos.add(v));
      configurados.push({ rotulo, valores, grupo: obj.grupo || "principal" });
    }
    const extras = new Map();
    for (const a of lista || []) {
      const rotulo = this.canalDe(a);
      const chave = this.normalizar(rotulo);
      if (!vistos.has(chave) && !extras.has(chave)) extras.set(chave, rotulo);
    }
    return [
      ...configurados,
      ...[...extras.entries()]
        .sort((a, b) => a[1].localeCompare(b[1], "pt-BR"))
        .map(([chave, rotulo]) => ({ rotulo, valores: [chave], grupo: "outros" })),
    ];
  }

  static responsabilidade(cb, cfg = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    const codigo = this.codigoDe(cb);

    // Exceções confirmadas têm precedência sobre a tabela central. O 106 permanece
    // Comercial mesmo sem constar atualmente em CODIGOS_TECNICOS.
    const mapa = this.conf(cfg).responsabilidadePorCodigo || {};
    const excecao = this.normalizar(mapa[codigo] || mapa[String(cb || "")] || "");
    if (excecao === "TECNICA" || excecao === "TECNICO" || excecao === "AREA TECNICA") return "tecnica";
    if (excecao === "COMERCIAL") return "comercial";
    if (excecao === "OUTROS") return "outros";

    const tabela = typeof CODIGOS_TECNICOS !== "undefined" && CODIGOS_TECNICOS ? CODIGOS_TECNICOS : {};
    const valorTabela = tabela[codigo];
    const equipes = (Array.isArray(valorTabela) ? valorTabela : valorTabela ? [valorTabela] : []).map((equipe) => this.normalizar(equipe));

    // Se um código tiver equipes de grupos diferentes, Comercial tem precedência:
    // basta existir COMERCIAL/CANCELAMENTO para que toda a quebra seja comercial.
    if (equipes.some((equipe) => equipe === "COMERCIAL" || equipe === "CANCELAMENTO")) return "comercial";
    if (equipes.some((equipe) => ["MDU", "IMPLANTACAO", "REDES", "INSTALACAO"].includes(equipe))) return "tecnica";
    return "outros";
  }

  static montar(lista, segmento, cfg = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    const conf = this.conf(cfg);
    const atividades = this.aplicarSegmento(lista, segmento, cfg);
    const colunas = this.colunas(atividades, cfg);
    const porColuna = colunas.map((c) => {
      const itens = atividades.filter(c.filtrar);
      return { ...c, itens, numeros: this.metricas(itens) };
    });

    const canais = this.canais(atividades, conf).map((canal) => ({
      ...canal,
      celulas: porColuna.map((c) => {
        const itens = c.itens.filter((a) => canal.valores.includes(this.normalizar(this.canalDe(a))));
        return this.metricas(itens);
      }),
    }));

    const responsabilidades = ["tecnica", "comercial", "outros"].map((id) => ({
      id,
      celulas: porColuna.map((c) => {
        const quebras = c.itens.filter((a) => a.quebra);
        const qtd = quebras.filter((a) => this.responsabilidade(a.cb, cfg) === id).length;
        return { qtd, pct: quebras.length ? (qtd * 100) / quebras.length : null };
      }),
    }));

    const global = new Map();
    for (const a of atividades.filter((x) => x.quebra)) {
      const codigo = this.codigoDe(a.cb);
      const atual = global.get(codigo) || { codigo, descricao: this.descricaoDe(a.cb), total: 0, responsabilidade: this.responsabilidade(a.cb, cfg) };
      atual.total++;
      if (atual.descricao === "Sem código de baixa" && a.cb) atual.descricao = this.descricaoDe(a.cb);
      global.set(codigo, atual);
    }
    const quebras = [...global.values()]
      .sort((a, b) => b.total - a.total || a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }))
      .map((linha) => ({
        ...linha,
        celulas: porColuna.map((c) => c.itens.filter((a) => a.quebra && this.codigoDe(a.cb) === linha.codigo).length),
      }));

    const statusFora = {};
    for (const a of atividades) {
      if (this.categoria(a) !== "fora") continue;
      const st = String(a.st || "(sem status)");
      statusFora[st] = (statusFora[st] || 0) + 1;
    }

    const semPrefixoCidade = atividades.filter((a) => !this.prefixoCidade(a, conf)).length;
    const prefixosSemGrupo = this.cidadesSemGrupo(atividades, conf).map((c) => c.rotulo);

    return { atividades, colunas: porColuna, canais, responsabilidades, quebras, statusFora, semPrefixoCidade, prefixosSemGrupo };
  }

  static classeQb(v) {
    if (v === null || v === undefined) return "sem-dado";
    return v <= 20 ? "bom" : v <= 27 ? "atencao" : "critico";
  }

  static classeProdutividade(v, cfg = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    if (v === null || v === undefined) return "sem-dado";
    const p = this.conf(cfg).produtividade;
    return v >= p.verdeAPartir ? "bom" : v >= p.amareloAPartir ? "atencao" : "critico";
  }
}

export { ProducaoService };
