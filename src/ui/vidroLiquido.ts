// Versão TypeScript do js/vidro-liquido.js do Farol v7.01 (feita à mão: é tela, não regra).
// Importado em main.tsx. O CSS (public/css/vidro-liquido*.css) vem pela sincronização.
/**
 * vidro-liquido — a parte "líquida" do Liquid Glass (v6.97). Só age com html[data-vidro="on"].
 * Estilos em css/vidro-liquido.css. Ver o cabeçalho de lá.
 *  - gota: no clique numa aba (.segmentos / .btn-group e os grupos cadastrados com Liquido.grupo),
 *    anima o ::before da nova escolhida saindo da posição da antiga (Web Animations, pseudoElement);
 *  - lente: backdrop-filter com um filtro SVG (feDisplacementMap) cujo mapa é desenhado num
 *    canvas do tamanho do elemento. Só Chrome/Edge aplicam filtro SVG no backdrop-filter.
 */
const raiz = document.documentElement;
// Farol v7.01: o movimento vale para todos (html[data-anima="on"], de ./tema); a lente e o modo
// leve continuam só do vidro (html[data-vidro="on"], hoje desativado)
const ligado = () => raiz.getAttribute("data-anima") === "on";
const vidro = () => raiz.getAttribute("data-vidro") === "on";
const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
// modo leve (máquina fraca, ./vidroProtecao.ts): sem animações em JS nem lente (Farol v7.00)
const leve = () => vidro() && raiz.hasAttribute("data-vidro-leve");

// mola amortecida como função linear() do CSS (passa um pouco do ponto e volta)
function mola(z = 0.5, oscil = 1.6): string {
  const w = 2 * Math.PI * oscil, wd = w * Math.sqrt(1 - z * z), p: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    p.push((1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))).toFixed(3));
  }
  p[40] = "1";
  return `linear(${p.join(", ")})`;
}
const MOLA = mola();
try { CSS.supports("transition-timing-function", MOLA) && raiz.style.setProperty("--lq-mola", MOLA); } catch {}

// ----- 1. gota que escorre -----
// Grupos de "uma escolha só" (abas, seletores). Cada um: o contêiner e o item escolhido dentro
// dele. Outros arquivos cadastram os seus com Liquido.grupo(contêiner, escolhido); o CSS do
// escolhido precisa desenhar o fundo no ::before (ver css/vidro-liquido.css).
type Grupo = { g: string; a: string };
const grupos: Grupo[] = [{ g: ".segmentos", a: ".segmento.ativo" }, { g: ".btn-group", a: ".btn.active, .btn-check:checked + .btn" }];
const grupoDe = (alvo: Element | null): { c: Element; d: Grupo } | null => {
  if (!alvo || !alvo.closest) return null;
  let melhor: { c: Element; d: Grupo } | null = null; // o contêiner mais próximo do clique
  for (const d of grupos) {
    const c = alvo.closest(d.g);
    if (c && (!melhor || melhor.c.contains(c))) melhor = { c, d };
  }
  return melhor;
};
const ativoDe = (gd: { c: Element; d: Grupo } | null): HTMLElement | null | undefined => gd && [...gd.c.querySelectorAll<HTMLElement>(gd.d.a)].find((el) => el.closest(gd!.d.g) === gd!.c);
let antes: { r: DOMRect; x: number; y: number; gd: { c: Element; d: Grupo } | null } | null = null;
document.addEventListener("pointerdown", (e) => {
  const gd = grupoDe(e.target as Element | null);
  const a = ativoDe(gd);
  antes = a ? { r: a.getBoundingClientRect(), x: e.clientX, y: e.clientY, gd } : null;
}, true);
document.addEventListener("click", () => {
  if (!antes || !ligado() || reduz || leve()) return;
  const v = antes; antes = null;
  // a aba pode demorar a trocar (o painel recalcula): espera até ~1,2 s pela nova escolhida
  let quadros = 0;
  const esperar = (): void => {
    // o contêiner do toque, se continua na página (elementFromPoint a cada quadro força layout)
    const a = ativoDe(v.gd && v.gd.c.isConnected ? v.gd : grupoDe(document.elementFromPoint(v.x, v.y)));
    const r = a && a.getBoundingClientRect();
    const mudou = r && (Math.abs(r.left - v.r.left) > 2 || Math.abs(r.top - v.r.top) > 2);
    if (!mudou) {
      if (++quadros < 72) requestAnimationFrame(esperar);
      return;
    }
    escorrer(a!, v.r, r!);
  };
  requestAnimationFrame(esperar);
}, true);

/**
 * Gota "emprestada" (v7.01, Farol sem vidro): o vidro desenha a gota com CSS próprio de cada
 * grupo; sem ele, copia o visual que o item escolhido já tem (fundo, borda, cantos, sombra)
 * para o ::before só enquanto escorre, e devolve tudo no fim. Devolve a função que desfaz,
 * ou null quando não há o que escorrer (item sem fundo, ou que já usa o ::before).
 */
const LADOS = ["Top", "Right", "Bottom", "Left"];
const PROPS = ["--lqg-bg", "--lqg-img", "--lqg-raio", "--lqg-sombra", "--lqg-b", "--lqg-bc", "--lqg-inset"];
function emprestarGota(el: HTMLElement): (() => void) | null {
  if (vidro()) return () => {};
  const antes = getComputedStyle(el, "::before").content;
  if (antes && antes !== "none" && antes !== "normal") return null;
  const cs = getComputedStyle(el);
  const semCor = /^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor);
  if (semCor && cs.backgroundImage === "none") return null;
  // cada lado com a sua borda (ex.: a faixa do Backlog tem só a barra colorida em cima)
  const ler = (k: string) => cs.getPropertyValue(k);
  const larg = LADOS.map((l) => ler(`border-${l.toLowerCase()}-width`)), cores = LADOS.map((l) => ler(`border-${l.toLowerCase()}-color`));
  const v = [cs.backgroundColor, cs.backgroundImage, cs.borderRadius, cs.boxShadow, larg.join(" "), cores.join(" "),
    larg.map((w) => `-${w}`).join(" ")];
  PROPS.forEach((p, i) => el.style.setProperty(p, v[i]));
  const mexidos: [HTMLElement, string, string][] = [];
  const camada = (x: HTMLElement, z: string) => {
    const c = getComputedStyle(x);
    mexidos.push([x, x.style.position, x.style.zIndex]);
    if (c.position === "static") x.style.position = "relative";
    x.style.zIndex = z;
  };
  camada(el, "0");
  // os vizinhos ficam acima da gota: ela passa por baixo e o texto deles não some
  const irmaos = el.parentElement ? ([...el.parentElement.children] as HTMLElement[]) : [];
  if (irmaos.length <= 30) irmaos.forEach((x) => x !== el && camada(x, "1"));
  el.classList.add("lq-gota");
  return () => {
    el.classList.remove("lq-gota");
    PROPS.forEach((p) => el.style.removeProperty(p));
    mexidos.forEach(([x, p, z]) => { x.style.position = p; x.style.zIndex = z; });
  };
}
// anima o ::before com a gota emprestada (sem vidro) e devolve tudo ao terminar
function animarGota(el: HTMLElement, quadros: Keyframe[], opcoes: KeyframeAnimationOptions) {
  const desfaz = emprestarGota(el);
  if (!desfaz) return null;
  const an = el.animate(quadros, { ...opcoes, pseudoElement: "::before" });
  an.finished.then(desfaz, desfaz);
  return an;
}

function escorrer(a: HTMLElement, de: DOMRect, r: DOMRect) {
  const oL = de.left - r.left, oR = de.right - r.left, nW = r.width;
  const dir = r.left > de.left ? 1 : -1;
  // no meio do caminho a gota estica: a borda da frente corre mais que a de trás
  const mL = dir > 0 ? oL + 0.25 * (0 - oL) : oL + 0.8 * (0 - oL);
  const mR = dir > 0 ? oR + 0.8 * (nW - oR) : oR + 0.25 * (nW - oR);
  const dy = de.top - r.top;
  const caixa = (l: number, rr: number, y = 0, sy = 1) => `translate(${l}px, ${y}px) scale(${(rr - l) / nW}, ${sy})`;
  const an = animarGota(
    a,
    [
      { transform: caixa(oL, oR, dy), offset: 0, easing: "cubic-bezier(.5,0,.6,1)" },
      { transform: caixa(mL, mR, dy * 0.4, 0.86), offset: 0.38, easing: MOLA },
      { transform: caixa(0, nW), offset: 1 },
    ],
    { duration: 720 },
  );
  if (!an) return;
  // o texto da nova aba só fica claro quando a gota chega embaixo dele
  const irma = [...(a.parentElement ? a.parentElement.children : [])].find((x) => x !== a && (x as HTMLElement).offsetParent);
  const cor = irma ? getComputedStyle(irma).color : "";
  if (cor) a.animate([{ color: cor }, { color: cor, offset: 0.3 }, {}], { duration: 520, easing: "ease-out" });
}

// ----- 4. efeito lente: o fundo se curva nas bordas (Chrome/Edge: backdrop-filter com filtro SVG) -----
const suporta = /Chrome\//.test(navigator.userAgent) && !/Edg\/|OPR\//.test(navigator.userAgent) || /Edg\//.test(navigator.userAgent);
let svg: SVGSVGElement | undefined, n = 0;
// o mapa e o <filter> dependem só do tamanho e dos parâmetros: guarda e reaproveita
const filtros = new Map<string, string>();
function mapa(w: number, h: number, borda: number): string {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!, img = ctx.createImageData(w, h);
  // borda convexa: perto da borda, mostra (comprimido) o que está um pouco para FORA da placa
  const k = (x0: number) => Math.sign(x0) * (1 - Math.sqrt(1 - x0 * x0)); // perfil circular, como a borda de uma lente
  const d = (x: number, t: number) => (x < borda ? -(1 - x / borda) : x > t - borda ? 1 - (t - x) / borda : 0);
  // R só depende da coluna e G só da linha: calcula uma vez por coluna/linha (mesmos valores)
  const R = new Uint8ClampedArray(w), G = new Uint8ClampedArray(h);
  for (let x = 0; x < w; x++) R[x] = 128 + 127 * k(d(x, w));
  for (let y = 0; y < h; y++) G[y] = 128 + 127 * k(d(y, h));
  const px = img.data;
  for (let y = 0, i = 0; y < h; y++) {
    const g = G[y];
    for (let x = 0; x < w; x++, i += 4) { px[i] = R[x]; px[i + 1] = g; px[i + 2] = 128; px[i + 3] = 255; }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
function lente(el: HTMLElement, forca = 38, borda = 26, desfoque = 14) {
  if (!suporta || !vidro() || leve() || !el.offsetWidth) return;
  const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
  if (el.dataset.lq === `${w}x${h}`) return;
  if (!svg) {
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("style", "position:absolute;width:0;height:0");
    document.body.appendChild(svg);
  }
  const chave = `${w}x${h}|${forca}|${borda}|${desfoque}`;
  let id = filtros.get(chave);
  if (!id) {
    id = `lq-lente-${++n}`;
    filtros.set(chave, id);
    svg.insertAdjacentHTML("beforeend",
    `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceGraphic" stdDeviation="${desfoque / 3}" result="b"/>` +
    `<feImage href="${mapa(w, h, borda)}" x="0" y="0" width="${w}" height="${h}" result="m"/>` +
    `<feDisplacementMap in="b" in2="m" scale="${forca}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
    `<feColorMatrix in="d" type="saturate" values="1.7"/></filter>`);
  }
  el.dataset.lq = `${w}x${h}`;
  el.classList.add("lq-lente");
  el.style.setProperty("backdrop-filter", `url(#${id})`);
  el.style.setProperty("-webkit-backdrop-filter", `url(#${id})`);
}
(window as unknown as { lqLente: typeof lente }).lqLente = lente;

/**
 * API para os outros arquivos do vidro (js/vidro-liquido-*.js):
 *  Liquido.grupo(contêiner, escolhido)  cadastra um grupo de abas/seletores para a gota;
 *  Liquido.escorrer(el, deRect, paraRect)  anima o ::before de el saindo de deRect;
 *  Liquido.lente(el, forca, borda, desfoque)  aplica a lente (Chrome/Edge; tira ao desligar);
 *  Liquido.mola  a curva de mola (CSS linear()); Liquido.ligado(), Liquido.parado.
 */
(window as unknown as { Liquido: unknown }).Liquido = {
  grupo: (g: string, a: string) => grupos.push({ g, a }),
  escorrer,
  lente,
  animarGota,
  mola: MOLA,
  ligado,
  get parado() { return reduz || leve(); },
};
// ao desligar a chave do vidro, a lente sai dos menus (o estilo é colocado direto no elemento)
document.addEventListener("vidroalterado", (e) => {
  if ((e as CustomEvent<boolean>).detail) return;
  document.querySelectorAll<HTMLElement>(".lq-lente").forEach((el) => {
    el.classList.remove("lq-lente", "lq-lente-fosca");
    el.style.removeProperty("backdrop-filter");
    el.style.removeProperty("-webkit-backdrop-filter");
    delete el.dataset.lq;
  });
});
document.addEventListener("shown.bs.dropdown", (e) => {
  const pai = (e.target as HTMLElement | null)?.parentElement;
  const m = pai && pai.querySelector<HTMLElement>(".dropdown-menu.show");
  if (m) setTimeout(() => lente(m), 20);
});
document.addEventListener("shown.bs.offcanvas", (e) => {
  const o = e.target as HTMLElement;
  lente(o, 46, 34, 42);
  o.classList.add("lq-lente-fosca");
});

export {};
