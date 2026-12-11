/**
 * Gráficos do painel (Chart.js, como no Dashboard do sistema de atividades).
 */
const Graficos = (function () {
  const charts = {};

  function temChart() {
    return typeof Chart !== "undefined";
  }

  function aplicarTema() {
    const css = getComputedStyle(document.documentElement);
    Chart.defaults.color = css.getPropertyValue("--text-secondary").trim() || "#56626b";
    Chart.defaults.borderColor = css.getPropertyValue("--border-color").trim() || "#d3d9dc";
    Chart.defaults.font.family = css.getPropertyValue("--fonte").trim() || "system-ui, sans-serif";
    Chart.defaults.locale = "pt-BR"; // eixos com 1.000 em vez de 1,000
  }

  function desenhar(id, config) {
    if (charts[id]) charts[id].destroy();
    const canvas = document.getElementById(id);
    if (!canvas) return;
    charts[id] = new Chart(canvas, config);
  }

  function mostrarVazio(id, vazio) {
    const aviso = document.getElementById(`${id}-vazio`);
    const caixa = document.getElementById(`${id}-caixa`);
    if (aviso) aviso.hidden = !vazio;
    if (caixa) caixa.hidden = vazio;
    if (vazio && charts[id]) {
      charts[id].destroy();
      delete charts[id];
    }
  }


  const cortar = (s, n = 28) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  function status(lista) {
    const m = QuebraService.metricas(lista);
    const itens = Object.entries(m.porStatus)
      .map(([st, qtd]) => ({ info: QuebraService.infoStatus(st), qtd }))
      .sort((a, b) => b.qtd - a.qtd);
    const pct = (v) => `${((v * 100) / (m.total || 1)).toFixed(1).replace(".", ",")}%`;
    // Barras deitadas, uma por status, com a quantidade e o % escritos na ponta
    const rotulosNaPonta = {
      id: "rotulosNaPonta",
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        ctx.save();
        ctx.font = `600 12px ${Chart.defaults.font.family}`;
        ctx.fillStyle = Chart.defaults.color;
        ctx.textBaseline = "middle";
        meta.data.forEach((barra, i) => {
          const v = itens[i].qtd;
          ctx.fillText(`${fmtNum(v)} · ${pct(v)}`, barra.x + 6, barra.y);
        });
        ctx.restore();
      },
    };
    const maior = Math.max(1, ...itens.map((i) => i.qtd));
    desenhar("chartStatus", {
      type: "bar",
      data: {
        labels: itens.map((i) => i.info.rotulo),
        datasets: [{ data: itens.map((i) => i.qtd), backgroundColor: itens.map((i) => i.info.cor), borderRadius: 4 }],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 8 } },
        // folga à direita para caber o texto na ponta da maior barra
        scales: { x: { beginAtZero: true, suggestedMax: maior * 1.35, ticks: { precision: 0 } }, y: { grid: { display: false } } },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => ` ${fmtNum(c.raw)} atividade(s) · ${pct(c.raw)}` } },
        },
      },
      plugins: [rotulosNaPonta],
    });
  }

  function janelas(lista) {
    const abertos = new Set(["pendente", "iniciado", "em rota"]);
    const grupos = agruparPor(lista, (a) => a.janela || "(sem janela)");
    const nomes = QuebraService.ordenarJanelas([...grupos.keys()]);
    const serie = (fn) => nomes.map((j) => grupos.get(j).filter(fn).length);
    desenhar("chartJanelas", {
      type: "bar",
      data: {
        labels: nomes,
        datasets: [
          { label: "Conectados (concluídas sem quebra)", data: serie((a) => a.concl && !a.quebra), backgroundColor: "#1e8c45" },
          { label: "Quebras", data: serie((a) => a.quebra), backgroundColor: "#c8281e" },
          { label: "Pendentes", data: serie((a) => !a.concl && a.st === "pendente"), backgroundColor: "#e07800" },
          { label: "Em rota", data: serie((a) => !a.concl && a.st === "em rota"), backgroundColor: "#7a3fb0" },
          { label: "Iniciadas", data: serie((a) => !a.concl && a.st === "iniciado"), backgroundColor: "#1c5fb8" },
          { label: "Outros (suspenso, cancelado…)", data: serie((a) => !a.concl && !abertos.has(a.st)), backgroundColor: "#9aa3a8" },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } },
        plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } },
      },
    });
  }

  function porUn(lista) {
    const grupos = QuebraService.agrupar(lista, "un", "qb", "(sem U.N)").filter((g) => g.concl > 0);
    mostrarVazio("chartUn", !grupos.length);
    if (!grupos.length) return;
    // as 12 piores U.N
    const top = grupos.slice(0, 12);
    desenhar("chartUn", {
      type: "bar",
      data: {
        labels: top.map((g) => cortar(g.chave)),
        datasets: [
          {
            label: "QB%",
            data: top.map((g) => Math.round(g.qb * 100) / 100),
            backgroundColor: top.map((g) => corFaixa(QuebraService.faixa(g.qb))),
            borderRadius: 4,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        scales: { x: { beginAtZero: true, suggestedMax: 50, ticks: { callback: (v) => v + "%" } } },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (c) => top[c[0].dataIndex].chave,
              label: (c) => {
                const g = top[c.dataIndex];
                return ` ${fmtPct(g.qb)} · ${g.quebras} quebra(s) em ${g.concl} concluída(s)`;
              },
            },
          },
        },
      },
    });
  }

  function codigos(lista) {
    const quebras = lista.filter((a) => a.quebra);
    const grupos = QuebraService.agrupar(quebras, "cb", "total", "(sem código)").slice(0, 10);
    mostrarVazio("chartCodigos", !grupos.length);
    if (!grupos.length) return;
    desenhar("chartCodigos", {
      type: "bar",
      data: {
        labels: grupos.map((g) => cortar(g.chave, 24)),
        datasets: [{ label: "Quebras", data: grupos.map((g) => g.total), backgroundColor: "#c8281e", borderRadius: 4 }],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (c) => grupos[c[0].dataIndex].chave,
              label: (c) => ` ${c.raw} quebra(s) · ${((c.raw * 100) / quebras.length).toFixed(1).replace(".", ",")}% das quebras`,
            },
          },
        },
      },
    });
  }

  // Faixa de 30 min (0–47) em que a atividade foi baixada no TOA: fim (ou início, se não tiver).
  // Ex.: 09:00–09:29 -> 18 (09h00); 09:30–09:59 -> 19 (09h30).
  function slotDaBaixa(a) {
    const m = /^(\d{1,2}):(\d{2})/.exec(a.fim || "") || /^(\d{1,2}):(\d{2})/.exec(a.ini || "");
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 2 + (min >= 30 ? 1 : 0);
  }

  // Rótulo da faixa de 30 min: 18 -> "09h00", 19 -> "09h30"
  function rotuloSlot(s) {
    return `${String(Math.floor(s / 2)).padStart(2, "0")}h${s % 2 ? "30" : "00"}`;
  }

  // Curva de produção ao longo do dia (faixas de 30 min): conectados × quebras pela hora da baixa
  function producaoHora(lista) {
    const conect = {};
    const quebra = {};
    let min = 47;
    let max = 0;
    let tem = false;
    for (const a of lista) {
      if (!a.concl) continue; // só quem foi baixado (tem hora de baixa)
      const s = slotDaBaixa(a);
      if (s === null) continue;
      tem = true;
      if (s < min) min = s;
      if (s > max) max = s;
      if (a.quebra) quebra[s] = (quebra[s] || 0) + 1;
      else conect[s] = (conect[s] || 0) + 1;
    }
    mostrarVazio("chartProducaoHora", !tem);
    if (!tem) return;
    const slots = [];
    for (let s = min; s <= max; s++) slots.push(s);
    const qb = (s) => {
      const c = conect[s] || 0;
      const q = quebra[s] || 0;
      return c + q ? (q * 100) / (c + q) : null;
    };
    desenhar("chartProducaoHora", {
      type: "line",
      data: {
        labels: slots.map((s) => rotuloSlot(s)),
        datasets: [
          { label: "Conectados (concluídas sem quebra)", data: slots.map((s) => conect[s] || 0), borderColor: "#1e8c45", backgroundColor: "#1e8c45", tension: 0.3, pointRadius: 3, pointHoverRadius: 5 },
          { label: "Quebras", data: slots.map((s) => quebra[s] || 0), borderColor: "#c8281e", backgroundColor: "#c8281e", tension: 0.3, pointRadius: 3, pointHoverRadius: 5 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } },
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12 } },
          tooltip: {
            callbacks: {
              title: (c) => `${c[0].label}`,
              label: (c) => ` ${c.dataset.label}: ${fmtNum(c.raw)}`,
              afterBody: (c) => {
                const s = slots[c[0].dataIndex];
                const p = qb(s);
                return p === null ? "" : `QB% na faixa: ${fmtPct(p)}`;
              },
            },
          },
        },
      },
    });
  }

  function atualizar(lista) {
    if (!temChart()) return;
    aplicarTema();
    status(lista);
    janelas(lista);
    porUn(lista);
    codigos(lista);
    producaoHora(lista);
  }

  // Aba Regionais: QB% em barras (cor da faixa) + concluídas e quebras em linhas
  function regionais(linhas) {
    if (!temChart()) return;
    aplicarTema();
    mostrarVazio("chartRegionais", !linhas.length);
    if (!linhas.length) return;
    const rotuloPct = {
      id: "rotuloPct",
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        ctx.save();
        ctx.font = `700 12px ${Chart.defaults.font.family}`;
        ctx.textAlign = "center";
        ctx.fillStyle = Chart.defaults.color;
        meta.data.forEach((barra, i) => {
          const v = linhas[i].m.qb;
          if (v !== null) ctx.fillText(fmtPct(v), barra.x, barra.y - 6);
        });
        ctx.restore();
      },
    };
    desenhar("chartRegionais", {
      type: "bar",
      data: {
        labels: linhas.map((l) => l.sigla),
        datasets: [
          {
            type: "bar",
            label: "QB%",
            data: linhas.map((l) => (l.m.qb === null ? 0 : Math.round(l.m.qb * 100) / 100)),
            backgroundColor: linhas.map((l) => corFaixa(QuebraService.faixa(l.m.qb))),
            borderRadius: 6,
            yAxisID: "y",
            order: 2,
          },
          {
            type: "line",
            label: "Concluídas",
            data: linhas.map((l) => l.m.concl),
            borderColor: "#146b35",
            backgroundColor: "#146b35",
            borderDash: [4, 4],
            tension: 0.35,
            yAxisID: "y2",
            order: 1,
          },
          {
            type: "line",
            label: "Quebras",
            data: linhas.map((l) => l.m.quebras),
            borderColor: "#c8281e",
            backgroundColor: "#c8281e",
            borderWidth: 3,
            tension: 0.35,
            yAxisID: "y2",
            order: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 18 } },
        scales: {
          y: { beginAtZero: true, suggestedMax: 45, ticks: { callback: (v) => v + "%" }, title: { display: true, text: "QB%" } },
          y2: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, ticks: { precision: 0 }, title: { display: true, text: "Atividades" } },
        },
        plugins: {
          // as barras já mostram o QB% escrito: a legenda fica só com as linhas
          legend: { position: "bottom", labels: { boxWidth: 12, filter: (item) => item.text !== "QB%" } },
          tooltip: {
            callbacks: {
              label: (c) =>
                c.dataset.label === "QB%"
                  ? ` QB%: ${fmtPct(linhas[c.dataIndex].m.qb)} (${linhas[c.dataIndex].m.quebras} de ${linhas[c.dataIndex].m.concl})`
                  : ` ${c.dataset.label}: ${fmtNum(c.raw)}`,
            },
          },
        },
      },
      plugins: [rotuloPct],
    });
  }

  // Evolução da regional principal: concluídas em barras e QB% em linha, dia a dia
  function evolucao(serie) {
    if (!temChart()) return;
    aplicarTema();
    mostrarVazio("chartEvolucao", !serie.length);
    if (!serie.length) return;
    const qb = serie.map((x) => (x.n[1] ? Math.round(((x.n[2] * 100) / x.n[1]) * 100) / 100 : null));
    desenhar("chartEvolucao", {
      type: "bar",
      data: {
        labels: serie.map((x) => Historico.rotuloDia(x.dia)),
        datasets: [
          { type: "line", label: "QB%", data: qb, borderColor: "#c8281e", backgroundColor: "#c8281e", borderWidth: 3, tension: 0.3, yAxisID: "y", order: 0 },
          { type: "bar", label: "Concluídas", data: serie.map((x) => x.n[1]), backgroundColor: "rgba(20, 107, 53, 0.30)", borderRadius: 4, yAxisID: "y2", order: 1 },
          { type: "bar", label: "Quebras", data: serie.map((x) => x.n[2]), backgroundColor: "rgba(200, 40, 30, 0.30)", borderRadius: 4, yAxisID: "y2", order: 2 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { beginAtZero: true, suggestedMax: 40, ticks: { callback: (v) => v + "%" }, title: { display: true, text: "QB%" } },
          y2: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, ticks: { precision: 0 } },
        },
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12 } },
          tooltip: { callbacks: { label: (c) => (c.dataset.label === "QB%" ? ` QB%: ${fmtPct(c.raw)}` : ` ${c.dataset.label}: ${fmtNum(c.raw)}`) } },
        },
      },
    });
  }

  // Evolução do QB% de cada regional (uma linha por regional)
  function regionaisEvolucao(h, segId, siglas) {
    if (!temChart()) return;
    aplicarTema();
    const dias = Historico.ultimosDias(h, 30);
    const vazio = dias.length < 2 || !siglas.length;
    mostrarVazio("chartRegionaisEvolucao", vazio);
    if (vazio) return;
    // código de cores da fibra: azul, laranja, verde, marrom, ardósia, vermelho, amarelo, violeta, rosa, água
    const paleta = ["#1c5fb8", "#e07800", "#1e8c45", "#8a5a2b", "#66737c", "#c8281e", "#d9a400", "#7a3fb0", "#d14d8a", "#158f94"];
    desenhar("chartRegionaisEvolucao", {
      type: "line",
      data: {
        labels: dias.map((d) => Historico.rotuloDia(d)),
        datasets: siglas.map((sigla, i) => ({
          label: sigla,
          data: dias.map((d) => {
            const n = Historico.daRegional(h, d, segId, sigla);
            return n && n[1] ? Math.round(((n[2] * 100) / n[1]) * 100) / 100 : null;
          }),
          borderColor: paleta[i % paleta.length],
          backgroundColor: paleta[i % paleta.length],
          borderWidth: sigla === CONFIG.regiao ? 4 : 2,
          tension: 0.3,
          spanGaps: true,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, suggestedMax: 40, ticks: { callback: (v) => v + "%" } } },
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12 } },
          tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${fmtPct(c.raw)}` } },
        },
      },
    });
  }

  return { atualizar, temChart, regionais, evolucao, regionaisEvolucao };
})();
