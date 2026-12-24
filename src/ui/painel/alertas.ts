// Alertas: quais quebras são NOVAS desde o último arquivo do TOA que a pessoa viu.
// Mesmas regras do js/services/Alertas.js do Farol (v6.89):
//  - arquivo mais novo do mesmo dia: novas = as que não estavam nos arquivos anteriores;
//  - primeiro arquivo do dia (nada para comparar): novas = as da última hora antes dele;
//  - arquivo antigo ou de outro dia que já passou: não mexe em nada.
import type { Atividade } from "../types";

export interface EstadoAlertas {
  dia: string;
  gerado: number;
  ids: string[]; // quebras já conhecidas
  novas: string[]; // ainda não vistas
}

const PRIMEIRA_VEZ_MIN = 60;
const CHAVE = "farol.v2.alertas";

export const chaveDe = (a: Atividade) => `${String(a.id || a.ctr || "")}|${String(a.os || "")}`;

/** Hora da baixa em minutos ("12:40" -> 760); sem hora (cancelada) -> null. */
export function minutoDaBaixa(a: Atividade): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(a.fim || "").trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function validar(v: unknown): EstadoAlertas | null {
  const e = v as EstadoAlertas | null;
  return e && typeof e === "object" && typeof e.dia === "string" && Array.isArray(e.ids) && Array.isArray(e.novas) ? e : null;
}

export function registrarAlertas(antes: EstadoAlertas | null, quebras: Atividade[], dia: string, gerado: number, minuto: number | null): EstadoAlertas | null {
  if (!dia) return antes;
  if (antes && (dia < antes.dia || (dia === antes.dia && gerado <= antes.gerado))) return antes;
  const ids = quebras.map(chaveDe);
  if (!antes || antes.dia !== dia) {
    const recentes = quebras.filter((a) => {
      const m = minutoDaBaixa(a);
      return m !== null && minuto !== null && m <= minuto && minuto - m <= PRIMEIRA_VEZ_MIN;
    });
    return { dia, gerado, ids, novas: recentes.map(chaveDe) };
  }
  const conhecidas = new Set(antes.ids);
  const pendentes = new Set(antes.novas);
  // continua nova a que ninguém viu e ainda é quebra; a que foi revertida sai
  return { dia, gerado, ids: [...new Set([...antes.ids, ...ids])], novas: ids.filter((k) => !conhecidas.has(k) || pendentes.has(k)) };
}

/** Da baixa mais recente para a mais antiga; sem hora por último. */
export const maisRecentes = (quebras: Atividade[]) =>
  [...quebras].sort((a, b) => (minutoDaBaixa(b) ?? -1) - (minutoDaBaixa(a) ?? -1) || chaveDe(a).localeCompare(chaveDe(b)));

/** Tira das novas as que a pessoa acabou de ver. */
export function verAlertas(e: EstadoAlertas | null, chaves: string[]): EstadoAlertas | null {
  const vistas = new Set(chaves);
  return e ? { ...e, novas: e.novas.filter((k) => !vistas.has(k)) } : e;
}

export function lerAlertas(): EstadoAlertas | null {
  try {
    return validar(JSON.parse(localStorage.getItem(CHAVE) || "null"));
  } catch {
    return null;
  }
}
export function guardarAlertas(e: EstadoAlertas | null) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(e));
  } catch {
    /* sem localStorage: vale só enquanto a página estiver aberta */
  }
}
