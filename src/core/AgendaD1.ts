// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/AgendaD1.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { Alarme } from "./Alarme";
import { Antiquebra } from "./Antiquebra";
import { CONFIG } from "./config";
/**
 * AgendaD1 — a agenda de AMANHÃ (CSV de agendamentos) com a nota de RISCO de quebra
 * de cada contrato, para tirar da agenda / confirmar antes de mandar o técnico.
 *
 * O CSV (";", ANSI) traz uma linha por O.S: Periodo, Segmento, CONTRATO, OS ID, Tipo OS,
 * Logradouro, Bairro, CEP, Node, Cidade, Data Agendamento, Data Atendimento (venda)…
 * O NOME DO CLIENTE NÃO É GUARDADO (LGPD): a leitura descarta a coluna.
 *
 * Sinais (pesos calibrados com a agenda de 11/12 × o que quebrou no TOA de 11/12):
 *  - venda antiga: 15+ dias entre a venda e o agendamento (quebrou 64%), 8–14 dias (39%);
 *  - construção MDU GPON (83%);
 *  - contrato que já quebrou antes / endereço que já quebrou com outro contrato
 *    (base de reincidentes);
 *  - node com quebra de ESTRUTURA nos últimos dias (Dashboard);
 *  - endereço de alarme (regras de acesso); segmento "SEM SEGMENTO" (35%).
 *
 * Base guardada (nuvem tipo "agendad1"): { formato, arquivo, importadoEm, linhas:[[...]] }
 *   linha = CAMPOS (abaixo). Vale sempre a importação mais nova.
 */
const AgendaD1 = (() => {

  const FORMATO = "farol-agenda-d1";
  const COLUNAS = [
    { k: "periodo", h: "Periodo" },
    { k: "seg", h: "Segmento", opcional: true },
    { k: "ctr", h: "CONTRATO" },
    { k: "os", h: "OS ID", opcional: true },
    { k: "tipo", h: "Tipo OS", opcional: true },
    { k: "logr", h: "Logradouro" },
    { k: "bairro", h: "Bairro", opcional: true },
    { k: "cep", h: "CEP", opcional: true },
    { k: "node", h: "Node", opcional: true },
    { k: "area", h: "Area Despacho", opcional: true },
    { k: "cid", h: "Cidade", opcional: true },
    { k: "dataAg", h: "Data Agendamento" },
    { k: "dataAt", h: "Data Atendimento", opcional: true },
    { k: "classe", h: "Classe", opcional: true },
    { k: "produto", h: "Produto", opcional: true },
  ];
  const CAMPOS = COLUNAS.map((c) => c.k);

  // Códigos de quebra de ESTRUTURA (rede/tubulação/prédio): pedem viabilidade antes
  const RE_ESTRUTURA = /^\s*(2\d\d|305|316|110|112|128|143|144)\b/;
  // Códigos do CLIENTE: pedem confirmação de presença/interesse
  const RE_CLIENTE = /^\s*(101|106|107|125|302|306|312)\b/;

  const norm = (s: string) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, " ")
      .trim();
  const normCab = (s: string) => norm(String(s ?? "").replace(/^\uFEFF/, ""));

  /** CSV -> matriz (aspas, ; , TAB). */
  function celulas(texto: any) {
    if (typeof Antiquebra !== "undefined" && Antiquebra.celulas) return Antiquebra.celulas(texto);
    return String(texto || "")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((l) => l.split(";"));
  }

  const chaveCtr = (v: string) => {
    let s = String(v ?? "").trim().replace(/\.0+$/, "").replace(/\s+/g, "");
    if (/^\d+$/.test(s)) s = s.replace(/^0+(?=\d)/, "");
    return s.slice(0, 40);
  };

  /** "11/12/2026" ou "11/12/2026 07:47:26" -> "2026-12-11" (ou ""). */
  function iso(d: any) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(d || "").trim());
    if (!m) return "";
    const ano = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${ano}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  }
  const diasEntre = (a: string, b: string) => (a && b ? Math.round((Date.parse(b + "T12:00:00") - Date.parse(a + "T12:00:00")) / 86400000) : null);

  /** Texto do CSV -> base { formato, arquivo, importadoEm, linhas }. */
  function lerCsv(texto: any, arquivo: Dicionario = {}) {
    const m = celulas(texto);
    if (!m.length) throw new Error("O arquivo está vazio.");
    // cabeçalho: a 1ª linha (entre as 5 primeiras) com CONTRATO e Data Agendamento
    let r = 0;
    while (r < Math.min(5, m.length) && !(m[r].map(normCab).includes("CONTRATO") && m[r].map(normCab).includes("DATA AGENDAMENTO"))) r++;
    if (r >= Math.min(5, m.length)) throw new Error("Não parece a agenda (faltam as colunas CONTRATO e Data Agendamento).");
    const cab = m[r].map(normCab);
    const idx: Dicionario = {};
    const faltando = [];
    for (const c of COLUNAS) {
      const i = cab.indexOf(normCab(c.h));
      if (i >= 0) idx[c.k] = i;
      else if (!c.opcional) faltando.push(c.h);
    }
    if (faltando.length) throw new Error(`Faltam as colunas: ${faltando.join(", ")}.`);
    const linhas = [];
    for (let i = r + 1; i < m.length; i++) {
      const l = m[i];
      const ctr = chaveCtr(l[idx.ctr]);
      if (!ctr) continue;
      linhas.push(CAMPOS.map((k) => (k === "ctr" ? ctr : idx[k] === undefined ? "" : String(l[idx[k]] ?? "").replace(/\s+/g, " ").trim().slice(0, 160))));
    }
    if (!linhas.length) throw new Error("A agenda não tem nenhuma linha com contrato.");
    return { formato: FORMATO, arquivo: { nome: String(arquivo.nome || ""), modificadoEm: Number(arquivo.modificadoEm) || 0 }, importadoEm: Date.now(), linhas };
  }

  function validar(b: Dicionario) {
    return !!(b && b.formato === FORMATO && Array.isArray(b.linhas));
  }

  /** Vale a importação mais nova. */
  function mesclar(atual: Dicionario, novo: Dicionario) {
    if (!validar(atual)) return validar(novo) ? novo : null;
    if (!validar(novo)) return atual;
    return (novo.importadoEm || 0) >= (atual.importadoEm || 0) ? novo : atual;
  }

  const objeto = (l: string[]) => {
    const o: Dicionario = {};
    CAMPOS.forEach((k, i) => (o[k] = l[i] ?? ""));
    return o;
  };

  /** Datas de agendamento da base (ISO, crescente) com a quantidade de contratos. */
  function datas(b: Dicionario) {
    if (!validar(b)) return [];
    const m = new Map<any, any>();
    for (const l of b.linhas) {
      const o = objeto(l);
      const d = iso(o.dataAg);
      if (!d) continue;
      if (!m.has(d)) m.set(d, new Set<any>());
      m.get(d).add(o.ctr);
    }
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([dia, s]) => ({ dia, contratos: s.size }));
  }

  /** Endereço da agenda -> chaves iguais às do TOA: "RUA 123|COMPLEMENTO" e "RUA, 123". */
  function enderecoDe(logr: any) {
    const partes = String(logr || "").split(",").map((p) => p.trim());
    const rua = partes[0] || "";
    const num = partes[1] || "";
    const compl = partes.slice(2).join(",");
    return { ruaNum: num ? `${rua}, ${num}` : rua, chave: `${norm(`${rua} ${num}`)}|${norm(compl)}`, compl };
  }

  /** Endereço do TOA (endCompleto "RUA, 123 - BAIRRO,COMPL") -> a mesma chave. */
  function chaveDoToa(endCompleto: any) {
    const s = String(endCompleto || "");
    const i = s.indexOf(" - ");
    if (i < 0) return `${norm(s)}|`;
    const resto = s.slice(i + 3);
    const j = resto.indexOf(",");
    return `${norm(s.slice(0, i))}|${norm(j >= 0 ? resto.slice(j + 1) : "")}`;
  }

  /**
   * Contexto para a nota, a partir das bases que o Farol já tem:
   *  reinc: base de reincidentes (BaseReincidentes) ou null
   *  dash:  base do Dashboard (nodes com quebra por dia) ou null
   */
  function contexto({ reinc = null, dash = null, diasNode = 7 }: Dicionario = {}) {
    const porCtr = new Map<any, any>();
    const porEnd = new Map<any, any>();
    if (reinc && reinc.eventos) {
      for (const e of Object.values<any>(reinc.eventos)) {
        const q = { dia: e[0], ctr: e[1], cod: e[4] || "" };
        if (e[1]) {
          if (!porCtr.has(e[1])) porCtr.set(e[1], []);
          porCtr.get(e[1]).push(q);
        }
        const k = chaveDoToa(e[5]);
        if (k && k !== "|") {
          if (!porEnd.has(k)) porEnd.set(k, []);
          porEnd.get(k).push(q);
        }
      }
    }
    // node -> [{ dia, cod, n }] só com quebra de estrutura, dos últimos "diasNode" dias guardados
    const nodes = new Map<any, any>();
    if (dash && dash.dias && typeof dash.dias === "object") {
      const dias = Object.keys(dash.dias).sort().slice(-diasNode);
      for (const dia of dias) {
        for (const l of dash.dias[dia].linhas || []) {
          const pn = l && l[16];
          if (!pn || typeof pn !== "object") continue;
          for (const [node, v] of Object.entries<any>(pn)) {
            if (!Array.isArray(v) || !v[3]) continue;
            for (const [cod, q] of Object.entries<any>(v[3])) {
              if (!RE_ESTRUTURA.test(cod)) continue;
              const k = norm(node);
              if (!nodes.has(k)) nodes.set(k, []);
              nodes.get(k).push({ dia, cod, n: Number(q) || 1 });
            }
          }
        }
      }
    }
    return { porCtr, porEnd, nodes, temReinc: !!(reinc && reinc.eventos), temDash: !!(dash && dash.dias) };
  }

  /**
   * PME ou Consumo pela coluna "Segmento" da agenda, com as MESMAS listas de "Segmentação"
   * das abas PME e Consumo do painel (CONFIG.segmentos). Fora das duas listas -> "OUTROS".
   */
  const GRUPOS = [
    { id: "PME", rotulo: "PME" },
    { id: "CONSUMO", rotulo: "Consumo" },
    { id: "OUTROS", rotulo: "Outros" },
  ];
  function grupoSegmento(seg: any, cfg: Dicionario = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    const lista = (id: string) => ((cfg.segmentos || []).find((s: Dicionario) => s.id === id) || {}).segmentacao || [];
    const v = norm(seg);
    if (lista("PME").some((x: any) => norm(x) === v)) return "PME";
    if (lista("CONSUMO").some((x: any) => norm(x) === v)) return "CONSUMO";
    return "OUTROS";
  }

  const NIVEIS = [
    { id: "alto", rotulo: "Alto", min: 3 },
    { id: "medio", rotulo: "Médio", min: 2 },
    { id: "baixo", rotulo: "Baixo", min: 1 },
    { id: "nenhum", rotulo: "Sem risco", min: 0 },
  ];
  const nivelDe = (p: number) => NIVEIS.find((n) => p >= n.min) || NIVEIS[NIVEIS.length - 1];
  const dm = (isoDia: any) => (isoDia ? `${isoDia.slice(8, 10)}/${isoDia.slice(5, 7)}` : "");

  /**
   * Contratos agendados em "dia" (ISO) com a nota de risco.
   * Devolve [{ ctr, oss[], tipos[], periodo, seg, grupo (PME/CONSUMO/OUTROS), cid, bairro, node, endereco, cep,
   *            diasVenda, pontos, nivel, motivos:[{ tipo, txt, pts }], acao }] (maior risco primeiro).
   */
  function avaliar(b: Dicionario, dia: any, ctx = contexto()) {
    if (!validar(b)) return [];
    const grupos = new Map<any, any>();
    for (const l of b.linhas) {
      const o = objeto(l);
      if (iso(o.dataAg) !== dia) continue;
      let g = grupos.get(o.ctr);
      if (!g) grupos.set(o.ctr, (g = { ...o, oss: [], tipos: new Set<any>(), vendas: [] }));
      if (o.os) g.oss.push(o.os);
      if (o.tipo) g.tipos.add(o.tipo);
      const v = iso(o.dataAt);
      if (v) g.vendas.push(v);
    }
    const out = [];
    for (const g of grupos.values()) {
      const motivos: { tipo: any; pts: any; txt: any; }[] = [];
      const add = (tipo: string, pts: number, txt: string) => motivos.push({ tipo, pts, txt });
      // 1) venda antiga (a mais antiga das O.S do contrato)
      const venda = g.vendas.sort()[0] || "";
      const diasVenda = venda ? diasEntre(venda, dia) : null;
      if (diasVenda !== null && diasVenda >= 15) add("venda", 3, `Venda há ${diasVenda} dias`);
      else if (diasVenda !== null && diasVenda >= 8) add("venda", 2, `Venda há ${diasVenda} dias`);
      // 2) construção MDU
      const tipos = [...g.tipos];
      if (tipos.some((t) => /CONSTRUCAO MDU/i.test(norm(t)))) add("mdu", 3, "Construção MDU GPON");
      // 3) contrato / endereço que já quebrou (antes do dia)
      const antes = (l: any) => (l || []).filter((q: Dicionario) => q.dia < dia).sort((a: Dicionario, b: Dicionario) => (a.dia < b.dia ? 1 : -1));
      const qCtr = antes(ctx.porCtr.get(g.ctr));
      const end = enderecoDe(g.logr);
      const qEnd = antes(ctx.porEnd.get(end.chave)).filter((q: Dicionario) => q.ctr !== g.ctr);
      const fmtQ = (q: Dicionario) => `${dm(q.dia)}${q.cod ? " · " + q.cod : ""}`;
      if (qCtr.length) add("contrato", 3, `Contrato já quebrou ${qCtr.length}x (última ${fmtQ(qCtr[0])})`);
      if (qEnd.length) add("endereco", 2, `Endereço já quebrou com outro contrato (${fmtQ(qEnd[0])})`);
      // 4) node com quebra de estrutura recente
      const qNode = g.node ? ctx.nodes.get(norm(g.node)) || [] : [];
      if (qNode.length) {
        const n = qNode.reduce((s: any, q: Dicionario) => s + q.n, 0);
        const ult = qNode.reduce((a: Dicionario, q: Dicionario) => (q.dia > a.dia ? q : a));
        add("node", n >= 2 ? 2 : 1, `Node ${g.node} com ${n} quebra(s) de estrutura recente(s) (${dm(ult.dia)} · ${ult.cod})`);
      }
      // 5) endereço de alarme
      if (typeof Alarme !== "undefined" && Alarme.nomeDe) {
        const nome = Alarme.nomeDe(end.ruaNum);
        if (nome) {
          const regra = Alarme.regraDe(nome, end.compl);
          const fora = regra ? Alarme.foraDaRegra({ data: g.dataAg, janelaHora: g.periodo }, regra) : "";
          add("alarme", fora ? 2 : 1, `Endereço de alarme: ${nome}${fora ? ` — ${fora}` : regra ? ` (${Alarme.textoRegra(regra)})` : ""}`);
        }
      }
      // 6) sem segmento
      if (norm(g.seg) === "SEM SEGMENTO") add("segmento", 1, "Segmento SEM SEGMENTO");

      const pontos = motivos.reduce((s, m) => s + m.pts, 0);
      motivos.sort((a, b) => b.pts - a.pts);
      out.push({
        ctr: g.ctr,
        oss: g.oss,
        tipos,
        periodo: g.periodo,
        seg: g.seg,
        grupo: grupoSegmento(g.seg),
        cid: g.cid,
        bairro: g.bairro,
        node: g.node,
        cep: g.cep,
        endereco: g.logr,
        classe: g.classe,
        diasVenda,
        pontos,
        nivel: nivelDe(pontos).id,
        motivos,
        acao: acaoDe(motivos, qCtr[0] || qEnd[0]),
      });
    }
    const ordemNivel: Dicionario = { alto: 0, medio: 1, baixo: 2, nenhum: 3 };
    return out.sort((a, b) => ordemNivel[a.nivel] - ordemNivel[b.nivel] || b.pontos - a.pontos || (b.diasVenda || 0) - (a.diasVenda || 0) || a.ctr.localeCompare(b.ctr));
  }

  /** Ação sugerida pelo principal motivo. */
  function acaoDe(motivos: any[], ultimaQuebra: Dicionario) {
    if (!motivos.length) return "";
    const tipos = new Set(motivos.map((m: Dicionario) => m.tipo));
    const cod = (ultimaQuebra && ultimaQuebra.cod) || "";
    if (tipos.has("mdu")) return "Confirmar se a obra do prédio (MDU) está pronta antes de manter na agenda";
    if ((tipos.has("contrato") || tipos.has("endereco")) && RE_ESTRUTURA.test(cod)) return "Checar viabilidade/infraestrutura (já quebrou por estrutura) antes de mandar o técnico";
    if ((tipos.has("contrato") || tipos.has("endereco")) && RE_CLIENTE.test(cod)) return "Ligar e confirmar presença/interesse do cliente (já quebrou por cliente)";
    if (tipos.has("venda")) return "Ligar e confirmar com o cliente; checar se não há pendência de infraestrutura (venda antiga)";
    if (tipos.has("node")) return "Checar a rede do node antes (quebras de estrutura recentes)";
    if (tipos.has("alarme")) return "Conferir a regra de acesso do local (dia/horário/OS)";
    if (tipos.has("contrato") || tipos.has("endereco")) return "Ligar e confirmar com o cliente antes";
    return "Confirmar o cadastro/segmento do contrato";
  }

  return { FORMATO, COLUNAS, NIVEIS, GRUPOS, grupoSegmento, lerCsv, validar, mesclar, datas, avaliar, contexto, enderecoDe, chaveDoToa, iso, nivelDe };
})();

export { AgendaD1 };
