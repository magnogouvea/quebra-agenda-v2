// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/ResumoDia.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { CONFIG } from "./config";
import { Dashboard } from "./Dashboard";
import { QuebraService } from "./QuebraService";
import { codigoFrase } from "./Textos";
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
  const num = (n: any) => Number(n || 0).toLocaleString("pt-BR");
  const pl = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;

  // ----- Limite e meta -----

  /** Fora do OK: quebras acima do limite da faixa melhor. No OK: quantas seguidas ainda cabem. */
  function distanciaDoLimite(quebras: number, concl: number) {
    if (!concl) return null;
    const faixas: any[] = CONFIG.faixas;
    const indice = (q: number, c: number) => faixas.indexOf(QuebraService.faixa((q * 100) / c));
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

  function textoDoLimite(quebras: any, concl: any) {
    const d = distanciaDoLimite(quebras, concl);
    if (!d) return null;
    if (d.tipo === "acima") return { forte: pl(d.n, "quebra acima", "quebras acima"), resto: `do limite de ${d.limite}%` };
    if (!d.n) return { forte: "No limite:", resto: `a próxima quebra passa de ${d.limite}%` };
    return { forte: `${d.n === 1 ? "Cabe" : "Cabem"} mais ${pl(d.n, "quebra", "quebras")}`, resto: `antes de passar de ${d.limite}%` };
  }

  /** Das abertas, quantas podem quebrar sem o dia passar do limite (supõe que todas serão baixadas). */
  function metaDoDia(lista: any) {
    const m = QuebraService.metricas(lista);
    const abertas = lista.filter((a: Dicionario) => !a.concl && a.janela && ABERTAS.includes(a.st)).length;
    const d = distanciaDoLimite(m.quebras, m.concl);
    if (!d || !abertas) return null;
    const fim = m.concl + abertas;
    const cabe = (q: number) => Math.round((q * 10000) / fim) / 100 <= d.limite; // mesma conta da faixa
    let total = Math.floor((d.limite * fim) / 100);
    while (cabe(total + 1)) total++;
    return { limite: d.limite, abertas, podem: total - m.quebras };
  }

  function textoDaMeta(lista: any) {
    const x = metaDoDia(lista);
    if (!x) return "";
    if (x.podem < 0) return `Meta de ${x.limite}% fora de alcance`;
    if (x.podem >= x.abertas) return `Meta de ${x.limite}% garantida`;
    if (!x.podem) return `Meta de ${x.limite}%: nenhuma quebra a mais nas ${num(x.abertas)} abertas`;
    return `Meta de ${x.limite}%: até ${pl(x.podem, "quebra", "quebras")} nas ${num(x.abertas)} abertas`;
  }

  // ----- O dia em partes -----

  /** Cada atividade está em uma parte só. "Fora da conta": as que não entram no QB% (VT cancelada, sem janela...). */
  function partesDoDia(lista: Dicionario) {
    const abertas = ["iniciado", "em rota", "pendente", "suspenso"];
    const info = (id: string) => QuebraService.infoStatus(id);
    const partes = [
      { id: "conectados", rotulo: "Conectadas", cor: "var(--faixa-ok)", filtro: (a: Dicionario) => a.concl && !a.quebra },
      { id: "quebras", rotulo: "Quebras", cor: "var(--faixa-critico)", filtro: (a: Dicionario) => a.concl && a.quebra },
      ...abertas.map((id) => ({ id, rotulo: info(id).rotulo, cor: info(id).cor, filtro: (a: Dicionario) => !a.concl && a.st === id })),
      { id: "fora", rotulo: "Fora da conta", cor: "var(--faixa-vazio)", filtro: (a: Dicionario) => !a.concl && !abertas.includes(a.st) },
    ];
    const sempre = new Set(["conectados", "quebras", "pendente"]);
    return partes.map((p) => ({ ...p, n: lista.filter(p.filtro).length })).filter((p) => p.n || sempre.has(p.id));
  }

  /** As mesmas partes para um dia do Historico: [total, concl, quebras, rev, pend, rota, inic, susp, canc]. */
  function partesDoHistorico(v: any) {
    const [total, concl, quebras] = v;
    const p = (id: string, rotulo: string, cor: string, n: number) => ({ id, rotulo, cor, n });
    const st = (id: string, i: number) => p(id, QuebraService.infoStatus(id).rotulo, QuebraService.infoStatus(id).cor, v[i]);
    const partes = [p("conectados", "Conectadas", "var(--faixa-ok)", concl - quebras), p("quebras", "Quebras", "var(--faixa-critico)", quebras)];
    if (v.length >= 9) partes.push(st("iniciado", 6), st("em rota", 5), st("pendente", 4), st("suspenso", 7));
    const resto = Math.max(0, total - partes.reduce((s, x) => s + x.n, 0));
    partes.push(p("fora", v.length >= 9 ? "Fora da conta" : "Não concluídas", "var(--faixa-vazio)", resto));
    return partes.filter((x) => x.n || x.id === "conectados" || x.id === "quebras");
  }

  // ----- Janelas -----

  /** "08 - 12" ou "08:00 - 12:30" -> fim em minutos (720, 750); sem janela -> null. */
  function fimDaJanela(janela: any) {
    const m = /^\s*\d{1,2}(?::\d{2})?\s*-\s*(\d{1,2})(?::(\d{2}))?/.exec(String(janela || ""));
    return m ? Number(m[1]) * 60 + Number(m[2] || 0) : null;
  }

  /**
   * Hora do dia a que os dados se referem (minutos): a hora em que o TOA GEROU o arquivo, não a
   * de agora. Arquivo gerado em dia posterior = o dia acabou; em dia anterior = não começou.
   */
  function minutoDosDados(dia: string, geradoEm: any) {
    if (!dia || !geradoEm) return null;
    const d = new Date(geradoEm);
    const g = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (g > dia) return 1440;
    if (g < dia) return -1;
    return d.getHours() * 60 + d.getMinutes();
  }

  // iniciada não entra: o técnico já está no cliente
  const porIniciar = (a: Dicionario) => !a.concl && (a.st === "pendente" || a.st === "em rota");

  function filtrosDeAcao(minuto: any) {
    const falta = (a: Dicionario) => {
      const fim = fimDaJanela(a.janela);
      return minuto === null || fim === null ? null : fim - minuto;
    };
    return {
      vencidas: (a: any) => porIniciar(a) && (falta(a) ?? 1) <= 0,
      vencendo: (a: any) => {
        const f = porIniciar(a) ? falta(a) : null;
        return f !== null && f > 0 && f <= 60;
      },
    };
  }

  const SEM_JANELA = "Sem janela";
  function janelasDoDia(lista: Iterable<any>, minuto: any) {
    const grupos = agruparPor(lista, (a: any) => a.janela || SEM_JANELA);
    const modelo = partesDoDia(lista);
    return QuebraService.ordenarJanelas([...grupos.keys()]).map((janela) => {
      const itens = grupos.get(janela)!;
      const fim = fimDaJanela(janela);
      return {
        janela,
        total: itens.length,
        falta: fim === null || minuto === null || minuto < 0 ? null : fim - minuto,
        paradas: itens.filter(porIniciar).length,
        partes: modelo.map((p: any) => ({ id: p.id, rotulo: p.rotulo, cor: p.cor, n: itens.filter(p.filtro).length })),
      };
    });
  }

  const minutoTexto = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`);

  /** "agora", "há 8 min", "há 2 h 05" (só no mesmo dia); senão "". */
  function haQuanto(ms: any, agora = Date.now()) {
    const min = Math.floor((agora - ms) / 60000);
    if (min < 0 || new Date(ms).toDateString() !== new Date(agora).toDateString()) return "";
    return min < 1 ? "agora" : `há ${minutoTexto(min)}`;
  }

  // ----- Motivos -----

  const SEM_CODIGO = "(sem código)";
  const CANCELADA = "(cancelada)"; // a cancelada que conta como quebra não tem código de baixa
  const SAIU = "(saiu da agenda)"; // v7.02: sumiu do arquivo do dia sem terminar (ex.: reagendada)
  const codigoDaQuebra = (a: Dicionario) =>
    a.saiuDaAgenda ? SAIU : String(a.cb || "").trim() || (a.st === "cancelado" ? CANCELADA : SEM_CODIGO);
  const rotuloCodigo = (c: string) =>
    c === CANCELADA ? "Cancelada" : c === SAIU ? "Saiu da agenda" : c === SEM_CODIGO ? "Sem código de baixa" : codigoFrase(c);

  /** v7.12: só o número do código de baixa ("106 - CLIENTE AUSENTE" → "106"); "" sem número. */
  const numeroCodigo = (c: any): string => {
    const m = /^\s*([A-Z0-9]{2,6})\s*-/i.exec(String(c || ""));
    return m ? m[1].toUpperCase() : "";
  };
  /** "106 · Cliente ausente" (ou só o rótulo, sem número: "Cancelada", "Sem código de baixa"). */
  const rotuloComNumero = (c: string): string => {
    const n = numeroCodigo(c);
    return n ? `${n} · ${rotuloCodigo(c)}` : rotuloCodigo(c);
  };
  /** Rótulo curto para chip: o número ("106") ou, sem número, o rótulo ("Cancelada"). */
  const codigoCurto = (c: string): string => numeroCodigo(c) || rotuloCodigo(c);

  function contarCodigos(lista: any) {
    const out: Dicionario = {};
    for (const a of lista) if (a.quebra) out[codigoDaQuebra(a)] = (out[codigoDaQuebra(a)] || 0) + 1;
    return out;
  }

  /** O código mais frequente: { texto, conta, dica }. Dois empatados aparecem os dois; três ou mais, nenhum. */
  function motivo(codigos: any) {
    const ord = Object.entries<any>(codigos || {})
      .filter(([, n]) => n)
      .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "pt-BR"));
    if (!ord.length) return null;
    const total = ord.reduce((s, x) => s + x[1], 0);
    const dica = ord.slice(0, 5).map(([c, n]) => `${num(n)} × ${c}`).join("\n") + (ord.length > 5 ? `\ne mais ${ord.length - 5} códigos` : "");
    const n = ord[0][1];
    const empate = ord.filter((x) => x[1] === n);
    const minuscula = (s: string) => (/^[A-Z][A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
    if (empate.length > 2) return { texto: "Sem um motivo principal", conta: `${num(ord.length)} códigos em ${num(total)} quebras`, dica };
    if (empate.length === 2)
      return { texto: empate.map(([c], i) => (i ? minuscula(rotuloCodigo(c)) : rotuloCodigo(c))).join(" e "), conta: `${num(n)} de ${num(total)} quebras cada`, dica };
    return { texto: rotuloCodigo(ord[0][0]), conta: total === 1 ? "1 quebra" : n === total ? `todas as ${num(total)} quebras` : `${num(n)} das ${num(total)} quebras`, dica };
  }

  /**
   * Motivos do dia, com a parte de cada um hoje e nos até 7 dias ANTERIORES guardados no Dashboard.
   * O Dashboard não guarda as canceladas: elas aparecem na lista, mas ficam fora dos percentuais.
   */
  function compararMotivos(lista: Dicionario, dashboard: Dicionario, dia: number, segId: any) {
    const hoje = contarCodigos(lista);
    const canceladas = lista.filter((a: Dicionario) => a.quebra && a.st === "cancelado").length;
    const semCancelada = contarCodigos(lista.filter((a: Dicionario) => a.st !== "cancelado"));
    const total = Object.values<any>(semCancelada).reduce((s, n) => s + n, 0);
    const soma: Dicionario = {};
    let totalAntes = 0;
    let dias = 0;
    if (dashboard && dia) {
      const anteriores = Object.keys(dashboard.dias)
        .filter((d: any) => d < dia && (dashboard.dias[d].v || 1) >= 6)
        .sort()
        .slice(-7);
      for (const d of anteriores) {
        const cods = Dashboard.codigosDasQuebras(dashboard.dias[d], segId);
        const n = Object.values<any>(cods).reduce((s, x) => s + x, 0);
        if (!n) continue;
        dias++;
        totalAntes += n;
        for (const [c, q] of Object.entries<any>(cods)) soma[c] = (soma[c] || 0) + q;
      }
    }
    const linhas = Object.entries<any>(hoje)
      .map(([cod, n]) => {
        if (cod === CANCELADA) return { cod, n, pct: null, antes: null, acima: false };
        const pct = total ? ((semCancelada[cod] || 0) * 100) / total : null;
        const antes = totalAntes ? ((soma[cod] || 0) * 100) / totalAntes : null;
        // poucas quebras balançam muito o %: só destaca com 5 ou mais e 5 pontos de diferença
        return { cod, n, pct, antes, acima: antes !== null && pct !== null && n >= 5 && pct - antes >= 5 };
      })
      .sort((a, b) => b.n - a.n || a.cod.localeCompare(b.cod, "pt-BR", { numeric: true }));
    // v7.17: antesPorCodigo = fatia (%) de cada código nos dias anteriores, inclusive os que não quebraram hoje
    const antesPorCodigo: Record<string, number> = {};
    if (totalAntes) for (const [c, q] of Object.entries<any>(soma)) antesPorCodigo[c] = (q * 100) / totalAntes;
    return { linhas, dias, canceladas, antesPorCodigo };
  }

  /** v7.17: as áreas responsáveis, na ordem em que aparecem. */
  const AREAS = [
    { id: "tecnica", rotulo: "Área técnica", cor: "#1c5fb8" },
    { id: "comercial", rotulo: "Comercial", cor: "#e07800" },
  ];
  /** v7.18: códigos que são da área técnica no "Por que quebrou", fora da tabela de quebras técnicas (rua não cabeada). */
  const TECNICA_TAMBEM = new Set(["305", "316"]);
  /**
   * Área da quebra pelo código: técnica = equipes Redes, MDU, Implantação e Instalação da tabela de quebras
   * técnicas (Dashboard.areaDoCodigo), mais a rua não cabeada; todo o resto é do comercial (v7.18: o que era
   * "cliente / agendamento" também é do comercial), inclusive cancelada, sem código e saiu da agenda.
   */
  const areaDaQuebra = (cod: string): string => {
    if (cod === CANCELADA || cod === SAIU || cod === SEM_CODIGO) return "comercial";
    if (TECNICA_TAMBEM.has(numeroCodigo(cod))) return "tecnica";
    return Dashboard.areaDoCodigo(cod) === "tecnica" ? "tecnica" : "comercial";
  };

  /**
   * v7.17: "Por que quebrou" por responsável: junta as linhas de compararMotivos() por área.
   * pct soma as fatias dos códigos de hoje; antes soma as fatias de TODOS os códigos dos dias
   * anteriores (antesPorCodigo; null quando não há dias para comparar).
   */
  function compararResponsaveis(linhas: { cod: string; n: number; pct: number | null }[], antesPorCodigo: Record<string, number> | null = null) {
    const temAntes = !!antesPorCodigo && Object.keys(antesPorCodigo).length > 0;
    const por = new Map(AREAS.map((a) => [a.id, { ...a, n: 0, pct: null as number | null, antes: (temAntes ? 0 : null) as number | null, codigos: [] as { cod: string; n: number }[] }]));
    for (const l of linhas) {
      const g = por.get(areaDaQuebra(l.cod))!;
      g.n += l.n;
      if (l.pct !== null) g.pct = (g.pct || 0) + l.pct;
      g.codigos.push({ cod: l.cod, n: l.n });
    }
    if (temAntes) for (const [c, v] of Object.entries(antesPorCodigo!)) por.get(areaDaQuebra(c))!.antes! += v;
    return [...por.values()]
      .filter((g) => g.n)
      .map((g) => ({ ...g, acima: g.antes !== null && g.pct !== null && g.n >= 5 && g.pct - g.antes >= 5 }));
  }

  return {
    distanciaDoLimite, textoDoLimite, metaDoDia, textoDaMeta, partesDoDia, partesDoHistorico, fimDaJanela, minutoDosDados,
    filtrosDeAcao, porIniciar, janelasDoDia, SEM_JANELA, minutoTexto, haQuanto, codigoDaQuebra, rotuloCodigo, numeroCodigo, rotuloComNumero, codigoCurto, contarCodigos, motivo, compararMotivos,
    AREAS, areaDaQuebra, compararResponsaveis,
  };
})();

export { ResumoDia };
