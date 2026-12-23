// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/Alarme.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { ENDERECOS_ALARME, REGRAS_ALARME } from "./enderecos-alarme";
/**
 * Alarme — atividades em ENDEREÇOS DE ALARME (shoppings, empresariais...).
 * A lista fica em js/enderecos-alarme.js. Compara só RUA + NÚMERO (antes do " - "),
 * sem acento e sem pontuação; o bairro e o complemento não importam.
 * As regras de acesso de cada local (Guia de Instalação) ficam em REGRAS_ALARME:
 * dias, horário, se precisa de OS e observação. Atividade num dia ou horário que o
 * local não aceita ganha a.alarmeFora (o motivo).
 */
const Alarme = (() => {
  let indiceCache: Map<any, any> | null = null;
  let fonteCache: [string, string][] | null = null;

  const normalizar = (v: string) =>
    String(v ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, " ")
      .trim();

  /** "AV TANCREDO NEVES, 2915 - CAMINHO ARVORES" -> "AV TANCREDO NEVES 2915" */
  const chave = (endereco: string) => normalizar(String(endereco || "").split(" - ")[0]);

  /** Mapa chave -> nome do empresarial (refeito se a lista mudar). */
  function indice(lista = typeof ENDERECOS_ALARME !== "undefined" ? ENDERECOS_ALARME : []) {
    if (indiceCache && fonteCache === lista) return indiceCache;
    const m = new Map<any, any>();
    for (const linha of lista || []) {
      if (!Array.isArray(linha) || linha.length < 2) continue;
      const k = chave(linha[1]);
      if (k) m.set(k, String(linha[0] || "").trim() || String(linha[1]));
    }
    indiceCache = m;
    fonteCache = lista;
    return m;
  }

  /** Nome do empresarial do endereço (ou ""). */
  const nomeDe = (endereco: any, lista?: any) => indice(lista).get(chave(endereco)) || "";

  // ---------- Regras de acesso ----------
  const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
  const NOME_DIA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

  /** "seg-sab" -> {1..6}; "ter,qui" -> {2,4} */
  function lerDias(txt: any) {
    const set = new Set<any>();
    for (const parte of String(txt || "").toLowerCase().split(",")) {
      const [de, ate] = parte.trim().split("-").map((d) => DIAS.indexOf(normalizar(d).toLowerCase()));
      if (de < 0) continue;
      const fim = ate >= 0 ? ate : de;
      for (let d = de; ; d = (d + 1) % 7) {
        set.add(d);
        if (d === fim) break;
      }
    }
    return set;
  }

  /** "8-11,14-17" -> [[8,11],[14,17]]; "22-5" -> [[22,24],[0,5]] (em horas) */
  function lerHoras(txt: any) {
    const faixas = [];
    for (const parte of String(txt || "").split(",")) {
      const m = /^\s*(\d{1,2}(?:[.:]\d{1,2})?)\s*-\s*(\d{1,2}(?:[.:]\d{1,2})?)\s*$/.exec(parte);
      if (!m) continue;
      const h = (v: string) => {
        const [hh, mm] = v.split(/[.:]/);
        return Number(hh) + (Number(mm) || 0) / 60;
      };
      const ini = h(m[1]);
      const fim = h(m[2]);
      if (fim > ini) faixas.push([ini, fim]);
      else faixas.push([ini, 24], [0, fim]);
    }
    return faixas;
  }

  /** Regra do local (com a variante do complemento, ex.: lojas do térreo), ou null. */
  function regraDe(nome: any, compl = "", regras: any = typeof REGRAS_ALARME !== "undefined" ? REGRAS_ALARME : {}) {
    const base = nome && regras ? regras[nome] : null;
    if (!base) return null;
    const c = normalizar(compl);
    const v = (base.variantes || []).find((x: Dicionario) => x.complemento && new RegExp(`\\b(${x.complemento})\\b`).test(c));
    return v ? { ...base, ...v, variantes: undefined } : base;
  }

  /** "16/11/26" ou "16/11/2026" -> 0 (dom) .. 6 (sáb), ou null */
  function diaDaSemana(data: any): number | null {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(data || ""));
    if (!m) return null;
    const ano = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(ano, Number(m[2]) - 1, Number(m[1]));
    return Number.isNaN(d.getTime()) ? null : d.getDay();
  }

  /** Horário da atividade em horas: a hora prevista (Janela de Serviço) ou a janela agendada. */
  function horarioDe(a: Dicionario) {
    const hm = /(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/.exec(a.janelaHora || "");
    if (hm) {
      const ini = Number(hm[1]) + Number(hm[2]) / 60;
      let fim = Number(hm[3]) + Number(hm[4]) / 60;
      if (fim <= ini) fim += 24;
      return { ini, fim, txt: `${hm[1]}:${hm[2]}–${hm[3]}:${hm[4]}` };
    }
    const j = /^(\d{1,2})\s*-\s*(\d{1,2})/.exec(a.janela || "");
    if (j) {
      const ini = Number(j[1]);
      let fim = Number(j[2]);
      if (fim <= ini) fim += 24;
      return { ini, fim, txt: `janela ${j[1]}h–${j[2]}h` };
    }
    return null;
  }

  const cruza = (h: Dicionario, [ini, fim]: number[]) => (h.ini < fim && h.fim > ini) || (h.ini + 24 < fim && h.fim + 24 > ini) || (h.ini - 24 < fim && h.fim - 24 > ini);

  /** Motivo de a atividade estar FORA da regra do local, ou "" (dentro ou sem dados). */
  function foraDaRegra(a: Dicionario, regra: Dicionario) {
    if (!regra || !Array.isArray(regra.acesso) || !regra.acesso.length) return "";
    const dia = diaDaSemana(a.data);
    const h = horarioDe(a);
    if (dia === null && !h) return "";
    const doDia = dia === null ? regra.acesso : regra.acesso.filter((r: Dicionario) => lerDias(r.dias).has(dia));
    if (!doDia.length) return `${NOME_DIA[dia as number]}: o local só aceita ${regra.texto}`;
    if (!h) return "";
    const ok = doDia.some((r: Dicionario) => lerHoras(r.horas).some((f) => cruza(h, f)));
    return ok ? "" : `${h.txt}${dia === null ? "" : ` (${NOME_DIA[dia].toLowerCase()})`}: o local só aceita ${regra.texto}`;
  }

  /** "Seg a sáb · após 17h · OS: NÃO · observação" */
  function textoRegra(regra: Dicionario) {
    if (!regra) return "";
    return [regra.local && `(${regra.local})`, regra.texto, `OS: ${regra.os ? "SIM" : "NÃO"}`, regra.obs].filter(Boolean).join(" · ");
  }

  /**
   * Marca nas atividades: a.alarme (nome do local), a.alarmeRegra (texto da regra),
   * a.alarmeOs (precisa de OS) e a.alarmeFora (motivo, se cair fora da regra).
   */
  function marcar(atividades: any, lista: any, regras: Dicionario | null) {
    const ind = indice(lista);
    for (const a of atividades) {
      const n = ind.get(chave(a.end));
      delete a.alarmeRegra;
      delete a.alarmeOs;
      delete a.alarmeFora;
      if (!n) {
        delete a.alarme;
        continue;
      }
      a.alarme = n;
      const r = regraDe(n, a.compl, regras);
      if (!r) continue;
      a.alarmeRegra = textoRegra(r);
      if (r.os) a.alarmeOs = true;
      const fora = foraDaRegra(a, r);
      if (fora) a.alarmeFora = fora;
    }
    return atividades;
  }

  const total = (lista: any) => new Set(indice(lista).values()).size;

  return { chave, nomeDe, marcar, total, indice, regraDe, textoRegra, foraDaRegra, lerDias, lerHoras, diaDaSemana };
})();

export { Alarme };
