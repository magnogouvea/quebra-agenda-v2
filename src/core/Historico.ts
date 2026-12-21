// CONVERTIDO para TypeScript a partir do Farol (js/services/Historico.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e o script avisa quando ele muda lá (aí a mudança tem
// de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes dele
// (npm run test:farol) conferem.
import { CONFIG } from "./config.js";
import { QuebraService } from "./QuebraService.js";
import { ToaLeitor } from "./ToaLeitor.js";
import { agruparPor } from "./utils.js";

/** [total, concluídas, quebras, revertidas] */
export type Numeros = [number, number, number, number];
/** chave (regional, subcluster, U.N, login) -> números */
export type MapaNumeros = Record<string, Numeros>;

export interface ResumoSegmento {
  regionais: MapaNumeros;
  subcluster: MapaNumeros;
  un: MapaNumeros;
  login: MapaNumeros;
}

export interface ResumoDia {
  dia: string; // "2026-11-09"
  geradoEm: number; // quando o arquivo foi gerado no TOA (ms)
  segmentos: Record<string, ResumoSegmento>;
}

export interface HistoricoDados {
  formato: string;
  versao: number;
  dias: Record<string, ResumoDia>;
}

/** O mínimo que o resumo usa de cada atividade. */
interface AtividadeResumo {
  concl?: boolean;
  quebra?: boolean;
  revertida?: boolean;
  regional?: string;
  [campo: string]: unknown;
}

/** O mínimo que o resumo usa do retrato (arquivo do TOA lido). */
interface RetratoResumo {
  dataRef?: string;
  arquivo: { modificadoEm: number };
}

interface ConfigHistorico {
  regiao: string;
  segmentos: { id: string }[];
}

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
export class Historico {
  static get FORMATO(): string {
    return "quebra-agenda-historico";
  }

  /** "09/11/26" -> "2026-11-09" (ou "" se não for uma data) */
  static diaIso(dataRef: string | null | undefined, geradoEm?: number): string {
    if (geradoEm) dataRef = ToaLeitor.corrigirData(dataRef, geradoEm);
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(dataRef || "").trim());
    if (!m) return "";
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }

  /** "2026-11-09" -> "09/11" */
  static rotuloDia(iso: string): string {
    const [, m, d] = String(iso).split("-");
    return `${d}/${m}`;
  }

  static _numeros(lista: AtividadeResumo[]): Numeros {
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

  static _porCampo(lista: AtividadeResumo[], campo: string, soComConcluidas = false): MapaNumeros {
    const out: MapaNumeros = {};
    const grupos: Map<string, AtividadeResumo[]> = agruparPor(lista, (a: AtividadeResumo) => a[campo] || "");
    for (const [chave, itens] of grupos) {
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
  static resumir(retrato: RetratoResumo, todas: AtividadeResumo[], cfg: ConfigHistorico = CONFIG): ResumoDia | null {
    const dia = this.diaIso(retrato.dataRef, retrato.arquivo && retrato.arquivo.modificadoEm);
    if (!dia) return null;
    const segmentos: Record<string, ResumoSegmento> = {};
    for (const seg of cfg.segmentos) {
      const lista: AtividadeResumo[] = QuebraService.aplicarSegmento(todas, seg);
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

  static vazio(): HistoricoDados {
    return { formato: this.FORMATO, versao: 1, dias: {} };
  }

  /** Junta dois históricos: em cada dia vale o resumo do arquivo gerado mais tarde. */
  static mesclar(a: Partial<HistoricoDados> | null | undefined, b: Partial<HistoricoDados> | null | undefined): HistoricoDados {
    const dias: Record<string, ResumoDia> = {};
    for (const h of [a, b]) {
      if (!h || !h.dias) continue;
      for (const [dia, r] of Object.entries(h.dias)) {
        if (!dias[dia] || (r.geradoEm || 0) > (dias[dia].geradoEm || 0)) dias[dia] = r;
      }
    }
    return { formato: this.FORMATO, versao: 1, dias };
  }

  static podar(h: HistoricoDados, manterDias: number, hoje: Date = new Date()): HistoricoDados {
    const limite = new Date(hoje.getTime() - manterDias * 86400000).toISOString().slice(0, 10);
    const dias: Record<string, ResumoDia> = {};
    for (const [dia, r] of Object.entries(h.dias)) if (dia >= limite) dias[dia] = r;
    return { ...h, dias };
  }

  static adicionar(h: HistoricoDados | null | undefined, resumo: ResumoDia | null | undefined): HistoricoDados {
    if (!resumo) return h || this.vazio();
    return this.mesclar(h || this.vazio(), { dias: { [resumo.dia]: resumo } });
  }

  /** Confere um histórico lido da pasta ou do navegador. Devolve o histórico limpo ou null. */
  static validar(h: unknown): HistoricoDados | null {
    const bruto = h as { formato?: unknown; dias?: unknown } | null;
    if (!bruto || typeof bruto !== "object" || bruto.formato !== this.FORMATO || !bruto.dias || typeof bruto.dias !== "object")
      return null;
    const nums = (v: unknown): Numeros =>
      Array.isArray(v) ? (v.slice(0, 4).map((x) => Math.max(0, Math.floor(Number(x) || 0))) as Numeros) : [0, 0, 0, 0];
    const mapa = (o: unknown): MapaNumeros => {
      const out: MapaNumeros = {};
      if (!o || typeof o !== "object") return out;
      let n = 0;
      for (const [k, v] of Object.entries(o)) {
        if (++n > 5000 || k === "__proto__" || k === "constructor" || k === "prototype") continue;
        out[String(k).slice(0, 80)] = nums(v);
      }
      return out;
    };
    const dias: Record<string, ResumoDia> = {};
    const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    for (const [dia, r] of Object.entries(bruto.dias as Record<string, any>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !r || typeof r !== "object") continue;
      // dia gravado com a data invertida (formato americano) por versões antigas: corrige
      const [aa, mm, dd] = dia.split("-");
      const diaCerto = Number(r.geradoEm) ? this.diaIso(`${dd}/${mm}/${aa}`, Number(r.geradoEm)) : dia;
      if (diaCerto > amanha) continue; // dia no futuro: data errada, descarta
      if (dias[diaCerto] && dias[diaCerto].geradoEm >= (Number(r.geradoEm) || 0)) continue; // vale o gerado mais tarde
      const segmentos: Record<string, ResumoSegmento> = {};
      for (const seg of CONFIG.segmentos as { id: string }[]) {
        const s = r.segmentos && r.segmentos[seg.id];
        if (!s) continue;
        segmentos[seg.id] = { regionais: mapa(s.regionais), subcluster: mapa(s.subcluster), un: mapa(s.un), login: mapa(s.login) };
      }
      dias[diaCerto] = { dia: diaCerto, geradoEm: Number(r.geradoEm) || 0, segmentos };
    }
    return { formato: this.FORMATO, versao: 1, dias };
  }

  static assinatura(h: HistoricoDados | null | undefined): string {
    if (!h) return "";
    return Object.entries(h.dias)
      .map(([d, r]) => `${d}:${r.geradoEm}`)
      .sort()
      .join(",");
  }

  /** Dias em ordem, os últimos "n" */
  static ultimosDias(h: HistoricoDados | null | undefined, n = 30): string[] {
    return Object.keys((h && h.dias) || {})
      .sort()
      .slice(-n);
  }

  /** Soma [total, concl, quebras, rev] de uma chave (ex.: login) ao longo dos dias */
  // "PME+CONSUMO" (aba combinada): soma PME e Consumo, que são disjuntos (uma atividade
  // está só num dos dois), então somar os dois dá o combinado certinho.
  static idsSegmento(segId: string): string[] {
    return segId === "PME+CONSUMO" ? ["PME", "CONSUMO"] : [segId];
  }

  static somar(h: HistoricoDados, dias: string[], segId: string, grupo: keyof ResumoSegmento, chave: string): Numeros {
    const ids = this.idsSegmento(segId);
    const t: Numeros = [0, 0, 0, 0];
    for (const d of dias)
      for (const id of ids) {
        const v = h.dias[d]?.segmentos?.[id]?.[grupo]?.[chave];
        if (v) for (let i = 0; i < 4; i++) t[i] += v[i] || 0;
      }
    return t;
  }

  /** Números da regional principal num dia (soma das regionais = a principal) */
  static daRegional(h: HistoricoDados, dia: string, segId: string, regional: string): Numeros | null {
    const ids = this.idsSegmento(segId);
    if (ids.length === 1) return h.dias[dia]?.segmentos?.[ids[0]]?.regionais?.[regional] || null;
    const t: Numeros = [0, 0, 0, 0];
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
