// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/BacklogService.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { BaseParceiros } from "./BaseParceiros";
import { BaseReincidentes } from "./BaseReincidentes";
import { CODIGOS_TECNICOS } from "./codigos-tecnicos";
import { CONFIG } from "./config";
import { Historico } from "./Historico";
/**
 * BacklogService — quebras TÉCNICAS que precisam de tratamento.
 *
 *  - A cada arquivo do TOA, as quebras da regional principal cujo código de baixa
 *    está em CODIGOS_TECNICOS (js/codigos-tecnicos.js) entram no backlog.
 *  - Cada quebra entra UMA vez: chave = dia + contrato + O.S. Um arquivo mais novo
 *    do mesmo dia não duplica, e a quebra concluída não volta.
 *  - O mesmo contrato com outra quebra em outro dia vira outra linha (com o selo
 *    REINCIDENTE, vindo da base de reincidentes).
 *  - A equipe vem do código (automática) até alguém trocar no modo edição.
 *  - Status do backlog (não é o do TOA): pendente -> iniciado -> concluido,
 *    ou IMPROCEDENTE (a quebra técnica não procede). Concluído e improcedente FECHAM a linha.
 *  - A linha fica até ser FECHADA; as fechadas ficam para consulta por
 *    conf().manterConcluidosDias e depois saem.
 *
 *  - TROCA DE EQUIPE com validação (quando existe ADM): o editor PEDE a troca
 *    (equipes novas + motivo) e a linha ganha item.pedidoEquipe; o status e a
 *    observação continuam livres. O ADM aprova (a equipe muda) ou recusa; nos dois
 *    casos o pedido sai e fica uma nota na observação.
 *
 * Formato guardado: { formato, versao, itens: { "<dia>|<contrato>|<O.S>": item } }
 *   item = { k, dia, janela, ini, fim, ctr, os, tos, codTos, seg, ativ, cap, cid, uf, un,
 *            regional, subcluster, end, cb, login, reinc,
 *            equipes (null = automática pelo código), status, obs,
 *            criadoEm, editadoEm, editadoPor, concluidoEm }
 */
class BacklogService {
  static get FORMATO() {
    return "quebra-agenda-backlog";
  }
  static get VERSAO() {
    return 1;
  }

  static get EQUIPES() {
    return [
      { id: "REDES", rotulo: "REDES", cor: "#1c5fb8" },
      { id: "MDU", rotulo: "MDU", cor: "#7a3fb0" },
      { id: "IMPLANTACAO", rotulo: "IMPLANTAÇÃO", cor: "#158f94" },
      { id: "INSTALACAO", rotulo: "INSTALAÇÃO", cor: "#e07800" },
      { id: "COMERCIAL", rotulo: "COMERCIAL", cor: "#d14d8a" },
      { id: "CANCELAMENTO", rotulo: "CANCELAMENTO", cor: "#4f5d66" },
    ];
  }

  static get STATUS() {
    return [
      { id: "pendente", rotulo: "Pendente", cor: "#e07800" },
      { id: "iniciado", rotulo: "Iniciado", cor: "#1c5fb8" },
      { id: "concluido", rotulo: "Concluído", cor: "#146b35" },
      { id: "improcedente", rotulo: "Improcedente", cor: "#66737c" },
    ];
  }

  /** Concluído e improcedente fecham a linha (saem do "em aberto"). */
  static fechado(status: string) {
    return status === "concluido" || status === "improcedente";
  }

  /** Regras (js/config.js -> backlog); sem a linha no config.js valem estes padrões. */
  static conf(cfg: Dicionario = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    return {
      manterConcluidosDias: 365, // fechadas (concluídas e improcedentes) ficam para consulta por tantos dias
      diasAtencao: 3, // "há X dias" fica amarelo a partir daqui
      diasCritico: 7, // e vermelho a partir daqui
      ...((cfg && cfg.backlog) || {}),
    };
  }

  static vazio() {
    return { formato: this.FORMATO, versao: this.VERSAO, itens: Object.create(null) };
  }

  static _idEquipe(v: any) {
    const t = String(v || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/[^A-Z]/g, "");
    const apelidos: Dicionario = { REDE: "REDES", REDEEXTERNA: "REDES", REDESEXTERNAS: "REDES", IMPLANTACOES: "IMPLANTACAO", INSTALACOES: "INSTALACAO" };
    const id = apelidos[t] || t;
    return this.EQUIPES.some((e) => e.id === id) ? id : "";
  }

  /** "217 - BACKBONE GPON COM PROBLEMA" -> "217" */
  static codigoDe(cb: string) {
    const m = /^\s*(\d+)/.exec(String(cb || ""));
    return m ? String(Number(m[1])) : "";
  }

  /** Tabela de códigos técnicos limpa: { "217": ["REDES"] } */
  static tabela(codigos: Dicionario = typeof CODIGOS_TECNICOS !== "undefined" ? CODIGOS_TECNICOS : {}) {
    const out: Dicionario = Object.create(null);
    for (const [c, eqs] of Object.entries<any>(codigos || {})) {
      const cod = this.codigoDe(c);
      if (!cod) continue;
      const lista = (Array.isArray(eqs) ? eqs : [eqs]).map((e) => this._idEquipe(e)).filter(Boolean);
      out[cod] = [...new Set(lista)];
    }
    return out;
  }

  static ehTecnica(a: Dicionario, tabela = this.tabela()) {
    return !!(a.quebra && tabela[this.codigoDe(a.cb)]);
  }

  static chave(a: Dicionario) {
    return `${Historico.diaIso(a.data) || "?"}|${BaseParceiros.chaveContrato(a.ctr)}|${a.os || a.id || ""}`;
  }

  /** Equipes da linha: as marcadas à mão ou, se ninguém mexeu, as do código. */
  static equipesDe(item: Dicionario, tabela = this.tabela()) {
    if (Array.isArray(item.equipes)) return item.equipes;
    return tabela[this.codigoDe(item.cb)] || [];
  }

  static automatica(item: Dicionario) {
    return !Array.isArray(item.equipes);
  }

  /** Dias no backlog (até hoje, ou até a conclusão). */
  static dias(item: Dicionario, agora = Date.now()) {
    const [a, m, d] = String(item.dia || "").split("-").map(Number);
    if (!a) return null;
    const ini = Date.UTC(a, m - 1, d);
    const fimMs = this.fechado(item.status) && item.concluidoEm ? item.concluidoEm : agora;
    const f = new Date(fimMs);
    const fim = Date.UTC(f.getFullYear(), f.getMonth(), f.getDate());
    return Math.max(0, Math.round((fim - ini) / 86400000));
  }

  /** Campos que vêm do TOA (um arquivo mais novo substitui); equipes, status e observação são de vocês. */
  static get CAMPOS_TOA() {
    return ["janela", "ini", "fim", "tos", "codTos", "seg", "ativ", "cap", "cid", "uf", "un", "regional", "subcluster", "end", "cb", "login", "reinc"];
  }

  /**
   * Quebras técnicas novas de uma lista de atividades expandidas.
   * A quebra que já está no backlog tem os dados do TOA SUBSTITUÍDOS quando o arquivo é mais
   * novo que o último usado nela (geradoEm = hora em que o arquivo foi gerado no TOA).
   * Devolve { base, novos, atualizados, revertidos } (a base de entrada não é alterada).
   */
  static registrar(base: Dicionario, atividades: any[], { indiceReinc = null, cfg = CONFIG, agora = Date.now(), tabela = this.tabela(), geradoEm = 0 }: Dicionario = {}) {
    const out = { ...this.vazio(), itens: Object.assign(Object.create(null), base?.itens || {}) };
    // a quebra que voltou para a agenda no mesmo dia (reversão) sai da conta, como no Painel
    const candidatas = atividades.filter((a: Dicionario) => !a.repetida && a.regional === cfg.regiao && this.ehTecnica(a, tabela));
    if (indiceReinc && typeof BaseReincidentes !== "undefined") BaseReincidentes.marcar(candidatas, indiceReinc, cfg);
    let novos = 0;
    let atualizados = 0;
    const doToa = (a: Dicionario): Dicionario => ({
      janela: a.janela || "",
      ini: a.ini || "",
      fim: a.fim || "",
      tos: a.tos || "",
      codTos: a.codTos ?? null,
      seg: a.seg ?? "",
      ativ: a.ativ || "",
      cap: a.cap || "",
      cid: a.cid || "",
      uf: a.uf || "",
      un: a.un || "",
      regional: a.regional || "",
      subcluster: a.subcluster || "",
      end: a.endCompleto || a.end || "",
      cb: a.cb || "",
      login: a.login || "",
      reinc:
        a.reinc && typeof BaseReincidentes !== "undefined"
          ? (BaseReincidentes.resumoCompleto || BaseReincidentes.resumo).call(BaseReincidentes, a.reinc)
          : "",
    });
    for (const a of candidatas) {
      const k = this.chave(a);
      const atual = out.itens[k];
      if (atual) {
        // arquivo mais novo: os dados do TOA da linha são substituídos (equipes, status e observação ficam)
        if (geradoEm && geradoEm > (atual.toaEm || 0)) {
          const novosDados = doToa(a);
          if (!indiceReinc) novosDados.reinc = atual.reinc || ""; // sem a base, não apaga o que já tinha
          if (!atual.chaveEnd && typeof BaseReincidentes !== "undefined") novosDados.chaveEnd = BaseReincidentes.chaveEndereco(a.end, a.compl);
          const mudou = this.CAMPOS_TOA.some((c) => String(novosDados[c] ?? "") !== String(atual[c] ?? ""));
          out.itens[k] = { ...atual, ...novosDados, toaEm: geradoEm, ...(mudou ? { atualizadoEm: agora } : {}) };
          if (mudou) atualizados++;
        }
        continue;
      }
      novos++;
      out.itens[k] = {
        k,
        dia: Historico.diaIso(a.data),
        janela: a.janela || "",
        ini: a.ini || "",
        fim: a.fim || "",
        ctr: BaseParceiros.chaveContrato(a.ctr),
        os: String(a.os || ""),
        tos: a.tos || "",
        codTos: a.codTos ?? null,
        seg: a.seg ?? "",
        ativ: a.ativ || "",
        cap: a.cap || "",
        cid: a.cid || "",
        uf: a.uf || "",
        un: a.un || "",
        regional: a.regional || "",
        subcluster: a.subcluster || "",
        end: a.endCompleto || a.end || "",
        chaveEnd: typeof BaseReincidentes !== "undefined" ? BaseReincidentes.chaveEndereco(a.end, a.compl) : "",
        cb: a.cb || "",
        login: a.login || "",
        toaEm: geradoEm || 0,
        reinc:
          a.reinc && typeof BaseReincidentes !== "undefined"
            ? (BaseReincidentes.resumoCompleto || BaseReincidentes.resumo).call(BaseReincidentes, a.reinc)
            : "",
        equipes: null,
        status: "pendente",
        obs: "",
        criadoEm: agora,
        editadoEm: 0,
        editadoPor: "",
        concluidoEm: 0,
      };
    }
    // A quebra que JÁ ESTÁ no backlog e voltou para a agenda num arquivo mais novo:
    //  - voltou e está aberta (ou quebrou de novo): selo "VOLTOU P/ AGENDA" com o status atual;
    //  - voltou e foi CONECTADA (reversão, 409): conclui sozinha, uma vez só;
    //  - voltou cancelada: não muda nada (o Painel não liga a volta cancelada à quebra).
    let revertidos = 0;
    for (const a of atividades) {
      const q = a.quebraAntes;
      if (!q) continue;
      const k = this.chave(q);
      const it = out.itens[k];
      if (!it) continue;
      const novo = { ...it, voltou: { st: a.st || "", janela: a.janela || "", quebrou: !!a.quebra, conectado: !!a.revertida, cb: a.cb || "" } };
      if (a.revertida && !it.revertidaAuto) {
        novo.revertidaAuto = true;
        if (!this.fechado(it.status)) {
          const [, m, d] = String(Historico.diaIso(a.data) || "").split("-");
          const nota = `Revertida automaticamente${d ? ` em ${d}/${m}` : ""}${a.ini ? ` (${a.ini})` : ""} · ${a.cb || "conectada"}`;
          novo.status = "concluido";
          novo.concluidoEm = agora;
          novo.obs = it.obs ? `${it.obs} | ${nota}` : nota;
          novo.editadoEm = Math.max(agora, (it.editadoEm || 0) + 1);
          novo.editadoPor = "automático (reversão)";
          revertidos++;
        }
      }
      out.itens[k] = novo;
    }

    // CONECTADAS: toda linha aberta cujo CONTRATO ou ENDEREÇO (com complemento) aparece
    // CONECTADO (concluída sem quebra) neste arquivo é concluída sozinha — mesmo que seja
    // outra O.S / outro serviço / outro código de baixa / outro dia. Limpa o backlog de quem
    // já foi tratado/ativado. Vale também para as quebras que entraram AGORA, neste mesmo
    // arquivo (ex.: uma O.S quebrou e outra do mesmo contrato conectou no mesmo dia).
    let conectados = 0;
    const ctrInfo = new Map<any, any>(); // contrato -> conectada mais recente
    const endInfo = new Map<any, any>(); // chaveEnd -> conectada mais recente
    const guardarUltima = (mapa: Map<any, any>, chave: string, a: Dicionario) => {
      const atual = mapa.get(chave);
      if (!atual || Historico.diaIso(a.data) > Historico.diaIso(atual.data)) mapa.set(chave, a);
    };
    for (const a of atividades) {
      if (a.repetida || a.regional !== cfg.regiao || !a.concl || a.quebra) continue; // só conectadas (409) da regional principal
      const c = BaseParceiros.chaveContrato(a.ctr);
      if (c) guardarUltima(ctrInfo, c, a);
      const e = typeof BaseReincidentes !== "undefined" ? BaseReincidentes.chaveEndereco(a.end, a.compl) : "";
      if (e) guardarUltima(endInfo, e, a);
    }
    const dm = (a: Dicionario) => {
      const [, m, d] = String(Historico.diaIso(a.data) || "").split("-");
      return d ? ` em ${d}/${m}` : "";
    };
    for (const k of Object.keys(out.itens)) {
      const it = out.itens[k];
      if (this.fechado(it.status) || it.conectadaAuto || it.revertidaAuto) continue;
      let por = "";
      let a = null;
      if (it.ctr && ctrInfo.has(it.ctr)) {
        por = "contrato";
        a = ctrInfo.get(it.ctr);
      } else if (it.chaveEnd && endInfo.has(it.chaveEnd)) {
        por = "endereço";
        a = endInfo.get(it.chaveEnd);
      }
      if (!por) continue;
      // só conclui se a conexão é do MESMO dia da quebra ou DEPOIS (reimportar dias antigos não fecha por engano)
      if (it.dia && Historico.diaIso(a.data) && Historico.diaIso(a.data) < it.dia) continue;
      const nota = `Concluída automaticamente: ${por} conectado${dm(a)}${a.os ? ` (O.S ${a.os})` : ""}${a.cb ? ` · ${a.cb}` : ""}`;
      out.itens[k] = {
        ...it,
        conectadaAuto: true,
        status: "concluido",
        concluidoEm: agora,
        obs: it.obs ? `${it.obs} | ${nota}` : nota,
        editadoEm: Math.max(agora, (it.editadoEm || 0) + 1),
        editadoPor: "automático (conectado)",
      };
      conectados++;
    }

    return { base: out, novos, atualizados, revertidos, conectados };
  }

  /**
   * Fecha VÁRIAS linhas de uma vez (ADM): status "concluido" ou "improcedente", com nota de aging.
   * Só mexe nas que estão em aberto. Devolve { base, fechados }.
   */
  static fecharEmLote(base: Dicionario, chaves: any, status: string, { por = "", agora = Date.now() }: Dicionario = {}) {
    if (!this.STATUS.some((s) => s.id === status) || !this.fechado(status)) return { base, fechados: 0 };
    const itens = Object.assign(Object.create(null), base.itens);
    let fechados = 0;
    for (const k of chaves) {
      const it = itens[k];
      if (!it || this.fechado(it.status)) continue;
      const dias = this.dias(it);
      const nota = `Fechada em lote${dias != null ? ` (há ${dias} dia(s) no backlog)` : ""}${por ? ` por ${por}` : ""} como ${status === "improcedente" ? "improcedente" : "concluída"}`;
      itens[k] = {
        ...it,
        status,
        concluidoEm: agora,
        obs: it.obs ? `${it.obs} | ${nota}` : nota,
        editadoEm: Math.max(agora, (it.editadoEm || 0) + 1),
        editadoPor: `${por || "ADM"} (lote)`,
      };
      fechados++;
    }
    return { base: { ...base, itens }, fechados };
  }

  /** Muda equipes / status / observação de uma linha (devolve a base nova). */
  static editar(base: Dicionario, k: any, mudancas: Dicionario, { por = "", agora = Date.now() }: Dicionario = {}) {
    const atual = base.itens[k];
    if (!atual) return base;
    const item = { ...atual };
    if ("equipes" in mudancas) item.equipes = mudancas.equipes === null ? null : [...new Set(mudancas.equipes.map((e: any) => this._idEquipe(e)).filter(Boolean))];
    if ("status" in mudancas && this.STATUS.some((s) => s.id === mudancas.status)) {
      item.status = mudancas.status;
      // concluidoEm = quando foi FECHADA (concluída ou improcedente).
      // mudancas.concluidoEm: a data a manter (o "Desfazer" devolve a quebra à data em que foi fechada)
      const manter = Number(mudancas.concluidoEm) > 0 ? Number(mudancas.concluidoEm) : 0;
      item.concluidoEm = this.fechado(mudancas.status) ? manter || (this.fechado(atual.status) && atual.concluidoEm) || agora : 0;
    }
    if ("obs" in mudancas) item.obs = String(mudancas.obs || "").slice(0, 1000);
    item.editadoEm = Math.max(agora, (atual.editadoEm || 0) + 1);
    item.editadoPor = String(por || "").slice(0, 60);
    return { ...base, itens: Object.assign(Object.create(null), base.itens, { [k]: item }) };
  }

  /**
   * Pedido de troca de equipe (editor sem ADM). equipes: as equipes que a linha deve ter.
   * pedidoEquipe = { equipes, motivo, por, em }
   */
  static pedirEquipe(base: Dicionario, k: any, { equipes, motivo }: any, { por = "", agora = Date.now() }: Dicionario = {}) {
    const atual = base.itens[k];
    if (!atual) return base;
    const novas = [...new Set((equipes || []).map((e: any) => this._idEquipe(e)).filter(Boolean))];
    if (!novas.length || !String(motivo || "").trim()) return base;
    const item = {
      ...atual,
      pedidoEquipe: { equipes: novas, motivo: String(motivo).trim().slice(0, 300), por: String(por || "").slice(0, 60), em: agora },
      editadoEm: Math.max(agora, (atual.editadoEm || 0) + 1),
      editadoPor: String(por || "").slice(0, 60),
    };
    return { ...base, itens: Object.assign(Object.create(null), base.itens, { [k]: item }) };
  }

  /**
   * ADM decide o pedido: aprovar = a linha passa a ter as equipes pedidas; recusar = fica como está.
   * Nos dois casos o pedido sai e a decisão vai para a observação. cancelar = quem pediu desiste (sem nota).
   */
  static decidirPedido(base: Dicionario, k: any, decisao: string, { por = "", agora = Date.now() }: Dicionario = {}) {
    const atual = base.itens[k];
    if (!atual || !atual.pedidoEquipe) return base;
    const p = atual.pedidoEquipe;
    const item = { ...atual, pedidoEquipe: null, editadoEm: Math.max(agora, (atual.editadoEm || 0) + 1), editadoPor: String(por || "").slice(0, 60) };
    const rot = (ids: any[]) => ids.map((id: string) => (this.EQUIPES.find((e) => e.id === id) || { rotulo: id }).rotulo).join(" + ");
    const d = new Date(agora);
    const quando = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (decisao === "aprovar") {
      item.equipes = [...p.equipes];
      const nota = `Troca de equipe para ${rot(p.equipes)} aprovada${por ? ` por ${por}` : ""} em ${quando} (pedido de ${p.por || "—"}: ${p.motivo})`;
      item.obs = (atual.obs ? `${atual.obs} | ${nota}` : nota).slice(0, 1000);
    } else if (decisao === "recusar") {
      const nota = `Troca de equipe para ${rot(p.equipes)} recusada${por ? ` por ${por}` : ""} em ${quando} (pedido de ${p.por || "—"}: ${p.motivo})`;
      item.obs = (atual.obs ? `${atual.obs} | ${nota}` : nota).slice(0, 1000);
    }
    return { ...base, itens: Object.assign(Object.create(null), base.itens, { [k]: item }) };
  }

  /** Linhas com pedido de troca de equipe esperando o ADM. */
  static pedidos(base: Dicionario) {
    return Object.values<any>(base.itens).filter((it) => it.pedidoEquipe && !this.fechado(it.status));
  }

  /** Quando a linha mudou por último: edição de alguém ou dados novos do TOA. */
  static versao(it: any) {
    return Math.max(it.editadoEm || 0, it.atualizadoEm || 0);
  }

  /** Junta duas bases: em cada linha vale a alterada por último (edição ou arquivo do TOA mais novo). */
  static mesclar(a: Dicionario, b: Dicionario) {
    const itens: Dicionario = Object.create(null);
    for (const fonte of [a?.itens, b?.itens]) {
      if (!fonte) continue;
      for (const [k, it] of Object.entries<any>(fonte)) {
        const x = itens[k];
        if (!x || this.versao(it) > this.versao(x)) itens[k] = it;
      }
    }
    return { ...this.vazio(), itens };
  }

  /** Tira as concluídas há mais de "dias". */
  static podar(base: Dicionario, dias = this.conf().manterConcluidosDias, agora = Date.now()) {
    const limite = agora - dias * 86400000;
    const itens: Dicionario = Object.create(null);
    for (const [k, it] of Object.entries<any>(base.itens)) {
      if (this.fechado(it.status) && it.concluidoEm && it.concluidoEm < limite) continue;
      itens[k] = it;
    }
    return { ...base, itens };
  }

  /** Confere uma base lida da pasta ou do navegador. Devolve a base limpa ou null. */
  static validar(b: Dicionario) {
    if (!b || typeof b !== "object" || b.formato !== this.FORMATO) return null;
    if (!b.itens || typeof b.itens !== "object" || Array.isArray(b.itens)) return null;
    const itens: Dicionario = Object.create(null);
    const txt = (v: string, n = 200) => String(v ?? "").slice(0, n);
    const num = (v: any) => Number(v) || 0;
    let n = 0;
    for (const [k, it] of Object.entries<any>(b.itens)) {
      if (++n > 100000) break;
      if (!it || typeof it !== "object" || k === "__proto__" || k === "constructor" || k === "prototype") continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(it.dia))) continue;
      const status = this.STATUS.some((s) => s.id === it.status) ? it.status : "pendente";
      itens[txt(k, 120)] = {
        k: txt(k, 120),
        dia: String(it.dia),
        janela: txt(it.janela, 20),
        ini: txt(it.ini, 10),
        fim: txt(it.fim, 10),
        ctr: txt(it.ctr, 40),
        os: txt(it.os, 40),
        tos: txt(it.tos, 120),
        codTos: it.codTos === null || it.codTos === undefined || it.codTos === "" ? null : Number(it.codTos),
        seg: txt(it.seg, 60),
        ativ: txt(it.ativ, 80),
        cap: txt(it.cap, 80),
        cid: txt(it.cid, 80),
        uf: txt(it.uf, 5),
        un: txt(it.un, 80),
        regional: txt(it.regional, 10),
        subcluster: txt(it.subcluster, 80),
        end: txt(it.end, 300),
        cb: txt(it.cb, 120),
        login: txt(it.login, 30),
        reinc: txt(it.reinc, 300),
        equipes: Array.isArray(it.equipes) ? [...new Set(it.equipes.map((e: any) => this._idEquipe(e)).filter(Boolean))] : null,
        status,
        obs: txt(it.obs, 1000),
        criadoEm: num(it.criadoEm),
        editadoEm: num(it.editadoEm),
        editadoPor: txt(it.editadoPor, 60),
        concluidoEm: this.fechado(status) ? num(it.concluidoEm) : 0,
        toaEm: num(it.toaEm),
        atualizadoEm: num(it.atualizadoEm),
        revertidaAuto: !!it.revertidaAuto,
        conectadaAuto: !!it.conectadaAuto,
        chaveEnd: txt(it.chaveEnd, 330),
        pedidoEquipe:
          it.pedidoEquipe && typeof it.pedidoEquipe === "object" && Array.isArray(it.pedidoEquipe.equipes) && it.pedidoEquipe.equipes.length
            ? {
                equipes: [...new Set(it.pedidoEquipe.equipes.map((e: any) => this._idEquipe(e)).filter(Boolean))].slice(0, 10),
                motivo: txt(it.pedidoEquipe.motivo, 300),
                por: txt(it.pedidoEquipe.por, 60),
                em: num(it.pedidoEquipe.em),
              }
            : null,
        voltou:
          it.voltou && typeof it.voltou === "object"
            ? {
                st: txt(it.voltou.st, 20),
                janela: txt(it.voltou.janela, 20),
                quebrou: !!it.voltou.quebrou,
                conectado: !!it.voltou.conectado,
                cb: txt(it.voltou.cb, 120),
              }
            : null,
      };
    }
    return { ...this.vazio(), itens };
  }

  static assinatura(b: Dicionario) {
    if (!b) return "";
    const vals = Object.values<any>(b.itens);
    let soma = 0;
    for (const it of vals) soma = (soma + (this.versao(it) % 1000003) + it.k.length) % 1e12;
    return `${vals.length}|${soma}`;
  }

  static tamanho(b: Dicionario | null) {
    return b ? Object.keys(b.itens).length : 0;
  }
}

export { BacklogService };
