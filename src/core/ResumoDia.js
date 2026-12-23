// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v6.87 (js/services/ResumoDia.js).
// Não edite à mão: mude no Farol e rode o script de novo.
/* eslint-disable */
// @ts-nocheck
import { CONFIG } from "./config.js";
import { Dashboard } from "./Dashboard.js";
import { QuebraService } from "./QuebraService.js";
import { codigoFrase } from "./Textos.js";
import { agruparPor } from "./utils";
/**
 * ResumoDia — contas do topo do Painel e dos quadros de motivo (sem tela).
 *  - distância do limite da faixa e meta do dia, em número de quebras;
 *  - o dia dividido em partes que SOMAM o total;
 *  - janelas com prazo, na hora em que o TOA gerou o arquivo;
 *  - motivo principal das quebras e a comparação com os dias anteriores (Dashboard).
 * Usado por js/painel/topo.js, js/painel/ranking.js, js/painel/resumo.js e js/dashboard/tela.js.
 */
const ResumoDia = (() => {
  const ABERTAS = ["pendente", "em rota", "iniciado"];
  const num = (n) => Number(n || 0).toLocaleString("pt-BR");
  const pl = (n, um, varios) => `${num(n)} ${n === 1 ? um : varios}`;

  // ----- Limite e meta -----

  /** Fora do OK: quebras acima do limite da faixa melhor. No OK: quantas seguidas ainda cabem. */
  function distanciaDoLimite(quebras, concl) {
    if (!concl) return null;
    const faixas = CONFIG.faixas;
    const indice = (q, c) => faixas.indexOf(QuebraService.faixa((q * 100) / c));
    const i = indice(quebras, concl);
    if (i > 0) {
      let n = 1;
      while (n < quebras && indice(quebras - n, concl) >= i) n++;
      return { tipo: "acima", n, limite: faixas[i - 1].ate };
    }
    let n = 0;
    while (indice(quebras + n + 1, concl + n + 1) === 0) n++;
    return { tipo: "folga", n, limite: faixas[0].ate };
  }

  function textoDoLimite(quebras, concl) {
    const d = distanciaDoLimite(quebras, concl);
    if (!d) return null;
    if (d.tipo === "acima") return { forte: pl(d.n, "quebra acima", "quebras acima"), resto: `do limite de ${d.limite}%` };
    if (!d.n) return { forte: "No limite:", resto: `a próxima quebra passa de ${d.limite}%` };
    return { forte: `${d.n === 1 ? "Cabe" : "Cabem"} mais ${pl(d.n, "quebra", "quebras")}`, resto: `antes de passar de ${d.limite}%` };
  }

  /** Das abertas, quantas podem quebrar sem o dia passar do limite (supõe que todas serão baixadas). */
  function metaDoDia(lista) {
    const m = QuebraService.metricas(lista);
    const abertas = lista.filter((a) => !a.concl && a.janela && ABERTAS.includes(a.st)).length;
    const d = distanciaDoLimite(m.quebras, m.concl);
    if (!d || !abertas) return null;
    const fim = m.concl + abertas;
    const cabe = (q) => Math.round((q * 10000) / fim) / 100 <= d.limite; // mesma conta da faixa
    let total = Math.floor((d.limite * fim) / 100);
    while (cabe(total + 1)) total++;
    return { limite: d.limite, abertas, podem: total - m.quebras };
  }

  function textoDaMeta(lista) {
    const x = metaDoDia(lista);
    if (!x) return "";
    if (x.podem < 0) return `Meta de ${x.limite}% fora de alcance`;
    if (x.podem >= x.abertas) return `Meta de ${x.limite}% garantida`;
    if (!x.podem) return `Meta de ${x.limite}%: nenhuma quebra a mais nas ${num(x.abertas)} abertas`;
    return `Meta de ${x.limite}%: até ${pl(x.podem, "quebra", "quebras")} nas ${num(x.abertas)} abertas`;
  }

  // ----- O dia em partes -----

  /** Cada atividade está em uma parte só. "Fora da conta": as que não entram no QB% (VT cancelada, sem janela...). */
  function partesDoDia(lista) {
    const abertas = ["iniciado", "em rota", "pendente", "suspenso"];
    const info = (id) => QuebraService.infoStatus(id);
    const partes = [
      { id: "conectados", rotulo: "Conectadas", cor: "var(--faixa-ok)", filtro: (a) => a.concl && !a.quebra },
      { id: "quebras", rotulo: "Quebras", cor: "var(--faixa-critico)", filtro: (a) => a.concl && a.quebra },
      ...abertas.map((id) => ({ id, rotulo: info(id).rotulo, cor: info(id).cor, filtro: (a) => !a.concl && a.st === id })),
      { id: "fora", rotulo: "Fora da conta", cor: "var(--faixa-vazio)", filtro: (a) => !a.concl && !abertas.includes(a.st) },
    ];
    const sempre = new Set(["conectados", "quebras", "pendente"]);
    return partes.map((p) => ({ ...p, n: lista.filter(p.filtro).length })).filter((p) => p.n || sempre.has(p.id));
  }

  /** As mesmas partes para um dia do Historico: [total, concl, quebras, rev, pend, rota, inic, susp, canc]. */
  function partesDoHistorico(v) {
    const [total, concl, quebras] = v;
    const p = (id, rotulo, cor, n) => ({ id, rotulo, cor, n });
    const st = (id, i) => p(id, QuebraService.infoStatus(id).rotulo, QuebraService.infoStatus(id).cor, v[i]);
    const partes = [p("conectados", "Conectadas", "var(--faixa-ok)", concl - quebras), p("quebras", "Quebras", "var(--faixa-critico)", quebras)];
    if (v.length >= 9) partes.push(st("iniciado", 6), st("em rota", 5), st("pendente", 4), st("suspenso", 7));
    const resto = Math.max(0, total - partes.reduce((s, x) => s + x.n, 0));
    partes.push(p("fora", v.length >= 9 ? "Fora da conta" : "Não concluídas", "var(--faixa-vazio)", resto));
    return partes.filter((x) => x.n || x.id === "conectados" || x.id === "quebras");
  }

  // ----- Janelas -----

  /** "08 - 12" ou "08:00 - 12:30" -> fim em minutos (720, 750); sem janela -> null. */
  function fimDaJanela(janela) {
    const m = /^\s*\d{1,2}(?::\d{2})?\s*-\s*(\d{1,2})(?::(\d{2}))?/.exec(String(janela || ""));
    return m ? Number(m[1]) * 60 + Number(m[2] || 0) : null;
  }

  /**
   * Hora do dia a que os dados se referem (minutos): a hora em que o TOA GEROU o arquivo, não a
   * de agora. Arquivo gerado em dia posterior = o dia acabou; em dia anterior = não começou.
   */
  function minutoDosDados(dia, geradoEm) {
    if (!dia || !geradoEm) return null;
    const d = new Date(geradoEm);
    const g = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (g > dia) return 1440;
    if (g < dia) return -1;
    return d.getHours() * 60 + d.getMinutes();
  }

  // iniciada não entra: o técnico já está no cliente
  const porIniciar = (a) => !a.concl && (a.st === "pendente" || a.st === "em rota");

  function filtrosDeAcao(minuto) {
    const falta = (a) => {
      const fim = fimDaJanela(a.janela);
      return minuto === null || fim === null ? null : fim - minuto;
    };
    return {
      vencidas: (a) => porIniciar(a) && (falta(a) ?? 1) <= 0,
      vencendo: (a) => {
        const f = porIniciar(a) ? falta(a) : null;
        return f !== null && f > 0 && f <= 60;
      },
    };
  }

  const SEM_JANELA = "Sem janela";
  function janelasDoDia(lista, minuto) {
    const grupos = agruparPor(lista, (a) => a.janela || SEM_JANELA);
    const modelo = partesDoDia(lista);
    return QuebraService.ordenarJanelas([...grupos.keys()]).map((janela) => {
      const itens = grupos.get(janela);
      const fim = fimDaJanela(janela);
      return {
        janela,
        total: itens.length,
        falta: fim === null || minuto === null || minuto < 0 ? null : fim - minuto,
        paradas: itens.filter(porIniciar).length,
        partes: modelo.map((p) => ({ id: p.id, rotulo: p.rotulo, cor: p.cor, n: itens.filter(p.filtro).length })),
      };
    });
  }

  const minutoTexto = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`);

  /** "agora", "há 8 min", "há 2 h 05" (só no mesmo dia); senão "". */
  function haQuanto(ms, agora = Date.now()) {
    const min = Math.floor((agora - ms) / 60000);
    if (min < 0 || new Date(ms).toDateString() !== new Date(agora).toDateString()) return "";
    return min < 1 ? "agora" : `há ${minutoTexto(min)}`;
  }

  // ----- Motivos -----

  const SEM_CODIGO = "(sem código)";
  const CANCELADA = "(cancelada)"; // a cancelada que conta como quebra não tem código de baixa
  const codigoDaQuebra = (a) => String(a.cb || "").trim() || (a.st === "cancelado" ? CANCELADA : SEM_CODIGO);
  const rotuloCodigo = (c) => (c === CANCELADA ? "Cancelada" : c === SEM_CODIGO ? "Sem código de baixa" : codigoFrase(c));

  function contarCodigos(lista) {
    const out = {};
    for (const a of lista) if (a.quebra) out[codigoDaQuebra(a)] = (out[codigoDaQuebra(a)] || 0) + 1;
    return out;
  }

  /** O código mais frequente: { texto, conta, dica }. Dois empatados aparecem os dois; três ou mais, nenhum. */
  function motivo(codigos) {
    const ord = Object.entries(codigos || {})
      .filter(([, n]) => n)
      .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "pt-BR"));
    if (!ord.length) return null;
    const total = ord.reduce((s, x) => s + x[1], 0);
    const dica = ord.slice(0, 5).map(([c, n]) => `${num(n)} × ${c}`).join("\n") + (ord.length > 5 ? `\ne mais ${ord.length - 5} códigos` : "");
    const n = ord[0][1];
    const empate = ord.filter((x) => x[1] === n);
    const minuscula = (s) => (/^[A-Z][A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
    if (empate.length > 2) return { texto: "Sem um motivo principal", conta: `${num(ord.length)} códigos em ${num(total)} quebras`, dica };
    if (empate.length === 2)
      return { texto: empate.map(([c], i) => (i ? minuscula(rotuloCodigo(c)) : rotuloCodigo(c))).join(" e "), conta: `${num(n)} de ${num(total)} quebras cada`, dica };
    return { texto: rotuloCodigo(ord[0][0]), conta: total === 1 ? "1 quebra" : n === total ? `todas as ${num(total)} quebras` : `${num(n)} das ${num(total)} quebras`, dica };
  }

  /**
   * Motivos do dia, com a parte de cada um hoje e nos até 7 dias ANTERIORES guardados no Dashboard.
   * O Dashboard não guarda as canceladas: elas aparecem na lista, mas ficam fora dos percentuais.
   */
  function compararMotivos(lista, dashboard, dia, segId) {
    const hoje = contarCodigos(lista);
    const canceladas = lista.filter((a) => a.quebra && a.st === "cancelado").length;
    const semCancelada = contarCodigos(lista.filter((a) => a.st !== "cancelado"));
    const total = Object.values(semCancelada).reduce((s, n) => s + n, 0);
    const soma = {};
    let totalAntes = 0;
    let dias = 0;
    if (dashboard && dia) {
      const anteriores = Object.keys(dashboard.dias)
        .filter((d) => d < dia && (dashboard.dias[d].v || 1) >= 6)
        .sort()
        .slice(-7);
      for (const d of anteriores) {
        const cods = Dashboard.codigosDasQuebras(dashboard.dias[d], segId);
        const n = Object.values(cods).reduce((s, x) => s + x, 0);
        if (!n) continue;
        dias++;
        totalAntes += n;
        for (const [c, q] of Object.entries(cods)) soma[c] = (soma[c] || 0) + q;
      }
    }
    const linhas = Object.entries(hoje)
      .map(([cod, n]) => {
        if (cod === CANCELADA) return { cod, n, pct: null, antes: null, acima: false };
        const pct = total ? ((semCancelada[cod] || 0) * 100) / total : null;
        const antes = totalAntes ? ((soma[cod] || 0) * 100) / totalAntes : null;
        // poucas quebras balançam muito o %: só destaca com 5 ou mais e 5 pontos de diferença
        return { cod, n, pct, antes, acima: antes !== null && pct !== null && n >= 5 && pct - antes >= 5 };
      })
      .sort((a, b) => b.n - a.n || a.cod.localeCompare(b.cod, "pt-BR", { numeric: true }));
    return { linhas, dias, canceladas };
  }

  return {
    distanciaDoLimite, textoDoLimite, metaDoDia, textoDaMeta, partesDoDia, partesDoHistorico, fimDaJanela, minutoDosDados,
    filtrosDeAcao, porIniciar, janelasDoDia, SEM_JANELA, minutoTexto, haQuanto, codigoDaQuebra, rotuloCodigo, contarCodigos, motivo, compararMotivos,
  };
})();

export { ResumoDia };
