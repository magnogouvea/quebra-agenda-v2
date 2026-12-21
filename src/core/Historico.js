// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v6.77 (js/services/Historico.js).
// Não edite à mão: mude no Farol e rode o script de novo.
/* eslint-disable */
// @ts-nocheck
import { CONFIG } from "./config.js";
import { QuebraService } from "./QuebraService.js";
import { ToaLeitor } from "./ToaLeitor.js";
import { agruparPor } from "./utils.js";
/**
 * Historico — guarda um RESUMO de cada dia (não as atividades), para mostrar a
 * evolução: QB% dia a dia, "hoje × dia anterior", regionais e técnicos.
 *
 *  - Um resumo por dia (o do arquivo do TOA gerado mais tarde naquele dia).
 *  - Números guardados como [total, concluídas, quebras, revertidas].
 *  - Por segmento: todas as regionais; e, da regional principal, subcluster,
 *    U.N e login do técnico (só login: LGPD).
 *  - Dias mais antigos que CONFIG.historicoDias são descartados.
 *
 * Formato: { formato, versao, dias: { "2026-11-09": resumo, ... } }
 */
class Historico {
  static get FORMATO() {
    return "quebra-agenda-historico";
  }

  /** "09/11/26" -> "2026-11-09" (ou "" se não for uma data) */
  static diaIso(dataRef, geradoEm) {
    if (geradoEm) dataRef = ToaLeitor.corrigirData(dataRef, geradoEm);
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(dataRef || "").trim());
    if (!m) return "";
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }

  /** "2026-11-09" -> "09/11" */
  static rotuloDia(iso) {
    const [, m, d] = String(iso).split("-");
    return `${d}/${m}`;
  }

  static _numeros(lista) {
    let c = 0;
    let q = 0;
    let r = 0;
    for (const a of lista) {
      if (a.concl) c++;
      if (a.quebra) q++;
      if (a.revertida) r++;
    }
    return [lista.length, c, q, r];
  }

  static _porCampo(lista, campo, soComConcluidas = false) {
    const out = {};
    for (const [chave, itens] of agruparPor(lista, (a) => a[campo] || "")) {
      if (!chave) continue;
      const n = this._numeros(itens);
      if (soComConcluidas && !n[1]) continue;
      out[chave] = n;
    }
    return out;
  }

  /**
   * Resumo do dia a partir das atividades já tratadas (sem as repetidas).
   * todas: atividades de todas as regionais.
   */
  static resumir(retrato, todas, cfg = CONFIG) {
    const dia = this.diaIso(retrato.dataRef, retrato.arquivo && retrato.arquivo.modificadoEm);
    if (!dia) return null;
    const segmentos = {};
    for (const seg of cfg.segmentos) {
      const lista = QuebraService.aplicarSegmento(todas, seg);
      const principal = lista.filter((a) => a.regional === cfg.regiao);
      segmentos[seg.id] = {
        regionais: this._porCampo(lista, "regional"),
        subcluster: this._porCampo(principal, "subcluster"),
        un: this._porCampo(principal, "un", true),
        login: this._porCampo(principal, "login", true),
      };
    }
    return { dia, geradoEm: retrato.arquivo.modificadoEm, segmentos };
  }

  static vazio() {
    return { formato: this.FORMATO, versao: 1, dias: {} };
  }

  /** Junta dois históricos: em cada dia vale o resumo do arquivo gerado mais tarde. */
  static mesclar(a, b) {
    const dias = {};
    for (const h of [a, b]) {
      if (!h || !h.dias) continue;
      for (const [dia, r] of Object.entries(h.dias)) {
        if (!dias[dia] || (r.geradoEm || 0) > (dias[dia].geradoEm || 0)) dias[dia] = r;
      }
    }
    return { formato: this.FORMATO, versao: 1, dias };
  }

  static podar(h, manterDias, hoje = new Date()) {
    const limite = new Date(hoje.getTime() - manterDias * 86400000).toISOString().slice(0, 10);
    const dias = {};
    for (const [dia, r] of Object.entries(h.dias)) if (dia >= limite) dias[dia] = r;
    return { ...h, dias };
  }

  static adicionar(h, resumo) {
    if (!resumo) return h || this.vazio();
    return this.mesclar(h || this.vazio(), { dias: { [resumo.dia]: resumo } });
  }

  /** Confere um histórico lido da pasta ou do navegador. Devolve o histórico limpo ou null. */
  static validar(h) {
    if (!h || typeof h !== "object" || h.formato !== this.FORMATO || !h.dias || typeof h.dias !== "object") return null;
    const nums = (v) => (Array.isArray(v) ? v.slice(0, 4).map((x) => Math.max(0, Math.floor(Number(x) || 0))) : [0, 0, 0, 0]);
    const mapa = (o) => {
      const out = {};
      if (!o || typeof o !== "object") return out;
      let n = 0;
      for (const [k, v] of Object.entries(o)) {
        if (++n > 5000 || k === "__proto__" || k === "constructor" || k === "prototype") continue;
        out[String(k).slice(0, 80)] = nums(v);
      }
      return out;
    };
    const dias = {};
    const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    for (const [dia, r] of Object.entries(h.dias)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !r || typeof r !== "object") continue;
      // dia gravado com a data invertida (formato americano) por versões antigas: corrige
      const [aa, mm, dd] = dia.split("-");
      const diaCerto = Number(r.geradoEm) ? this.diaIso(`${dd}/${mm}/${aa}`, Number(r.geradoEm)) : dia;
      if (diaCerto > amanha) continue; // dia no futuro: data errada, descarta
      if (dias[diaCerto] && dias[diaCerto].geradoEm >= (Number(r.geradoEm) || 0)) continue; // vale o gerado mais tarde
      const segmentos = {};
      for (const seg of CONFIG.segmentos) {
        const s = r.segmentos && r.segmentos[seg.id];
        if (!s) continue;
        segmentos[seg.id] = { regionais: mapa(s.regionais), subcluster: mapa(s.subcluster), un: mapa(s.un), login: mapa(s.login) };
      }
      dias[diaCerto] = { dia: diaCerto, geradoEm: Number(r.geradoEm) || 0, segmentos };
    }
    return { formato: this.FORMATO, versao: 1, dias };
  }

  static assinatura(h) {
    if (!h) return "";
    return Object.entries(h.dias)
      .map(([d, r]) => `${d}:${r.geradoEm}`)
      .sort()
      .join(",");
  }

  /** Dias em ordem, os últimos "n" */
  static ultimosDias(h, n = 30) {
    return Object.keys((h && h.dias) || {})
      .sort()
      .slice(-n);
  }

  /** Soma [total, concl, quebras, rev] de uma chave (ex.: login) ao longo dos dias */
  // "PME+CONSUMO" (aba combinada): soma PME e Consumo, que são disjuntos (uma atividade
  // está só num dos dois), então somar os dois dá o combinado certinho.
  static idsSegmento(segId) {
    return segId === "PME+CONSUMO" ? ["PME", "CONSUMO"] : [segId];
  }

  static somar(h, dias, segId, grupo, chave) {
    const ids = this.idsSegmento(segId);
    const t = [0, 0, 0, 0];
    for (const d of dias)
      for (const id of ids) {
        const v = h.dias[d]?.segmentos?.[id]?.[grupo]?.[chave];
        if (v) for (let i = 0; i < 4; i++) t[i] += v[i] || 0;
      }
    return t;
  }

  /** Números da regional principal num dia (soma das regionais = a principal) */
  static daRegional(h, dia, segId, regional) {
    const ids = this.idsSegmento(segId);
    if (ids.length === 1) return h.dias[dia]?.segmentos?.[ids[0]]?.regionais?.[regional] || null;
    const t = [0, 0, 0, 0];
    let achou = false;
    for (const id of ids) {
      const v = h.dias[dia]?.segmentos?.[id]?.regionais?.[regional];
      if (v) {
        achou = true;
        for (let i = 0; i < 4; i++) t[i] += v[i] || 0;
      }
    }
    return achou ? t : null;
  }
}

export { Historico };
