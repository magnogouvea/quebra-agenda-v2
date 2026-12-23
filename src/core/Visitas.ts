// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/Visitas.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { BaseParceiros } from "./BaseParceiros";
import { BaseReincidentes } from "./BaseReincidentes";
import { Config, CONFIG } from "./config";
import { Dashboard } from "./Dashboard";
import { Historico } from "./Historico";
import { QuebraService } from "./QuebraService";
import { ToaStorage } from "./ToaStorage";
/**
 * Visitas — histórico das visitas por contrato (páginas REVISITAS e CONTRATO).
 *
 * A cada arquivo do TOA importado guarda as atividades do dia que têm contrato, só da
 * regional principal. Vale o arquivo gerado mais tarde no dia.
 *
 * Situação (sit):
 *   E = executada     (concluída, e a O.S não é "Não Executada")
 *   N = não executada (concluída com a O.S "Não Executada": cliente ausente, rede...)
 *   C = cancelada
 *   A = sem resultado (pendente, em rota, iniciada, suspensa...)
 *
 * REVISITA: o cliente precisou de outra visita, em outro dia, depois de uma EXECUTADA.
 * Cliente ausente e outras não executadas não são "a primeira visita" de ninguém.
 * Várias atividades do mesmo contrato no mesmo dia contam como uma visita só.
 *
 * LGPD: não guarda nome nem endereço do cliente, nem nome do técnico (só o login).
 *
 * Formato: { formato, versao, dias: { "AAAA-MM-DD": { geradoEm, v, segs: [ids], t: [textos], l: [linhas] } } }
 *   linha = [contrato, código, atividade, login, U.N, cidade, sit, início, janela, máscara dos segmentos]
 *   código, atividade, login, U.N, cidade e janela são posições em "t" (para não repetir texto).
 *   v = 0: dia montado com o que o Dashboard já tinha (sem canceladas, U.N, início e janela); v = 1: do arquivo.
 */
class Visitas {
  static get FORMATO() {
    return "farol-visitas";
  }
  static get VERSAO() {
    return 1;
  }

  /** Regras (js/config.js -> revisitas); sem a linha no config.js valem estes padrões. */
  static conf(cfg: Dicionario = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    return {
      manterDias: 90, // dias de visitas guardados
      maxLinhas: 400000, // teto da base inteira: passou, saem os dias mais antigos
      prazos: [10, 30], // "voltou em até X dias"
      periodoDias: 30, // quantos dias de visitas entram na conta da taxa
      minimoVisitas: 20, // técnico com menos visitas que isso não entra na lista (dá para incluir na tela)
      // Tipos de atividade que não dizem nada sobre a qualidade da visita
      ignorarAtividades: [
        "Desconexao Opcao",
        "Desconexao Inad",
        "Retirada Equipamento",
        "Retirar Ponto",
        "Na Base",
        "Refeicao",
        "Almoxarifado",
        "Adequacao MDU GPON",
        "Vistoria de Danos EPO",
      ],
      ...((cfg && cfg.revisitas) || {}),
    };
  }

  static vazio() {
    return { formato: this.FORMATO, versao: this.VERSAO, dias: {} };
  }

  static _segs(cfg: any) {
    return cfg.segmentos.filter((s: Dicionario) => s.segmentacao || s.tiposOS || s.tiposAtividade || s.tiposAtividadeNorm || s.capacidade);
  }

  // Guarda cada texto uma vez só e devolve a posição dele
  static _dicionario() {
    const t: string[] = [];
    const pos = new Map<any, any>();
    return {
      t,
      de(v: string, max: any) {
        const s = String(v ?? "").trim().slice(0, max);
        if (!pos.has(s)) pos.set(s, t.push(s) - 1);
        return pos.get(s);
      },
    };
  }

  static situacao(a: Dicionario, cfg: Dicionario = CONFIG) {
    const tem = (lista: string[], v: any) => (lista || []).some((x: any) => String(x).toLowerCase() === String(v || "").toLowerCase());
    if (tem(cfg.statusCancelado || ["cancelado"], a.st)) return "C";
    if (!tem(cfg.statusConcluido, a.st)) return "A";
    return tem(cfg.statusOsQuebra, a.stos) ? "N" : "E";
  }

  /** Dia do arquivo do TOA, a partir das atividades já tratadas (com as repetidas marcadas). */
  static resumir(retrato: Dicionario, atividades: any, cfg: Dicionario = CONFIG) {
    const geradoEm = (retrato.arquivo && retrato.arquivo.modificadoEm) || Date.now();
    const dia = Historico.diaIso(retrato.dataRef, retrato.arquivo && retrato.arquivo.modificadoEm);
    if (!dia) return null;
    const segs = this._segs(cfg);
    const d = this._dicionario();
    const l = [];
    for (const a of atividades) {
      // repetidas não entram; a quebra que voltou no mesmo dia (reagendada) aconteceu, então entra
      if (a.regional !== cfg.regiao || (a.repetida && !a.reagendada)) continue;
      const ctr = BaseParceiros.chaveContrato(a.ctr);
      if (!ctr) continue;
      let mascara = 0;
      segs.forEach((s: Dicionario, i: number) => {
        if (QuebraService.aplicarSegmento([a], s, { porOS: false }).length) mascara |= 1 << i;
      });
      l.push([String(ctr).slice(0, 40), d.de(a.cb, 80), d.de(a.ativ, 60), d.de(a.login, 30), d.de(a.un, 60), d.de(a.cid, 60), this.situacao(a, cfg), String(a.ini || "").slice(0, 5), d.de(a.janela, 20), mascara]);
    }
    return { dia, resumo: { geradoEm, v: 1, segs: segs.map((s: Dicionario) => s.id), t: d.t, l } };
  }

  /**
   * Dias que o DASHBOARD já guarda (lista de contratos por técnico, últimos 30 dias).
   * Lá não há o status da O.S, então quem diz o que NÃO foi executado é a base de
   * reincidentes. Dia sem nenhuma quebra nela fica de fora: não dá para saber.
   */
  static doDashboard(dash: Dicionario | null, reinc: Dicionario | null) {
    const out: Dicionario = this.vazio();
    if (!dash || !dash.dias || !reinc) return out;
    const cod = (v: any) => (/^\s*(\d+)/.exec(String(v || "")) || [])[1] || "";
    const quebras = new Set<any>();
    const comQuebra = new Set<any>();
    for (const e of Object.values<any>(reinc.eventos)) {
      quebras.add(`${e[0]}|${e[1]}|${cod(e[4])}`);
      comQuebra.add(e[0]);
    }
    for (const [dia, r] of Object.entries<any>(dash.dias)) {
      if (!r || !Array.isArray(r.contratos) || !r.contratos.length || !comQuebra.has(dia)) continue;
      const d = this._dicionario();
      const l = [];
      for (const [mascara, login, ctrBruto, cid, , ativ, st, cb] of r.contratos) {
        const ctr = BaseParceiros.chaveContrato(ctrBruto);
        if (!ctr) continue;
        const sit = String(st).toLowerCase() !== "concluído" ? "A" : quebras.has(`${dia}|${ctr}|${cod(cb)}`) ? "N" : "E";
        l.push([ctr, d.de(cb, 80), d.de(ativ, 60), d.de(login, 30), d.de("", 60), d.de(cid, 60), sit, "", d.de("", 20), Number(mascara) || 0]);
      }
      out.dias[dia] = { geradoEm: r.geradoEm || 0, v: 0, segs: Array.isArray(r.segmentos) ? r.segmentos : [], t: d.t, l };
    }
    return out;
  }

  /** Junta duas bases: em cada dia vale o arquivo mais novo; no mesmo arquivo, o mais completo. */
  static mesclar(a: Dicionario | null, b: Dicionario | null) {
    const dias: Dicionario = {};
    for (const h of [a, b]) {
      for (const [dia, r] of Object.entries<any>((h && h.dias) || {})) {
        const x = dias[dia];
        if (!x || r.geradoEm > x.geradoEm || (r.geradoEm === x.geradoEm && r.v > x.v)) dias[dia] = r;
      }
    }
    return { formato: this.FORMATO, versao: this.VERSAO, dias };
  }

  static podar(h: Dicionario, hoje = new Date()) {
    const { manterDias, maxLinhas } = this.conf();
    const limite = new Date(hoje.getTime() - manterDias * 86400000).toISOString().slice(0, 10);
    const dias: Dicionario = {};
    let n = 0;
    for (const d of Object.keys(h.dias).sort().reverse()) {
      n += h.dias[d].l.length;
      if (d < limite || n > maxLinhas) break;
      dias[d] = h.dias[d];
    }
    return { ...h, dias };
  }

  /** Confere uma base lida da nuvem ou do navegador. Devolve a base limpa ou null. */
  static validar(h: Dicionario) {
    if (!h || typeof h !== "object" || h.formato !== this.FORMATO || !h.dias || typeof h.dias !== "object") return null;
    const dias: Dicionario = {};
    for (const [dia, r] of Object.entries<any>(h.dias)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !r || !Array.isArray(r.t) || !Array.isArray(r.l)) continue;
      const t = r.t.slice(0, 50000).map((x: any) => String(x ?? "").slice(0, 80));
      const p = (v: any) => (Number.isInteger(v) && v >= 0 && v < t.length ? v : -1);
      const l = [];
      for (const x of r.l.slice(0, 50000)) {
        if (!Array.isArray(x) || !x[0] || !/^[ENCA]$/.test(x[6])) continue;
        l.push([String(x[0]).slice(0, 40), p(x[1]), p(x[2]), p(x[3]), p(x[4]), p(x[5]), x[6], String(x[7] ?? "").slice(0, 5), p(x[8]), Number(x[9]) || 0]);
      }
      dias[dia] = { geradoEm: Number(r.geradoEm) || 0, v: Number(r.v) || 0, segs: (Array.isArray(r.segs) ? r.segs : []).slice(0, 30).map(String), t, l };
    }
    return { formato: this.FORMATO, versao: this.VERSAO, dias };
  }

  /** Painel: guarda o dia importado (e os dias que o Dashboard tem e a base ainda não). */
  static async registrar(retrato: any, atividades: any, { dashboard = null, reincidentes = null }: Dicionario = {}) {
    const r = this.resumir(retrato, atividades);
    if (!r) return false;
    const novo = this.mesclar(this.doDashboard(dashboard, reincidentes), { dias: { [r.dia]: r.resumo } });
    await ToaStorage.iniciarNuvem();
    // na nuvem quem junta com o que já existe é o próprio gravar (ToaStorage.mesclaDe)
    const base = ToaStorage.nuvem ? novo : this.podar(this.mesclar(this.validar(await ToaStorage.ler("visitas")), novo));
    return ToaStorage.gravar("visitas", base);
  }

  /** Tudo o que as páginas usam: visitas, completadas pelo Dashboard, e as bases de apoio. */
  static async carregar() {
    const [v, d, r] = await Promise.all(["visitas", "dashboard", "reincidentes"].map((k) => ToaStorage.ler(k)));
    const dashboard = Dashboard.validar(d);
    const reincidentes = BaseReincidentes.validar(r);
    return { base: this.mesclar(this.doDashboard(dashboard, reincidentes), this.validar(v)), dashboard, reincidentes };
  }

  // ---------- Consultas ----------

  /** Base -> lista de visitas: { dia, ctr, cb, ativ, login, un, cid, sit, ini, janela, segs: [ids] } */
  static lista(base: Dicionario) {
    const out = [];
    const porMascara = new Map<any, any>();
    for (const [dia, r] of Object.entries<any>(base.dias)) {
      const nomes = r.segs.join();
      const segsDe = (m: number) => {
        const k = `${nomes}|${m}`;
        if (!porMascara.has(k)) porMascara.set(k, r.segs.filter((_: any, i: number) => m & (1 << i)));
        return porMascara.get(k);
      };
      const t = (i: any) => r.t[i] || "";
      for (const x of r.l)
        out.push({ dia, ctr: x[0], cb: t(x[1]), ativ: t(x[2]), login: t(x[3]), un: t(x[4]), cid: t(x[5]), sit: x[6], ini: x[7], janela: t(x[8]), segs: segsDe(x[9]) });
    }
    return out;
  }

  /** Dias entre duas datas "AAAA-MM-DD" (b - a). */
  static entre(a: any, b: any) {
    return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
  }
  static somar(dia: string, n: number) {
    return new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  }

  /** A atividade entra na conta de revisita? (cancelada e tipos ignorados não) */
  static conta(v: Dicionario, conf = this.conf()) {
    if (!conf._ignorar) conf._ignorar = new Set(conf.ignorarAtividades.map((x: any) => BaseReincidentes.normalizar(x)));
    return v.sit !== "C" && !conf._ignorar.has(BaseReincidentes.normalizar(v.ativ));
  }

  /**
   * Junta as atividades por contrato e dia e liga cada visita às vizinhas:
   *  - v.volta = { v, dias }: a próxima visita depois de uma executada;
   *  - v.antes = { v, dias }: a última executada antes desta.
   * Devolve Map contrato -> visitas, da mais antiga para a mais nova.
   */
  static ligar(lista: any) {
    const conf = this.conf();
    const contam = new Map<any, any>(); // tipo|sit -> conta? (poucos tipos, muitas linhas)
    const ordem: Dicionario = { E: 0, N: 1, A: 2 };
    const porCtr = new Map<any, any>();
    for (const v of lista) {
      const k = `${v.sit}|${v.ativ}`;
      if (!contam.has(k)) contam.set(k, this.conta(v, conf));
      if (!contam.get(k)) continue;
      let dias = porCtr.get(v.ctr);
      if (!dias) porCtr.set(v.ctr, (dias = new Map<any, any>()));
      const x = dias.get(v.dia);
      if (!x || ordem[v.sit] < ordem[x.sit]) dias.set(v.dia, v); // a executada representa o dia
    }
    const out = new Map<any, any>();
    for (const [ctr, dias] of porCtr) {
      const vs = [...dias.values()].map((v) => ({ ...v })).sort((a, b) => (a.dia < b.dia ? -1 : 1));
      let ultima: Dicionario | null = null;
      vs.forEach((v, i) => {
        if (ultima) v.antes = { v: ultima, dias: this.entre(ultima.dia, v.dia) };
        if (v.sit === "E") {
          if (vs[i + 1]) v.volta = { v: vs[i + 1], dias: this.entre(v.dia, vs[i + 1].dia) };
          ultima = v;
        }
      });
      out.set(ctr, vs);
    }
    return out;
  }

  /**
   * Taxa de revisita e retornos do último dia.
   * Só entram na taxa as visitas que JÁ completaram o prazo: uma visita de ontem ainda
   * pode voltar, e contá-la deixaria o número melhor do que é.
   * E só as que têm TODOS os dias do prazo guardados: num dia sem arquivo o retorno não
   * aparece, e a taxa ficaria menor do que é. Os dias que faltam vão em "faltam".
   *  filtro(v): segmento, cidade e serviço. por: "primeira" (quem fez a visita) ou "volta" (quem voltou).
   *  dias: os dias guardados na base (Object.keys(base.dias)); sem ele, conta como se não faltasse nenhum.
   */
  static analisar(ligadas: any[], { prazo, filtro = () => true, por = "primeira", hoje = "", dias = null }: any) {
    const conf = this.conf();
    let primeiro = "9999";
    let ultimo = hoje;
    for (const vs of ligadas.values())
      for (const v of vs) {
        if (v.dia < primeiro) primeiro = v.dia;
        if (!hoje && v.dia > ultimo) ultimo = v.dia;
      }
    const out: Dicionario = { ate: "", de: "", executadas: 0, revisitas: 0, tecnicos: [], retornos: [], ultimo, primeiro, faltam: [], foraDaConta: 0 };
    if (!ultimo) return out;
    out.ate = this.somar(ultimo, -prazo);
    const inicio = this.somar(out.ate, -(conf.periodoDias - 1));
    out.de = inicio > primeiro ? inicio : primeiro;
    // dias que faltam na base, do início do período da conta até o último dia
    if (dias) {
      const guardados = new Set(dias);
      for (let d = out.de; d <= ultimo; d = this.somar(d, 1)) if (!guardados.has(d)) out.faltam.push(d);
    }
    const falta = new Set(out.faltam);
    const coberto = new Map<any, any>(); // dia da visita -> todos os dias do prazo estão guardados?
    const temPrazo = (dia: any) => {
      if (!coberto.has(dia)) {
        let ok = true;
        for (let i = 1; i <= prazo && ok; i++) ok = !falta.has(this.somar(dia, i));
        coberto.set(dia, ok);
      }
      return coberto.get(dia);
    };
    const tec = new Map<any, any>();
    const doTec = (login: string) => {
      const k = login || "(sem login)";
      if (!tec.has(k)) tec.set(k, { login: k, executadas: 0, revisitas: 0 });
      return tec.get(k);
    };
    for (const vs of ligadas.values())
      for (const v of vs) {
        if (!filtro(v)) continue;
        if (v.dia === ultimo && v.antes && v.antes.dias <= 30) out.retornos.push(v);
        if (v.sit !== "E" || v.dia < out.de || v.dia > out.ate) continue;
        if (!temPrazo(v.dia)) {
          out.foraDaConta++;
          continue;
        }
        out.executadas++;
        doTec(v.login).executadas++;
        if (v.volta && v.volta.dias <= prazo) {
          out.revisitas++;
          doTec(por === "volta" ? v.volta.v.login : v.login).revisitas++;
        }
      }
    out.tecnicos = [...tec.values()].filter((t) => t.executadas).map((t) => ({ ...t, pct: (t.revisitas * 100) / t.executadas }));
    out.tecnicos.sort((a: any, b: any) => b.pct - a.pct || b.executadas - a.executadas);
    out.retornos.sort((a: any, b: any) => a.antes.dias - b.antes.dias || a.ctr.localeCompare(b.ctr));
    out.pct = out.executadas ? (out.revisitas * 100) / out.executadas : null;
    return out;
  }

  /**
   * Todas as visitas de um contrato, da mais nova para a mais antiga. As quebras antigas
   * que só estão na base de reincidentes (180 dias) entram também.
   */
  static doContrato(ctr: any, lista: any[], reincidentes: Dicionario) {
    const cod = (v: any) => (/^\s*(\d+)/.exec(String(v || "")) || [])[1] || "";
    const vs = lista.filter((v: Dicionario) => v.ctr === ctr).map((v: any) => ({ ...v }));
    const ja = new Set(vs.filter((v: Dicionario) => v.sit !== "E").map((v: Dicionario) => `${v.dia}|${cod(v.cb)}`));
    const dias = new Set(vs.map((v: Dicionario) => v.dia));
    for (const e of Object.values<any>((reincidentes && reincidentes.eventos) || {})) {
      if (e[1] !== ctr || ja.has(`${e[0]}|${cod(e[4])}`)) continue;
      if (dias.has(e[0]) && !cod(e[4])) continue; // cancelada sem código num dia que já está na lista
      ja.add(`${e[0]}|${cod(e[4])}`);
      vs.push({ dia: e[0], ctr, cb: e[4], ativ: "", login: "", un: e[7], cid: e[9], sit: cod(e[4]) ? "N" : "C", ini: "", janela: "", segs: [] });
    }
    const ligadas = this.ligar(vs).get(ctr) || [];
    for (const v of vs) {
      const par = ligadas.find((x: Dicionario) => x.dia === v.dia);
      if (par && par.antes && par.antes.dias <= 30 && this.conta(v)) v.revisita = par.antes;
    }
    return vs.sort((a: Dicionario, b: Dicionario) => (a.dia === b.dia ? (a.ini < b.ini ? 1 : -1) : a.dia < b.dia ? 1 : -1));
  }
}

export { Visitas };
