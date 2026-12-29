// CONVERTIDO para TypeScript a partir do Farol v7.03 (js/services/QuebraService.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { BaseParceiros } from "./BaseParceiros";
import { CONFIG } from "./config";
import { ToaLeitor } from "./ToaLeitor";
import { agruparPor } from "./utils";
/**
 * QuebraService — regras de quebra, segmentos, filtros e agrupamentos.
 * Só funções puras (sem tela), para ficar fácil de conferir e testar.
 */
class QuebraService {
  static _regPorUfCfg: Dicionario | null;
  static _regPorUf: any;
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
      // v7.02: não é status do TOA — a atividade sumiu da agenda do dia (ToaLeitor.levarSaidas)
      { id: "saiu da agenda", rotulo: "Saíram da agenda", curto: "SAIU DA AGENDA", icone: "fa-right-from-bracket", cor: "#b3261e" },
    ];
  }

  static infoStatus(st: string) {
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
  /**
   * v7.13: subclusters do Nordeste (RNE), como na planilha "Produtividade ND | PME". Ficam aqui
   * (e não no config.js) e se somam ao subclusterPorCidade do config. Cidade em maiúsculas, sem acento.
   */
  static get SUBCLUSTER_NE(): Record<string, string> {
    return {
      ARAPIRACA: "AIR",
      "MARECHAL DEODORO": "MHD",
      MACEIO: "MCO",
      AQUIRAZ: "AQZ/ESB",
      EUSEBIO: "AQZ/ESB",
      FORTALEZA: "FLA",
      "JUAZEIRO DO NORTE": "JNE",
      SOBRAL: "SOL",
      "JOAO PESSOA": "JPE/CBD",
      CABEDELO: "JPE/CBD",
      "CAMPINA GRANDE": "CGE",
      CARUARU: "CRU",
      "JABOATAO DOS GUARARAPES": "JCR",
      "CABO DE SANTO AGOSTINHO": "JCR",
      RECIFE: "JCR",
      OLINDA: "OLP",
      PAULISTA: "OLP",
      PETROLINA: "PTA",
      PARNAIBA: "PNA",
      TERESINA: "TSA",
      MOSSORO: "MRO",
      NATAL: "NTL/PWN",
      PARNAMIRIM: "NTL/PWN",
    };
  }

  static expandir(retrato: Dicionario, cfg: Dicionario = CONFIG, parceiros: any = null) {
    const contratos = parceiros ? parceiros.contratos : null;
    const cols = retrato.colunas;
    const concluido = new Set(cfg.statusConcluido.map((s: any) => s.toLowerCase()));
    const quebraOs = new Set(cfg.statusOsQuebra.map((s: any) => s.toLowerCase()));
    // Chave da cidade sem acento, para "ILHÉUS" e "ILHEUS" darem no mesmo
    const semAcento = (s: string) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
    // Cancelada conta como quebra (e como concluída, p/ o denominador do QB%), menos nos
    // segmentos marcados com "canceladaForaDaQuebra" (ex.: VT). Monta o conjunto de tipos
    // de atividade dessas exceções (sem acento/caixa) uma vez só.
    const cancelaEhQuebra = cfg.canceladaContaComoQuebra === true;
    const statusCancel = new Set((cfg.statusCancelado || ["cancelado"]).map((s: any) => s.toLowerCase()));
    const ativsForaCancel = new Set<any>();
    if (cancelaEhQuebra)
      for (const s of cfg.segmentos || [])
        if (s.canceladaForaDaQuebra)
          for (const t of [...(s.tiposAtividade || []), ...(s.tiposAtividadeNorm || [])]) ativsForaCancel.add(semAcento(t));
    const subcl = Object.fromEntries(Object.entries<any>({ ...this.SUBCLUSTER_NE, ...(cfg.subclusterPorCidade || {}) }).map(([c, s]) => [semAcento(c), s]));
    // codigosTos (O.S 1–10) só é usado por segmentos com qualquerTipoOS (ex.: aba BL).
    // Se nenhum segmento precisa, não vale pagar 10 regex por atividade em cada carga.
    const precisaCodigosTos = (cfg.segmentos || []).some((s: any) => s.qualquerTipoOS);
    return retrato.linhas.map((l: Dicionario, i: any) => {
      const a: Dicionario = { _i: i };
      cols.forEach((k: any, j: any) => (a[k] = l[j]));
      for (const k of ToaLeitor.COLUNAS) if (a[k.k] === undefined) a[k.k] = "";
      const m = /^\s*(\d+)/.exec(a.tos);
      a.codTos = m ? Number(m[1]) : null;
      // Todos os tipos de tarefa da atividade (O.S 1–10). Montado só quando algum
      // segmento usa qualquerTipoOS (ex.: aba BL); os demais usam apenas codTos (O.S 1).
      if (precisaCodigosTos)
        a.codigosTos = ["tos", "tos2", "tos3", "tos4", "tos5", "tos6", "tos7", "tos8", "tos9", "tos10"]
          .map((k) => /^\s*(\d+)/.exec(a[k]))
          .filter(Boolean)
          .map((x: any) => Number(x[1]));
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
      // Cancelada = quebra (e entra como concluída, no denominador do QB%), menos nos
      // segmentos de exceção (VT). Vale mesmo sem janela: toda cancelada conta.
      a.canceladaQuebra = false;
      if (cancelaEhQuebra && statusCancel.has(String(a.st).toLowerCase()) && !ativsForaCancel.has(semAcento(a.ativ))) {
        a.concl = true;
        a.quebra = true;
        a.canceladaQuebra = true;
        a.foraDaConta = false;
      }
      // Saiu da agenda (v7.02): estava na agenda do dia e sumiu do arquivo sem terminar
      // (ex.: reagendada). Conta como quebra, igual à cancelada (mesma exceção do VT). A que
      // já estava concluída ou cancelada quando sumiu fica como estava.
      a.saiuDaAgenda = false;
      if (a.saiu && !a.concl && !statusCancel.has(String(a.st).toLowerCase())) {
        a.saiuDaAgenda = true;
        a.stAntesDeSair = a.st;
        a.st = "saiu da agenda";
        a.foraDaConta = false;
        if (cancelaEhQuebra && !ativsForaCancel.has(semAcento(a.ativ))) {
          a.concl = true;
          a.quebra = true;
        }
      }
      a.endCompleto = this.juntarEndereco(a.end, a.compl);
      a.regional = this.regionalDe(a.uf, a.cid, cfg, semAcento);
      // PROCV pelo contrato na base de parceiros
      // v7.03: a O.S da atividade (Número da O.S 1–10) vence o contrato (contrato com várias O.S)
      const p = contratos && a.ctr ? BaseParceiros.dados(parceiros, a.ctr, [a.os, a.os2, a.os3, a.os4, a.os5, a.os6, a.os7, a.os8, a.os9, a.os10]) : null;
      a.parceiro = p ? p.parceiro : ""; // nome da agenda, nome pelo CNPJ, ou o CNPJ
      a.subgrupo = p ? p.subgrupo : "";
      // Grupo do canal (v7.06, NM_CANAL_VENDA_GRUPO): grupoReal = o nome; grupo = o que o painel
      // agrupa (o local, ou "REMOTOS" para Receptivo, Ativo, DAC, Canais Eletrônicos...)
      // v7.07: com a base carregada, quem não tem grupo (fora da base ou sem contrato) é "Não Informado"
      const gc = BaseParceiros.grupoCanal(p ? p.grupo : "", !!contratos);
      a.grupoReal = gc.grupo;
      a.grupo = gc.chave;
      a.remoto = gc.remoto;
      a.canal = p ? p.canal : ""; // canal de venda (NM_CANAL_VENDA; sem ele, o grupo)
      a.temParceiro = !!(p && p.achou);
      a.vendedor = p ? p.vendedor : ""; // CÓDIGO do vendedor; o nome nunca aparece na v2 (pública)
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
  static juntarEndereco(end: any, compl: any) {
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
  static chaveOs(a: any) {
    return `${a.os}|${a.ctr}|${a.uf}`;
  }

  /**
   * Marca (a.repetida = true) as linhas "suspenso" cuja O.S voltou para a fila como
   * nova atividade (mesmo "Número da O.S 1"). Se a O.S só tem linhas suspensas,
   * fica uma delas. Devolve a lista com a marcação.
   */
  static marcarSuspensasReabertas(lista: any[], cfg: Dicionario = CONFIG) {
    if (!cfg.ignorarSuspensaReaberta) return lista;
    const porOs = agruparPor(
      lista.filter((a: Dicionario) => a.os),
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
  static minutosDe(a: any) {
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
  static chaveVisita(a: any) {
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
  static ehConectadoReversao(a: any, cfg: Dicionario = CONFIG) {
    if (!a.concl || a.quebra) return false;
    const cods = cfg.codigosReversao ?? ["409"]; // sem a linha no config.js: 409
    if (!cods.length) return true;
    const cod = String(a.cb || "").trim();
    return cods.some((c: any) => cod === String(c) || cod.startsWith(String(c) + " ") || cod.startsWith(String(c) + "-"));
  }

  static marcarReversoes(lista: any[], cfg: Dicionario = CONFIG) {
    if (!cfg.contarReversoes) return lista;
    const porVisita = agruparPor(
      lista.filter((a: Dicionario) => !a.repetida && this.chaveVisita(a)),
      (a) => this.chaveVisita(a),
    );
    const t = (a: any, padrao: number) => this.minutosDe(a) ?? padrao;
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
      const maisRecente = (l: any[]) => l.reduce((x: any, y: any) => (t(y, 0) > t(x, 0) ? y : x));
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

  /** Regionais da carga Cabo Leste: o arquivo do TOA só é aceito se trouxer todas. */
  static get CABO_LESTE() {
    return ["RRE", "RMG", "RCO", "RBS", "RNE", "RNO"];
  }

  /**
   * Regionais da Cabo Leste que faltam no retrato (menos que o mínimo de atividades).
   * Lista vazia = carga completa. Ex.: um arquivo só de BA/SE devolve
   * [{ sigla: "RRE", n: 0 }, ...]. Retrato sem UF/linhas devolve todas.
   */
  static faltamCaboLeste(retrato: Dicionario, cfg: Dicionario = CONFIG) {
    const minimo = Math.max(1, cfg.minimoAtividadesRegional || 0);
    const cont = Object.fromEntries(this.CABO_LESTE.map((s) => [s, 0]));
    const cols = (retrato && retrato.colunas) || [];
    const ju = cols.indexOf("uf");
    if (ju >= 0) {
      const porUf: Dicionario = Object.create(null);
      for (const l of retrato.linhas || []) {
        const uf = String(l[ju] || "").trim().toUpperCase();
        if (uf) porUf[uf] = (porUf[uf] || 0) + 1;
      }
      for (const [uf, n] of Object.entries<any>(porUf)) {
        if (uf === (cfg.regionalSP && cfg.regionalSP.uf)) continue; // SP não é Cabo Leste
        const sigla = this.regionalDe(uf, "", cfg);
        if (sigla in cont) cont[sigla] += n;
      }
    }
    return this.CABO_LESTE.filter((s) => cont[s] < minimo).map((s) => ({ sigla: s, n: cont[s] }));
  }

  /** UF (+ cidade, para SP) -> sigla da regional (CONFIG.regionais / regionalSP). */
  static regionalDe(uf: string, cidade: string, cfg: Dicionario = CONFIG, semAcento = (x: any) => String(x || "").toUpperCase()) {
    const sp = cfg.regionalSP;
    if (sp && uf === sp.uf) {
      const cid = semAcento(cidade);
      return (sp.cidadesCapital || []).some((c: any) => semAcento(c) === cid) ? sp.capital : sp.demais;
    }
    if (!this._regPorUf || this._regPorUfCfg !== cfg) {
      this._regPorUf = {};
      this._regPorUfCfg = cfg;
      for (const [sigla, r] of Object.entries<any>(cfg.regionais || {})) for (const u of r.ufs || []) this._regPorUf[u] = sigla;
    }
    return this._regPorUf[uf] || "";
  }

  static segmento(id: string, cfg: Dicionario = CONFIG) {
    if (id === "PME+CONSUMO") {
      const c = this.segmentoPmeConsumo(cfg);
      if (c) return c;
    }
    return cfg.segmentos.find((s: any) => s.id === id) || cfg.segmentos[0];
  }

  /**
   * Segmento combinado "PME + Consumo" (como a aba do Dashboard). PME e Consumo só diferem
   * na Segmentação (tiposOS e capacidade são iguais), então a UNIÃO das regras pega os dois:
   * aplicarSegmento(uniao) == PME ou Consumo. Devolve null se faltar algum dos dois.
   */
  static segmentoPmeConsumo(cfg: Dicionario = CONFIG) {
    const pme = cfg.segmentos.find((s: any) => s.id === "PME");
    const cons = cfg.segmentos.find((s: any) => s.id === "CONSUMO");
    if (!pme || !cons) return null;
    const uniao = (campo: string) => {
      const a = Array.isArray((pme as Dicionario)[campo]) ? (pme as Dicionario)[campo] : [];
      const b = Array.isArray((cons as Dicionario)[campo]) ? (cons as Dicionario)[campo] : [];
      return a.length || b.length ? [...new Set([...a, ...b])] : undefined;
    };
    return { id: "PME+CONSUMO", rotulo: "PME + Consumo", icone: "fa-briefcase", segmentacao: uniao("segmentacao"), tiposOS: uniao("tiposOS"), tiposAtividade: uniao("tiposAtividade"), capacidade: uniao("capacidade") };
  }

  /**
   * Segmentos mostrados como abas no painel: os do config, com a aba combinada
   * "PME + Consumo" logo antes do PME (só quando existem PME e Consumo) — igual ao Dashboard.
   */
  static segmentosExibidos(cfg: Dicionario = CONFIG) {
    const combinado = this.segmentoPmeConsumo(cfg);
    const out = [];
    for (const s of cfg.segmentos) {
      if (combinado && s.id === "PME") out.push(combinado);
      out.push(s);
    }
    return out;
  }

  /** Um id de segmento é válido para o painel? (inclui a aba combinada) */
  static segmentoValido(id: string, cfg: Dicionario = CONFIG) {
    return this.segmentosExibidos(cfg).some((s) => s.id === id);
  }

  /** Aplica as regras fixas de um segmento (PME, Consumo, Migração...). */
  /**
   * "Categorias da Capacidade" comparável: sem o "(PME)", sem repetição e em ordem.
   * Cada regional grava de um jeito ("Classe 1", "Classe 1 (PME)", "Classe 1, Classe 1 (PME)"):
   * todas viram "CLASSE 1".
   */
  static chaveCapacidade(cap: any) {
    const partes = String(cap ?? "")
      .split(",")
      .map((p) => p.replace(/\(\s*PME\s*\)/gi, "").replace(/\s+/g, " ").trim().toUpperCase())
      .filter(Boolean);
    return [...new Set(partes)].sort().join(", ");
  }

  /**
   * opcoes.porOS (padrão true): no segmento com "contarCadaOS" (ex.: Migração), cada
   * NÚMERO de O.S da atividade (O.S 1 a 10) vira uma atividade na conta. Passe
   * { porOS: false } para só saber QUAIS atividades entram (Backlog, máscara do Dashboard).
   */
  static aplicarSegmento(lista: any[], seg: Dicionario, opcoes: Dicionario = {}) {
    const filtradas = this._filtrarSegmento(lista, seg);
    return seg && seg.contarCadaOS && opcoes.porOS !== false ? this.expandirPorOS(filtradas) : filtradas;
  }

  /**
   * Uma atividade com vários números de O.S (Número da O.S 1–10) vira uma "atividade"
   * por número, cada uma com o tipo, status e código de baixa da SUA O.S:
   *  - cancelada: todas as O.S contam como concluída + quebra (regra da cancelada);
   *  - não concluída (pendente, em rota…): todas continuam fora do denominador;
   *  - concluída: quebra = status daquela O.S em "statusOsQuebra" (ex.: Não Executada).
   * Sem nenhum número de O.S preenchido, conta uma vez (como veio).
   */
  /**
   * "Visão por O.S" (aba Migração, opcional):
   *  - volumes por CONTRATO DISTINTO: em rota, em campo (iniciado), finalizada
   *    (concluída sem quebra), pendente e quebra;
   *  - % quebra por O.S = O.S com quebra ÷ (O.S com quebra + O.S finalizadas),
   *    abrindo cada número de O.S da atividade (expandirPorOS).
   */
  static visaoPorOS(lista: any, cfg: Dicionario = CONFIG) {
    const chave = (a: Dicionario) => String(a.ctr || a.os || "").trim();
    const grupos = { rota: new Set<any>(), campo: new Set<any>(), finalizada: new Set<any>(), pendente: new Set<any>(), quebra: new Set<any>() };
    for (const a of lista) {
      const c = chave(a);
      if (!c) continue;
      if (a.quebra) grupos.quebra.add(c);
      else if (a.concl) grupos.finalizada.add(c);
      else if (a.st === "em rota") grupos.rota.add(c);
      else if (a.st === "iniciado") grupos.campo.add(c);
      else if (a.st === "pendente") grupos.pendente.add(c);
    }
    let osQuebra = 0;
    let osFinalizada = 0;
    for (const o of this.expandirPorOS(lista, cfg)) {
      if (o.quebra) osQuebra++;
      else if (o.concl) osFinalizada++;
    }
    const contratos: Dicionario = {};
    for (const [k, v] of Object.entries<any>(grupos)) contratos[k] = v.size;
    return { contratos, osQuebra, osFinalizada, qb: this.qb(osQuebra, osQuebra + osFinalizada) };
  }

  static expandirPorOS(lista: any, cfg: Dicionario = CONFIG) {
    const quebraOs = new Set((cfg.statusOsQuebra || []).map((x: any) => String(x).toLowerCase()));
    const suf = (n: number) => (n === 1 ? "" : String(n));
    const saida = [];
    for (const a of lista) {
      const ns = [];
      for (let n = 1; n <= 10; n++) if (String(a["os" + suf(n)] ?? "").trim()) ns.push(n);
      if (ns.length <= 1) {
        saida.push(a);
        continue;
      }
      for (const n of ns) {
        const c = { ...a, osIndice: n, osDaAtividade: ns.length, osExtra: n !== ns[0] };
        c.os = a["os" + suf(n)];
        c.tos = a["tos" + suf(n)] || a.tos;
        c.stos = a["stos" + suf(n)] ?? "";
        c.cb = a["cb" + suf(n)] || a.cb;
        if (!a.canceladaQuebra && !a.saiuDaAgenda && a.concl) c.quebra = quebraOs.has(String(c.stos).toLowerCase());
        saida.push(c);
      }
    }
    return saida;
  }

  static _filtrarSegmento(lista: any[], seg: Dicionario) {
    const semAcento = (s: any) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
    const conj = (v: any[]) => (Array.isArray(v) && v.length ? new Set(v.map(String)) : null);
    const segs = conj(seg.segmentacao);
    const tipos = Array.isArray(seg.tiposOS) && seg.tiposOS.length ? new Set(seg.tiposOS.map(Number)) : null;
    const ativs = conj(seg.tiposAtividade);
    // tiposAtividadeNorm: casa por texto normalizado (sem acento, maiúsculas),
    // para não depender de como o "Tipo de Atividade" vem escrito em cada regional.
    const ativsNorm =
      Array.isArray(seg.tiposAtividadeNorm) && seg.tiposAtividadeNorm.length ? new Set(seg.tiposAtividadeNorm.map(semAcento)) : null;
    const caps = Array.isArray(seg.capacidade) && seg.capacidade.length ? new Set(seg.capacidade.map((c: any) => this.chaveCapacidade(c))) : null;
    const habs = Array.isArray(seg.habilidadeContem) && seg.habilidadeContem.length ? seg.habilidadeContem.map(semAcento) : null;
    return lista.filter(
      (a: Dicionario) =>
        (!segs || segs.has(a.seg)) &&
        (!tipos || (seg.qualquerTipoOS ? (a.codigosTos || [a.codTos]).some((cod: any) => tipos.has(cod)) : tipos.has(a.codTos))) &&
        (!ativs || ativs.has(a.ativ)) &&
        (!ativsNorm || ativsNorm.has(semAcento(a.ativ))) &&
        (!caps || caps.has(this.chaveCapacidade(a.cap))) &&
        (!habs || this.temHabilidade(a.hab, habs)),
    );
  }

  /**
   * "Habilidade de Trabalho" (coluna Z) tem alguma das habilidades pedidas?
   * Compara cada item da lista ("PON(1/100)" -> "PON"), sem acento e em maiúsculas.
   * Sem a coluna (arquivo importado antes da v6.67): não filtra.
   */
  static temHabilidade(hab: any, habs: any[]) {
    const txt = String(hab ?? "").trim();
    if (!txt) return true;
    const itens = txt.split(",").map((x) => x.replace(/\(.*?\)/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase());
    return habs.some((h: string) => itens.includes(h));
  }

  // Filtros do painel (escolhidos pela pessoa). excluidos: { campo: Set(valores desmarcados) }
  static get FILTROS() {
    return [
      { id: "uf", rotulo: "UF", campo: "uf" },
      { id: "parceiro", rotulo: "Parceiro", campo: "parceiro", vazio: "(sem parceiro)", base: true },
      { id: "canal", rotulo: "Canal de venda", campo: "canal", vazio: "(sem canal)", base: true },
      { id: "grupo", rotulo: "Grupo (local / remotos)", campo: "grupo", vazio: "(sem grupo)", base: true }, // v7.06: no lugar do subgrupo
      // v7.03: nome do vendedor — no Farol só no modo Adm. A v2 não tem Adm: o filtro fica escondido
      { id: "vendedor", rotulo: "Vendedor", campo: "vendedorNome", vazio: "(sem vendedor)", base: true, adm: true },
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

  static valorFiltro(a: Dicionario, filtro: Dicionario) {
    const v = a[filtro.campo];
    return v === "" || v === null || v === undefined ? filtro.vazio || "(vazio)" : String(v);
  }

  static opcoesFiltro(lista: any, filtro: any) {
    const cont = new Map<any, any>();
    for (const a of lista) {
      const v = this.valorFiltro(a, filtro);
      cont.set(v, (cont.get(v) || 0) + 1);
    }
    return [...cont]
      .map(([valor, qtd]) => ({ valor, qtd }))
      .sort((x, y) => x.valor.localeCompare(y.valor, "pt-BR", { numeric: true }));
  }

  static filtrar(lista: any[], excluidos: Dicionario) {
    const ativos = this.FILTROS.filter((f) => excluidos[f.id] && excluidos[f.id].size);
    if (!ativos.length) return lista;
    return lista.filter((a: any) => ativos.every((f) => !excluidos[f.id].has(this.valorFiltro(a, f))));
  }

  // ---------- Números ----------

  static qb(quebras: number, concl: number) {
    return concl > 0 ? (quebras * 100) / concl : null;
  }

  static faixa(qb: any, cfg: Dicionario = CONFIG) {
    if (qb === null || qb === undefined) return null;
    const v = Math.round(qb * 100) / 100;
    return cfg.faixas.find((f: any) => v <= f.ate) || cfg.faixas[cfg.faixas.length - 1];
  }

  static metricas(lista: any) {
    const porStatus: Dicionario = {};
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
  static agrupar(lista: Iterable<any>, campo: any, ordem = "qb", vazio = "(vazio)") {
    const grupos = agruparPor(lista, (a: any) => (typeof campo === "function" ? campo(a) : a[campo]) || vazio);
    const out = [...grupos].map(([chave, itens]) => ({ chave, itens, ...this.metricas(itens) }));
    const nome = (x: Dicionario, y: Dicionario) => x.chave.localeCompare(y.chave, "pt-BR", { numeric: true });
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
  static inicioJanela(j: any) {
    const m = /^(\d{1,2})/.exec(j || "");
    return m ? Number(m[1]) : 99;
  }

  static ordenarJanelas(janelas: any[]) {
    return [...janelas].sort(
      (a, b) => this.inicioJanela(a) - this.inicioJanela(b) || a.localeCompare(b, "pt-BR", { numeric: true }),
    );
  }

  /** Técnicos com concluídas/quebras; "melhores" = menor QB% com o mínimo de concluídas. */
  static tecnicos(lista: any) {
    // Só o login (o nome do técnico não é guardado, por LGPD)
    return this.agrupar(lista, (a: Dicionario) => a.login || "(sem login)", "qb").map((g) => {
      const uns = [...new Set(g.itens.map((a: any) => a.un).filter(Boolean))];
      return { ...g, login: g.chave, un: uns.join(", ") };
    });
  }

  static melhoresTecnicos(tecnicos: any[], minimo: number, qtd = 10) {
    return tecnicos
      .filter((t: Dicionario) => t.concl >= minimo)
      .sort((a: Dicionario, b: Dicionario) => a.qb - b.qb || b.concl - a.concl || a.login.localeCompare(b.login, "pt-BR"))
      .slice(0, qtd);
  }
}

export { QuebraService };
