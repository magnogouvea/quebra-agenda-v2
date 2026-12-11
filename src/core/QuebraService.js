import { CONFIG } from './config.js';
import { agruparPor } from './utils.js';
import { BaseParceiros } from './BaseParceiros.js';
import { ToaLeitor } from './ToaLeitor.js';

/**
 * QuebraService — regras de quebra, segmentos, filtros e agrupamentos.
 * Só funções puras (sem tela), para ficar fácil de conferir e testar.
 */
export class QuebraService {
  // Status do TOA na ordem em que aparecem nos cartões
  static get STATUS() {
    return [
      { id: "pendente", rotulo: "Pendentes", curto: "PENDENTE", icone: "fa-hourglass-half", cor: "#e07800" },
      { id: "em rota", rotulo: "Em rota", curto: "EM ROTA", icone: "fa-route", cor: "#7a3fb0" },
      { id: "iniciado", rotulo: "Iniciadas", curto: "INICIADO", icone: "fa-play", cor: "#1c5fb8" },
      { id: "concluído", rotulo: "Concluídas", curto: "CONCLUÍDO", icone: "fa-check", cor: "#146b35" },
      { id: "não concluído", rotulo: "Não concluídas", curto: "NÃO CONCLUÍDO", icone: "fa-ban", cor: "#66737c" },
      { id: "suspenso", rotulo: "Suspensas", curto: "SUSPENSO", icone: "fa-pause", cor: "#d14d8a" },
      { id: "cancelado", rotulo: "Canceladas", curto: "CANCELADO", icone: "fa-xmark", cor: "#9aa3a8" },
    ];
  }

  static infoStatus(st) {
    return (
      this.STATUS.find((s) => s.id === st) || {
        id: st,
        rotulo: st || "(sem status)",
        curto: (st || "SEM STATUS").toUpperCase(),
        icone: "fa-circle",
        cor: "#9aa3a8",
      }
    );
  }

  /**
   * Retrato (colunas + linhas) -> lista de atividades prontas para o painel.
   * parceiros: base de parceiros (BaseParceiros) para o "PROCV" pelo contrato, ou null.
   */
  static expandir(retrato, cfg = CONFIG, parceiros = null) {
    const contratos = parceiros ? parceiros.contratos : null;
    const cols = retrato.colunas;
    const concluido = new Set(cfg.statusConcluido.map((s) => s.toLowerCase()));
    const quebraOs = new Set(cfg.statusOsQuebra.map((s) => s.toLowerCase()));
    // Chave da cidade sem acento, para "ILHÉUS" e "ILHEUS" darem no mesmo
    const semAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
    const subcl = Object.fromEntries(Object.entries(cfg.subclusterPorCidade || {}).map(([c, s]) => [semAcento(c), s]));
    // codigosTos (O.S 1–10) só é usado por segmentos com qualquerTipoOS (ex.: aba BL).
    // Se nenhum segmento precisa, não vale pagar 10 regex por atividade em cada carga.
    const precisaCodigosTos = (cfg.segmentos || []).some((s) => s.qualquerTipoOS);
    return retrato.linhas.map((l, i) => {
      const a = { _i: i };
      cols.forEach((k, j) => (a[k] = l[j]));
      for (const k of ToaLeitor.COLUNAS) if (a[k.k] === undefined) a[k.k] = "";
      const m = /^\s*(\d+)/.exec(a.tos);
      a.codTos = m ? Number(m[1]) : null;
      // Todos os tipos de tarefa da atividade (O.S 1–10). Montado só quando algum
      // segmento usa qualquerTipoOS (ex.: aba BL); os demais usam apenas codTos (O.S 1).
      if (precisaCodigosTos)
        a.codigosTos = ["tos", "tos2", "tos3", "tos4", "tos5", "tos6", "tos7", "tos8", "tos9", "tos10"]
          .map((k) => /^\s*(\d+)/.exec(a[k]))
          .filter(Boolean)
          .map((x) => Number(x[1]));
      // Regra: com código de baixa, a atividade já foi feita -> conta como concluída
      a.stToa = a.st; // status como veio do TOA
      a.concluidoPeloCodigo = false;
      if (cfg.concluirComCodigoBaixa && a.cb && !concluido.has(a.st)) {
        a.st = cfg.statusConcluido[0];
        a.concluidoPeloCodigo = true;
      }
      a.concl = concluido.has(a.st);
      a.quebra = a.concl && quebraOs.has(String(a.stos).toLowerCase());
      // Atividade que entrou no TOA SEM janela sai da conta: a concluída sem janela não
      // conta como conectada (ativado) NEM como quebra (insucesso), logo não afeta o
      // QB% nem o % conectados. (config.js: semJanelaForaDaConta: false desliga)
      a.semJanela = !String(a.janela || "").trim();
      a.foraDaConta = false;
      if (a.concl && a.semJanela && cfg.semJanelaForaDaConta !== false && cfg.quebraSemJanelaForaDaConta !== false) {
        a.quebra = false;
        a.concl = false;
        a.foraDaConta = true;
      }
      a.endCompleto = this.juntarEndereco(a.end, a.compl);
      a.regional = this.regionalDe(a.uf, a.cid, cfg, semAcento);
      // PROCV pelo contrato na base de parceiros
      const p = contratos && a.ctr ? BaseParceiros.dados(parceiros, a.ctr) : null;
      a.parceiro = p ? p.parceiro : ""; // nome da agenda, nome pelo CNPJ, ou o CNPJ
      a.subgrupo = p ? p.subgrupo : "";
      a.canal = p ? p.canal : ""; // canal de venda (NM_CANAL_VENDA; sem ele, o grupo)
      a.temParceiro = !!(p && p.achou);
      a.subcluster = subcl[semAcento(a.cid)] || "";
      a.janela = a.janela || "";
      return a;
    });
  }

  /**
   * Endereço + complemento (coluna AT do TOA), como no BI:
   * "R HUMBERTO COSTA, 99999 - BARRA DO JACUIPE" + ",CASA 4"
   *   -> "R HUMBERTO COSTA, 99999 - BARRA DO JACUIPE,CASA 4"
   */
  static juntarEndereco(end, compl) {
    const e = String(end || "").trim();
    const c = String(compl || "").replace(/\s+/g, " ").trim();
    if (!c.replace(/[,\s.-]/g, "")) return e; // complemento vazio ou só vírgula
    if (!e) return c.replace(/^,\s*/, "");
    return c.startsWith(",") ? e + c : `${e}, ${c}`;
  }

  /**
   * Identidade de uma O.S: o número da O.S NÃO é único entre regionais
   * (a mesma numeração aparece em BA e em MG), então junta com o contrato e a UF.
   */
  static chaveOs(a) {
    return `${a.os}|${a.ctr}|${a.uf}`;
  }

  /**
   * Marca (a.repetida = true) as linhas "suspenso" cuja O.S voltou para a fila como
   * nova atividade (mesmo "Número da O.S 1"). Se a O.S só tem linhas suspensas,
   * fica uma delas. Devolve a lista com a marcação.
   */
  static marcarSuspensasReabertas(lista, cfg = CONFIG) {
    if (!cfg.ignorarSuspensaReaberta) return lista;
    const porOs = agruparPor(
      lista.filter((a) => a.os),
      (a) => this.chaveOs(a),
    );
    for (const grupo of porOs.values()) {
      if (grupo.length < 2) continue;
      const suspensas = grupo.filter((a) => a.st === "suspenso");
      if (!suspensas.length) continue;
      const temOutra = suspensas.length < grupo.length;
      // sobra uma suspensa só quando a O.S não tem nenhuma outra atividade
      suspensas.forEach((a, i) => {
        if (temOutra || i > 0) a.repetida = true;
      });
    }
    return lista;
  }

  // "10:18" -> 618 (minutos); sem horário, usa o começo da janela ("15 - 18" -> 900)
  static minutosDe(a) {
    const m = /^(\d{1,2}):(\d{2})/.exec(a.ini || "") || /^(\d{1,2}):(\d{2})/.exec(a.janelaHora || "");
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    const j = this.inicioJanela(a.janela);
    return j === 99 ? null : j * 60;
  }

  /**
   * Identidade de uma VISITA para a reversão: o mesmo serviço do mesmo cliente.
   * A visita reagendada pode voltar com OUTRA O.S (e outra WO), então a chave é
   * contrato + tipo de O.S + UF. Sem contrato ou tipo, usa a própria O.S.
   */
  static chaveVisita(a) {
    return a.ctr && a.codTos !== null ? `${a.ctr}|${a.codTos}|${a.uf}` : a.os ? this.chaveOs(a) : "";
  }

  /**
   * REVERSÃO: a visita teve QUEBRA e voltou para a agenda mais tarde no dia (mesmo
   * contrato e mesmo tipo de O.S, com a mesma O.S ou uma nova).
   *  - A partir da volta, quem conta é a VOLTA (a mais recente): a quebra sai da conta
   *    (a.repetida = true, a.reagendada = true) e a visita aparece com o status da volta
   *    (pendente, em rota...). Não soma no total: o contador fica o mesmo.
   *  - a.revertida = true SÓ quando a volta é CONECTADA com código de reversão
   *    (cfg.codigosReversao, ex.: 409 - SERVICO CONCLUIDO). Ela vira a que conta.
   *  - a.quebraAntes = a quebra original (na volta), para os detalhes.
   *  - Volta CANCELADA não tira a quebra: a quebra continua e mostra a.voltou.
   * Rodar depois de marcarSuspensasReabertas.
   */
  static ehConectadoReversao(a, cfg = CONFIG) {
    if (!a.concl || a.quebra) return false;
    const cods = cfg.codigosReversao ?? ["409"]; // sem a linha no config.js: 409
    if (!cods.length) return true;
    const cod = String(a.cb || "").trim();
    return cods.some((c) => cod === String(c) || cod.startsWith(String(c) + " ") || cod.startsWith(String(c) + "-"));
  }

  static marcarReversoes(lista, cfg = CONFIG) {
    if (!cfg.contarReversoes) return lista;
    const porVisita = agruparPor(
      lista.filter((a) => !a.repetida && this.chaveVisita(a)),
      (a) => this.chaveVisita(a),
    );
    const t = (a, padrao) => this.minutosDe(a) ?? padrao;
    for (const grupo of porVisita.values()) {
      if (grupo.length < 2) continue;
      const quebras = grupo.filter((a) => a.quebra);
      if (!quebras.length) continue;
      // a primeira quebra do dia; o que vier depois dela é a volta
      const base = quebras.reduce((x, y) => (t(y, 9999) < t(x, 9999) ? y : x));
      const tBase = this.minutosDe(base);
      if (tBase === null) continue;
      const depois = grupo.filter((a) => a !== base && t(a, -1) > tBase);
      if (!depois.length) continue;
      const maisRecente = (l) => l.reduce((x, y) => (t(y, 0) > t(x, 0) ? y : x));
      const validas = depois.filter((a) => a.st !== "cancelado");
      if (!validas.length) {
        // só voltou cancelada: a quebra continua valendo
        base.voltou = maisRecente(depois);
        for (const a of depois) {
          a.repetida = true;
          a.retorno = true;
        }
        continue;
      }
      const conectada = validas.find((a) => this.ehConectadoReversao(a, cfg));
      const atual = conectada || maisRecente(validas);
      atual.quebraAntes = base;
      atual.revertida = !!conectada;
      base.repetida = true;
      base.reagendada = true;
      for (const a of depois) {
        if (a === atual) continue;
        a.repetida = true;
        a.retorno = true;
      }
    }
    return lista;
  }

  /** UF (+ cidade, para SP) -> sigla da regional (CONFIG.regionais / regionalSP). */
  static regionalDe(uf, cidade, cfg = CONFIG, semAcento = (x) => String(x || "").toUpperCase()) {
    const sp = cfg.regionalSP;
    if (sp && uf === sp.uf) {
      const cid = semAcento(cidade);
      return (sp.cidadesCapital || []).some((c) => semAcento(c) === cid) ? sp.capital : sp.demais;
    }
    if (!this._regPorUf || this._regPorUfCfg !== cfg) {
      this._regPorUf = {};
      this._regPorUfCfg = cfg;
      for (const [sigla, r] of Object.entries(cfg.regionais || {})) for (const u of r.ufs || []) this._regPorUf[u] = sigla;
    }
    return this._regPorUf[uf] || "";
  }

  static segmento(id, cfg = CONFIG) {
    if (id === "PME+CONSUMO") {
      const c = this.segmentoPmeConsumo(cfg);
      if (c) return c;
    }
    return cfg.segmentos.find((s) => s.id === id) || cfg.segmentos[0];
  }

  /**
   * Segmento combinado "PME + Consumo" (como a aba do Dashboard). PME e Consumo só diferem
   * na Segmentação (tiposOS e capacidade são iguais), então a UNIÃO das regras pega os dois:
   * aplicarSegmento(uniao) == PME ou Consumo. Devolve null se faltar algum dos dois.
   */
  static segmentoPmeConsumo(cfg = CONFIG) {
    const pme = cfg.segmentos.find((s) => s.id === "PME");
    const cons = cfg.segmentos.find((s) => s.id === "CONSUMO");
    if (!pme || !cons) return null;
    const uniao = (campo) => {
      const a = Array.isArray(pme[campo]) ? pme[campo] : [];
      const b = Array.isArray(cons[campo]) ? cons[campo] : [];
      return a.length || b.length ? [...new Set([...a, ...b])] : undefined;
    };
    return { id: "PME+CONSUMO", rotulo: "PME + Consumo", icone: "fa-briefcase", segmentacao: uniao("segmentacao"), tiposOS: uniao("tiposOS"), tiposAtividade: uniao("tiposAtividade"), capacidade: uniao("capacidade") };
  }

  /**
   * Segmentos mostrados como abas no painel: os do config, com a aba combinada
   * "PME + Consumo" logo antes do PME (só quando existem PME e Consumo) — igual ao Dashboard.
   */
  static segmentosExibidos(cfg = CONFIG) {
    const combinado = this.segmentoPmeConsumo(cfg);
    const out = [];
    for (const s of cfg.segmentos) {
      if (combinado && s.id === "PME") out.push(combinado);
      out.push(s);
    }
    return out;
  }

  /** Um id de segmento é válido para o painel? (inclui a aba combinada) */
  static segmentoValido(id, cfg = CONFIG) {
    return this.segmentosExibidos(cfg).some((s) => s.id === id);
  }

  /** Aplica as regras fixas de um segmento (PME, Consumo, Migração...). */
  /**
   * "Categorias da Capacidade" comparável: sem o "(PME)", sem repetição e em ordem.
   * Cada regional grava de um jeito ("Classe 1", "Classe 1 (PME)", "Classe 1, Classe 1 (PME)"):
   * todas viram "CLASSE 1".
   */
  static chaveCapacidade(cap) {
    const partes = String(cap ?? "")
      .split(",")
      .map((p) => p.replace(/\(\s*PME\s*\)/gi, "").replace(/\s+/g, " ").trim().toUpperCase())
      .filter(Boolean);
    return [...new Set(partes)].sort().join(", ");
  }

  static aplicarSegmento(lista, seg) {
    const conj = (v) => (Array.isArray(v) && v.length ? new Set(v.map(String)) : null);
    const segs = conj(seg.segmentacao);
    const tipos = Array.isArray(seg.tiposOS) && seg.tiposOS.length ? new Set(seg.tiposOS.map(Number)) : null;
    const ativs = conj(seg.tiposAtividade);
    const caps = Array.isArray(seg.capacidade) && seg.capacidade.length ? new Set(seg.capacidade.map((c) => this.chaveCapacidade(c))) : null;
    return lista.filter(
      (a) =>
        (!segs || segs.has(a.seg)) &&
        (!tipos || (seg.qualquerTipoOS ? (a.codigosTos || [a.codTos]).some((cod) => tipos.has(cod)) : tipos.has(a.codTos))) &&
        (!ativs || ativs.has(a.ativ)) &&
        (!caps || caps.has(this.chaveCapacidade(a.cap))),
    );
  }

  // Filtros do painel (escolhidos pela pessoa). excluidos: { campo: Set(valores desmarcados) }
  static get FILTROS() {
    return [
      { id: "uf", rotulo: "UF", campo: "uf" },
      { id: "parceiro", rotulo: "Parceiro", campo: "parceiro", vazio: "(sem parceiro)", base: true },
      { id: "canal", rotulo: "Canal de venda", campo: "canal", vazio: "(sem canal)", base: true },
      { id: "subgrupo", rotulo: "Subgrupo", campo: "subgrupo", vazio: "(sem subgrupo)", base: true },
      { id: "subcluster", rotulo: "Subcluster", campo: "subcluster", vazio: "(sem subcluster)" },
      { id: "cid", rotulo: "Cidade", campo: "cid" },
      { id: "un", rotulo: "U.N (Recurso Pai)", campo: "un" },
      { id: "ativ", rotulo: "Tipo de atividade", campo: "ativ" },
      { id: "tos", rotulo: "Tipo O.S 1", campo: "tos" },
      { id: "seg", rotulo: "Segmentação", campo: "seg" },
      { id: "cap", rotulo: "Capacidade", campo: "cap" },
      { id: "janela", rotulo: "Janela", campo: "janela" },
    ];
  }

  static valorFiltro(a, filtro) {
    const v = a[filtro.campo];
    return v === "" || v === null || v === undefined ? filtro.vazio || "(vazio)" : String(v);
  }

  static opcoesFiltro(lista, filtro) {
    const cont = new Map();
    for (const a of lista) {
      const v = this.valorFiltro(a, filtro);
      cont.set(v, (cont.get(v) || 0) + 1);
    }
    return [...cont]
      .map(([valor, qtd]) => ({ valor, qtd }))
      .sort((x, y) => x.valor.localeCompare(y.valor, "pt-BR", { numeric: true }));
  }

  static filtrar(lista, excluidos) {
    const ativos = this.FILTROS.filter((f) => excluidos[f.id] && excluidos[f.id].size);
    if (!ativos.length) return lista;
    return lista.filter((a) => ativos.every((f) => !excluidos[f.id].has(this.valorFiltro(a, f))));
  }

  // ---------- Números ----------

  static qb(quebras, concl) {
    return concl > 0 ? (quebras * 100) / concl : null;
  }

  static faixa(qb, cfg = CONFIG) {
    if (qb === null || qb === undefined) return null;
    const v = Math.round(qb * 100) / 100;
    return cfg.faixas.find((f) => v <= f.ate) || cfg.faixas[cfg.faixas.length - 1];
  }

  static metricas(lista) {
    const porStatus = {};
    let concl = 0;
    let quebras = 0;
    for (const a of lista) {
      porStatus[a.st] = (porStatus[a.st] || 0) + 1;
      if (a.concl) concl++;
      if (a.quebra) quebras++;
    }
    return { total: lista.length, concl, quebras, qb: this.qb(quebras, concl), porStatus };
  }

  /**
   * Agrupa por um campo e calcula as métricas de cada grupo.
   * ordem: "qb" (pior primeiro) | "total" | "nome"
   */
  static agrupar(lista, campo, ordem = "qb", vazio = "(vazio)") {
    const grupos = agruparPor(lista, (a) => (typeof campo === "function" ? campo(a) : a[campo]) || vazio);
    const out = [...grupos].map(([chave, itens]) => ({ chave, itens, ...this.metricas(itens) }));
    const nome = (x, y) => x.chave.localeCompare(y.chave, "pt-BR", { numeric: true });
    if (ordem === "nome") out.sort(nome);
    else if (ordem === "total") out.sort((x, y) => y.total - x.total || nome(x, y));
    else
      out.sort(
        (x, y) =>
          (y.qb ?? -1) - (x.qb ?? -1) || y.quebras - x.quebras || y.concl - x.concl || y.total - x.total || nome(x, y),
      );
    return out;
  }

  /** "08 - 12" -> 8 (para ordenar as janelas pelo horário de início) */
  static inicioJanela(j) {
    const m = /^(\d{1,2})/.exec(j || "");
    return m ? Number(m[1]) : 99;
  }

  static ordenarJanelas(janelas) {
    return [...janelas].sort(
      (a, b) => this.inicioJanela(a) - this.inicioJanela(b) || a.localeCompare(b, "pt-BR", { numeric: true }),
    );
  }

  /** Técnicos com concluídas/quebras; "melhores" = menor QB% com o mínimo de concluídas. */
  static tecnicos(lista) {
    // Só o login (o nome do técnico não é guardado, por LGPD)
    return this.agrupar(lista, (a) => a.login || "(sem login)", "qb").map((g) => {
      const uns = [...new Set(g.itens.map((a) => a.un).filter(Boolean))];
      return { ...g, login: g.chave, un: uns.join(", ") };
    });
  }

  static melhoresTecnicos(tecnicos, minimo, qtd = 10) {
    return tecnicos
      .filter((t) => t.concl >= minimo)
      .sort((a, b) => a.qb - b.qb || b.concl - a.concl || a.login.localeCompare(b.login, "pt-BR"))
      .slice(0, qtd);
  }
}
