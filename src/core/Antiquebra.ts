// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/Antiquebra.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
/**
 * Antiquebra — lê o CSV exportado do sistema Antiquebra ("% de Quebras Cadastradas")
 * e monta o ranking de U.N por % de quebras NÃO cadastradas.
 *
 * O CSV vem somado por mês × segmento × … × U.N × login × tipo ("Responsável" =
 * QUEBRA COMERCIAL / QUEBRA TECNICA), com "Vol. Quebras" e "Vol. Quebras Cad.".
 * Não traz número de O.S nem data: o detalhe máximo é o técnico no mês.
 *
 * Base guardada (nuvem tipo "antiquebra"):
 *   { formato, meses: { "DEZ/26": { arquivo:{nome,modificadoEm}, importadoEm, linhas:[[...]] } } }
 *   linha = [seg, regional, cluster, uf, cidade, un, login, tipo, vol, cad]
 * Ao juntar, cada mês fica com a importação mais nova.
 */
const Antiquebra = (() => {

  const FORMATO = "farol-antiquebra";
  const COLUNAS = [
    { k: "mes", h: "Mês" },
    { k: "seg", h: "Segmento" },
    { k: "reg", h: "Regional", opcional: true },
    { k: "cluster", h: "Cluster", opcional: true },
    { k: "uf", h: "UF", opcional: true },
    { k: "cid", h: "Cidade", opcional: true },
    { k: "un", h: "UN" },
    { k: "login", h: "Login Técnico" },
    { k: "tipo", h: "Responsável", opcional: true },
    { k: "vol", h: "Vol. Quebras" },
    { k: "cad", h: "Vol. Quebras Cad." },
  ];
  const ORDEM_LINHA = ["seg", "reg", "cluster", "uf", "cid", "un", "login", "tipo", "vol", "cad"];
  const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

  const norm = (s: string) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/^﻿/, "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

  /** CSV -> matriz de células (aspas, ; , ou TAB, CRLF). */
  function celulas(texto: any) {
    const t = String(texto || "").replace(/^﻿/, "");
    const primeira = t.split(/\r?\n/, 1)[0] || "";
    const conta = (c: string) => primeira.split(c).length;
    const sep = [";", "\t", ","].reduce((a, b) => (conta(b) > conta(a) ? b : a), ";");
    const linhas = [];
    let linha = [];
    let cel = "";
    let aspas = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (aspas) {
        if (c === '"') {
          if (t[i + 1] === '"') {
            cel += '"';
            i++;
          } else aspas = false;
        } else cel += c;
      } else if (c === '"') aspas = true;
      else if (c === sep) {
        linha.push(cel);
        cel = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && t[i + 1] === "\n") i++;
        linha.push(cel);
        linhas.push(linha);
        linha = [];
        cel = "";
      } else cel += c;
    }
    if (cel !== "" || linha.length) {
      linha.push(cel);
      linhas.push(linha);
    }
    return linhas.filter((l) => l.some((x) => String(x).trim() !== ""));
  }

  const inteiro = (v: any) => {
    const n = parseInt(String(v ?? "").replace(/\./g, "").trim(), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  /**
   * Texto do CSV -> { meses } (só os meses que vieram no arquivo).
   * Lança erro se faltar coluna obrigatória.
   */
  function lerCsv(texto: any, arquivo: Dicionario = {}) {
    const m = celulas(texto);
    if (!m.length) throw new Error("O arquivo está vazio.");
    const cab = m[0].map(norm);
    const idx: Dicionario = {};
    const faltando = [];
    for (const c of COLUNAS) {
      const i = cab.indexOf(norm(c.h));
      if (i >= 0) idx[c.k] = i;
      else if (!c.opcional) faltando.push(c.h);
    }
    if (faltando.length)
      throw new Error(`Não parece o CSV do Antiquebra (% de Quebras Cadastradas): faltam as colunas ${faltando.join(", ")}.`);
    const meses: Dicionario = {};
    const agora = Date.now();
    for (let r = 1; r < m.length; r++) {
      const l = m[r];
      const mes = String(l[idx.mes] ?? "").trim().toUpperCase();
      if (!mes) continue;
      const o: Dicionario = {};
      for (const k of ORDEM_LINHA) o[k] = idx[k] === undefined ? "" : String(l[idx[k]] ?? "").trim();
      o.login = o.login.toUpperCase();
      o.vol = inteiro(o.vol);
      o.cad = Math.min(inteiro(o.cad), o.vol);
      if (!o.vol) continue;
      if (!meses[mes])
        meses[mes] = {
          arquivo: { nome: String(arquivo.nome || ""), modificadoEm: Number(arquivo.modificadoEm) || 0 },
          importadoEm: agora,
          linhas: [],
        };
      meses[mes].linhas.push(ORDEM_LINHA.map((k) => o[k]));
    }
    if (!Object.keys(meses).length) throw new Error("O CSV não tem nenhuma linha com quebras.");
    return montar(meses);
  }

  function montar(meses: Dicionario) {
    return { formato: FORMATO, meses: meses || {} };
  }

  function validar(b: Dicionario) {
    return !!(b && b.formato === FORMATO && b.meses && typeof b.meses === "object");
  }

  /** Junta duas bases: em cada mês fica a importação mais nova. */
  function mesclar(atual: Dicionario, novos: Dicionario) {
    if (!validar(atual)) return validar(novos) ? novos : montar({});
    if (!validar(novos)) return atual;
    const meses = { ...atual.meses };
    for (const [mes, v] of Object.entries<any>(novos.meses)) {
      const a = meses[mes];
      if (!a || (v.importadoEm || 0) >= (a.importadoEm || 0)) meses[mes] = v;
    }
    return montar(meses);
  }

  /** "DEZ/26" -> número para ordenar (mais novo = maior). */
  function chaveMes(mes: string) {
    const [nome, ano] = String(mes).toUpperCase().split("/");
    const i = MESES.indexOf((nome || "").slice(0, 3));
    const a = parseInt(ano, 10);
    return (Number.isFinite(a) ? (a < 100 ? 2000 + a : a) : 0) * 100 + (i >= 0 ? i + 1 : 0);
  }

  /** Meses da base, do mais novo para o mais antigo. */
  function meses(b: Dicionario) {
    return validar(b) ? Object.keys(b.meses).sort((x, y) => chaveMes(y) - chaveMes(x)) : [];
  }

  /** Linhas de um mês como objetos. */
  function linhasDoMes(b: Dicionario, mes: any) {
    const m = validar(b) && b.meses[mes];
    if (!m) return [];
    return m.linhas.map((l: any[]) => {
      const o: Dicionario = {};
      ORDEM_LINHA.forEach((k, i) => (o[k] = l[i]));
      return o;
    });
  }

  /** "QUEBRA COMERCIAL" -> "Comercial". */
  function rotuloTipo(t: any) {
    const s = norm(t).replace(/^quebra\s+/, "");
    if (!s) return "(sem tipo)";
    if (s.startsWith("comerc")) return "Comercial";
    if (s.startsWith("tecn")) return "Técnica";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /** filtros: { campo: valor } (valor "" = todos). */
  function filtrar(lista: any[], filtros: Dicionario = {}) {
    const ativos = Object.entries<any>(filtros).filter(([, v]) => v !== "" && v != null);
    if (!ativos.length) return lista;
    return lista.filter((o: Dicionario) => ativos.every(([k, v]) => (k === "tipo" ? rotuloTipo(o.tipo) : o[k]) === v));
  }

  /** Valores distintos de um campo (para os filtros). */
  function opcoes(lista: any[], campo: string) {
    const s = new Set(lista.map((o: Dicionario) => (campo === "tipo" ? rotuloTipo(o.tipo) : o[campo])).filter(Boolean));
    return [...s].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }

  const pct = (parte: number, total: number) => (total ? (parte * 100) / total : 0);

  function total(lista: any) {
    let vol = 0;
    let cad = 0;
    for (const o of lista) {
      vol += o.vol;
      cad += o.cad;
    }
    return { vol, cad, falta: vol - cad, pctCad: pct(cad, vol), pctNao: pct(vol - cad, vol) };
  }

  /**
   * Ranking de U.N. Cada U.N traz os técnicos (login) somados entre os tipos,
   * com a quebra por tipo (Comercial/Técnica).
   * ordem: "pct" (% não cadastrado), "falta" (qtd não cadastrada) ou "vol".
   */
  function porUn(lista: any, ordem = "pct") {
    const uns = new Map<any, any>();
    for (const o of lista) {
      const chave = o.un || "(sem U.N)";
      let u = uns.get(chave);
      if (!u) uns.set(chave, (u = { un: chave, vol: 0, cad: 0, cidades: new Set<any>(), tecs: new Map<any, any>() }));
      u.vol += o.vol;
      u.cad += o.cad;
      if (o.cid) u.cidades.add(o.cid);
      let t = u.tecs.get(o.login);
      if (!t) u.tecs.set(o.login, (t = { login: o.login, vol: 0, cad: 0, tipos: {} }));
      t.vol += o.vol;
      t.cad += o.cad;
      const tp = rotuloTipo(o.tipo);
      const x = (t.tipos[tp] = t.tipos[tp] || { vol: 0, cad: 0 });
      x.vol += o.vol;
      x.cad += o.cad;
    }
    const lista2 = [...uns.values()].map((u) => {
      const tecnicos = [...u.tecs.values()]
        .map((t) => ({ ...t, falta: t.vol - t.cad, pctNao: pct(t.vol - t.cad, t.vol) }))
        .sort((a, b) => b.falta - a.falta || b.pctNao - a.pctNao || b.vol - a.vol || a.login.localeCompare(b.login));
      return {
        un: u.un,
        vol: u.vol,
        cad: u.cad,
        falta: u.vol - u.cad,
        pctNao: pct(u.vol - u.cad, u.vol),
        pctCad: pct(u.cad, u.vol),
        cidades: [...u.cidades].sort(),
        tecnicos,
        pendentes: tecnicos.filter((t) => t.falta > 0).length,
      };
    });
    const cmp = {
      pct: (a: Dicionario, b: Dicionario) => b.pctNao - a.pctNao || b.falta - a.falta || b.vol - a.vol,
      falta: (a: Dicionario, b: Dicionario) => b.falta - a.falta || b.pctNao - a.pctNao || b.vol - a.vol,
      vol: (a: Dicionario, b: Dicionario) => b.vol - a.vol || b.pctNao - a.pctNao,
    }[ordem] || ((a: Dicionario, b: Dicionario) => b.pctNao - a.pctNao);
    return lista2.sort((a, b) => cmp(a, b) || a.un.localeCompare(b.un, "pt-BR"));
  }

  /** Faixa de cor pelo % NÃO cadastrado. */
  function faixa(pctNao: number) {
    if (pctNao <= 0) return "ok";
    if (pctNao <= 10) return "atencao";
    if (pctNao <= 25) return "alerta";
    return "critico";
  }

  return { FORMATO, COLUNAS, celulas, lerCsv, montar, validar, mesclar, chaveMes, meses, linhasDoMes, rotuloTipo, filtrar, opcoes, total, porUn, faixa };
})();

export { Antiquebra };
