// @ts-nocheck — cópia do js/vidro-liquido-moldura.js do Farol v6.98 (só tela: menus, janelas,
// avisos, áreas que abrem, campos). Não mexe em texto do DOM, então convive com o React.
// Usa window.Liquido (./vidroLiquido.ts, importado antes em main.tsx).
/* vidro-liquido-moldura.js — Liquid Glass "líquido" (v6.98). Usa a API window.Liquido (js/vidro-liquido.js). */
"use strict";
/**
 * O "líquido" das peças comuns a todas as páginas (estilos em css/vidro-liquido-moldura.css):
 *  - <details>: marca .lqm-mexe enquanto abre/fecha (o CSS anima a altura do ::details-content);
 *  - áreas que abrem com botão aria-controls/aria-expanded e [hidden] (sino, "Mais gráficos"...):
 *    brotam do botão (se flutuam) ou crescem em altura (se empurram a página);
 *  - avisos (toast): entram deslizando com mola e saem encolhendo;
 *  - menu lateral: itens entram em cascata;
 *  - janelas: lente nas bordas (Chrome/Edge);
 *  - menus com muito texto (filtros com caixinhas): lente só nas bordas, meio fosco;
 *  - caixinhas e bolinhas (checkbox/radio): "pop" ao marcar; chave (form-switch): bolinha estica.
 * Tudo só com Liquido.ligado() e sem "reduzir movimento". Nada atrasa clique nem rouba foco:
 * as animações rodam por cima do que o Bootstrap já fez (Web Animations, sem mudar o estado).
 */
(function () {
  const L = window.Liquido;
  if (!L) return;
  const pode = () => L.ligado() && !L.parado;
  const raiz = document.documentElement;
  const naImpressao = () => raiz.hasAttribute("data-vidro-print");

  // mola com pouco exagero (para altura e cascatas): mesma conta do motor, mais amortecida
  function mola(z, oscil) {
    const w = 2 * Math.PI * oscil, wd = w * Math.sqrt(1 - z * z), p = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      p.push((1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))).toFixed(3));
    }
    p[40] = "1";
    return `linear(${p.join(", ")})`;
  }
  const SUAVE = mola(0.72, 1.3);
  const MOLA = L.mola;
  try {
    if (CSS.supports("transition-timing-function", SUAVE)) raiz.style.setProperty("--lqm-mola-suave", SUAVE);
  } catch {}
  const curva = (c) => { try { return CSS.supports("transition-timing-function", c) ? c : "cubic-bezier(0.3, 1.2, 0.5, 1)"; } catch { return "ease-out"; } };
  const C_MOLA = curva(MOLA), C_SUAVE = curva(SUAVE);
  const visivel = (el) => !!(el && el.isConnected && el.getClientRects().length);

  // ----- <details>: recorta só enquanto mexe (depois, menus de dentro podem sair do quadro) -----
  document.addEventListener("click", (e) => {
    if (!pode() || e.defaultPrevented) return;
    const s = e.target.closest && e.target.closest("summary");
    const d = s && s.parentElement;
    if (!d || d.tagName !== "DETAILS" || d.firstElementChild !== s) return;
    d.classList.add("lqm-mexe");
    clearTimeout(d._lqmMexe);
    d._lqmMexe = setTimeout(() => d.classList.remove("lqm-mexe"), 650);
  }, true);

  // ----- áreas abertas por botão (aria-controls + aria-expanded, sem Bootstrap) -----
  // Só a abertura anima: fechar continua na hora (o código da página põe [hidden] direto).
  let pendente = null;
  document.addEventListener("click", (e) => {
    if (!pode()) return;
    const b = e.target.closest && e.target.closest("[aria-controls][aria-expanded]:not([data-bs-toggle])");
    const alvo = b && document.getElementById(b.getAttribute("aria-controls"));
    pendente = alvo && !visivel(alvo) ? { b, alvo } : null;
  }, true);
  document.addEventListener("click", () => {
    const v = pendente;
    pendente = null;
    if (!v) return;
    requestAnimationFrame(() => {
      const { b, alvo } = v;
      if (!visivel(alvo) || alvo.getAnimations().length) return;
      const pos = getComputedStyle(alvo).position;
      if (pos === "absolute" || pos === "fixed") {
        // flutua (sino): brota do botão
        const rb = b.getBoundingClientRect(), ra = alvo.getBoundingClientRect();
        const ox = Math.max(0, Math.min(ra.width, rb.left + rb.width / 2 - ra.left));
        const oy = rb.top + rb.height / 2 < ra.top ? 0 : ra.height;
        alvo.style.transformOrigin = `${ox}px ${oy}px`;
        const a = alvo.animate(
          [{ opacity: 0, scale: "0.6 0.4", filter: "blur(4px)" }, { opacity: 1, filter: "blur(0)", offset: 0.45 }, { opacity: 1, scale: "1 1" }],
          { duration: 550, easing: C_MOLA },
        );
        a.onfinish = a.oncancel = () => alvo.style.removeProperty("transform-origin");
      } else {
        // empurra a página ("Mais gráficos"): cresce em altura e o conteúdo desce no lugar
        const h = alvo.offsetHeight;
        if (!h || h > 2600) return;
        alvo.animate([{ height: "0px", overflow: "clip" }, { height: `${h}px`, overflow: "clip" }], { duration: h > 900 ? 520 : 440, easing: C_SUAVE });
        alvo.animate([{ opacity: 0, translate: "0 -10px" }, { opacity: 1, translate: "0 0" }], { duration: 380, easing: "ease-out" });
      }
    });
  });

  // ----- avisos (toast): entram deslizando com mola, saem encolhendo -----
  document.addEventListener("show.bs.toast", (e) => {
    if (!pode()) return;
    const t = e.target;
    t.animate(
      [{ opacity: 0, translate: "110% 0", scale: "0.92" }, { opacity: 1, offset: 0.35 }, { opacity: 1, translate: "0 0", scale: "1" }],
      { duration: 620, easing: C_MOLA },
    );
  });
  document.addEventListener("hide.bs.toast", (e) => {
    const t = e.target;
    if (t._lqmSaindo || !pode() || !visivel(t)) return;
    const inst = window.bootstrap && bootstrap.Toast.getInstance(t);
    if (!inst) return;
    e.preventDefault(); // anima primeiro e depois deixa o Bootstrap esconder
    t._lqmSaindo = true;
    const a = t.animate(
      [{ opacity: 1, scale: "1", filter: "blur(0)" }, { opacity: 0, scale: "0.82", filter: "blur(3px)" }],
      { duration: 240, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
    );
    const fim = () => {
      try { inst.hide(); } catch {}
      // se o Bootstrap não esconder (ex.: já escondido), não deixa o aviso invisível ocupando lugar
      setTimeout(() => { if (t.isConnected && t.classList.contains("show")) { a.cancel(); t._lqmSaindo = false; } }, 400);
    };
    a.onfinish = fim;
    a.oncancel = () => { if (t._lqmSaindo && t.classList.contains("show")) fim(); };
  });

  // ----- menu lateral: itens entram em cascata leve -----
  document.addEventListener("show.bs.offcanvas", (e) => {
    if (!pode()) return;
    const itens = [...e.target.querySelectorAll(".offcanvas-body > *, .offcanvas-body nav > *")].filter((x) => !x.matches("nav"));
    itens.slice(0, 18).forEach((el, i) => {
      el.animate([{ opacity: 0, translate: "-14px 0" }, { opacity: 1, translate: "0 0" }], {
        duration: 420,
        delay: 70 + i * 22,
        easing: C_SUAVE,
        fill: "backwards",
      });
    });
  });

  // ----- menus com muito texto (filtros com caixinhas): lente só nas bordas, meio fosco -----
  document.addEventListener("shown.bs.dropdown", (e) => {
    const m = e.target.parentElement && e.target.parentElement.querySelector(".dropdown-menu.show");
    if (!m) return;
    setTimeout(() => {
      if (m.classList.contains("lq-lente") && (m.querySelector("input, .form-check, table") || m.children.length > 8)) m.classList.add("lq-lente-fosca");
    }, 40);
  });

  // ----- janelas: lente nas bordas, meio fosco (só janelas de tamanho médio: o mapa custa caro) -----
  document.addEventListener("shown.bs.modal", (e) => {
    if (!pode()) return;
    const c = e.target.querySelector(".modal-content");
    if (!c || c.offsetWidth * c.offsetHeight > 700000) return;
    L.lente(c, 40, 30, 30);
    if (c.classList.contains("lq-lente")) c.classList.add("lq-lente-fosca");
  });

  // ----- caixinhas e bolinhas: "pop" ao marcar; chave: a bolinha estica como gota -----
  document.addEventListener("change", (e) => {
    const i = e.target;
    if (!pode() || naImpressao() || !(i instanceof HTMLInputElement) || (i.type !== "checkbox" && i.type !== "radio")) return;
    if (!visivel(i) || i.classList.contains("btn-check")) return;
    if (i.closest(".form-switch")) {
      i.classList.add("lqm-gota");
      clearTimeout(i._lqmGota);
      i._lqmGota = setTimeout(() => i.classList.remove("lqm-gota"), 280);
      return;
    }
    i.animate([{ scale: "1" }, { scale: "0.78", offset: 0.25 }, { scale: "1.14", offset: 0.6 }, { scale: "1" }], { duration: 380, easing: "ease-out" });
  }, true);

  // ao desligar a chave do vidro, nada fica para trás
  document.addEventListener("vidroalterado", (e) => {
    if (e.detail) return;
    document.querySelectorAll(".lqm-mexe, .lqm-gota").forEach((el) => el.classList.remove("lqm-mexe", "lqm-gota"));
  });
})();

export {};
