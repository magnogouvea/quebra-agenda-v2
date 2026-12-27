// Versão TypeScript do js/vidro-protecao.js do Farol v7.00 (modo leve automático do vidro).
// Importado em main.tsx antes do motor do vidro. Só tela: liga html[data-vidro-leve].
/**
 * vidro-protecao.js — "vidro leve" automático para máquinas fracas (v7.00).
 * Carregar no <head>, logo depois de js/theme.js. Só age com html[data-vidro="on"].
 * Liga html[data-vidro-leve] quando:
 *   1. o navegador diz que a máquina é fraca (deviceMemory <= 4 GB ou até 2 núcleos, ou economia de dados);
 *   2. um teste rápido de CPU (~10 ms numa máquina boa), feito com a página parada, passa do limite;
 *   3. já em uso: 5 quadros travados (> 200 ms) em 20 s depois da carga.
 * A decisão fica guardada por 7 dias (as próximas páginas já abrem leves, sem piscar).
 * Para forçar: ?vidroleve=on|off (fica guardado). Liquido.parado passa a valer também no modo leve.
 */
(function () {
  const raiz = document.documentElement, CHAVE = "quebra-agenda:vidro-leve", VALIDADE = 7 * 864e5;
  const ler = (): { leve: boolean; motivo: string; em: number } | null => { try { return JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch { return null; } };
  const gravar = (leve: boolean, motivo: string) => { try { localStorage.setItem(CHAVE, JSON.stringify({ leve, motivo, em: Date.now() })); } catch {} };
  const aplicar = (leve: boolean) => (leve ? raiz.setAttribute("data-vidro-leve", "") : raiz.removeAttribute("data-vidro-leve"));
  const pedido = new URLSearchParams(location.search).get("vidroleve");
  if (pedido === "on" || pedido === "off") gravar(pedido === "on", "manual");
  const salvo = ler();
  if (salvo && (salvo.motivo === "manual" || Date.now() - salvo.em < VALIDADE)) { aplicar(salvo.leve); if (salvo.motivo === "manual") return; }
  // 1. dicas do navegador
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }, mem = nav.deviceMemory, nucleos = nav.hardwareConcurrency;
  if ((mem && mem <= 4) || (nucleos && nucleos <= 2) || (nav.connection && nav.connection.saveData)) { aplicar(true); gravar(true, "dicas"); return; }
  const testado = salvo && Date.now() - salvo.em < VALIDADE; // já testado esta semana: só o vigia
  // 2. teste rápido de CPU, quando a página estiver parada
  const ocioso: (f: () => void, o?: { timeout: number }) => unknown = window.requestIdleCallback ? (f, o) => window.requestIdleCallback(f, o) : (f) => setTimeout(f, 1500);
  if (!testado) addEventListener("load", () => ocioso(() => {
    let ms = 1e9, x = 0;
    for (let k = 0; k < 2; k++) { const t0 = performance.now(); for (let i = 0; i < 3e6; i++) x = (x + i * 7) % 1000003; ms = Math.min(ms, performance.now() - t0); }
    raiz.dataset.vidroTeste = Math.round(ms) + (x < 0 ? "" : "");
    if (ms > 35) { aplicar(true); gravar(true, "teste " + Math.round(ms) + " ms"); return; }
    gravar(false, "teste " + Math.round(ms) + " ms");
  }, { timeout: 4000 }));
  // 3. vigia: quadros travados depois da carga (a carga dos dados não conta: começa após 10 s)
  try {
    let travados: number[] = [];
    new PerformanceObserver((l) => {
      if (raiz.hasAttribute("data-vidro-leve") || raiz.getAttribute("data-vidro") !== "on") return;
      const agora = performance.now();
      if (agora < 10000) return;
      for (const e of l.getEntries()) if (e.duration > 200) travados.push(agora);
      travados = travados.filter((t) => agora - t < 20000);
      if (travados.length >= 5) { aplicar(true); gravar(true, "quadros travados"); }
    }).observe({ type: "long-animation-frame" });
  } catch {}
})();

export {};
