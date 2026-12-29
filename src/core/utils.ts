// CONVERTIDO para TypeScript a partir do Farol (js/utils.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e o script avisa quando ele muda lá (aí a mudança tem
// de ser trazida para cá à mão). A versão (APP_VERSION) NÃO entra nessa conta: ela
// continua vindo do Farol a cada sincronização, em versao-farol.js.
import { APP_VERSION } from "./versao-farol";

/** Faixa de QB% do config.js (ok, atencao, alerta, critico). */
export interface Faixa {
  chave: string;
  cor: string;
  rotulo?: string;
  legenda?: string;
  ate?: number;
}

export type TipoToast = "success" | "warning" | "danger" | "info";

// Bootstrap vem por <script> (global), como no Farol.
declare const bootstrap: { Toast: new (el: Element) => { show(): void } };

/**
 * Utilitários compartilhados. Carregar ANTES dos demais scripts.
 */
export { APP_VERSION };
export const APP_NOME = "Farol";

export function escapeHtml(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  return String(valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** v7.10 (Farol): contrato com link para a página Contrato. A v2 não tem essa página: só o texto. */
export function linkContrato(ctr: unknown, texto?: string): string {
  const c = String(ctr ?? "").trim();
  return escapeHtml((texto === undefined ? c : texto) || "—");
}

// Mensagem rápida no canto da tela. O texto é SEMPRE escapado.
export function showToast(mensagem: string, tipo: TipoToast | string = "info", titulo = ""): void {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container position-fixed bottom-0 end-0 p-3";
    container.style.zIndex = "1100";
    document.body.appendChild(container);
  }
  const cores: Record<TipoToast, string> = {
    success: "bg-success text-white",
    warning: "bg-warning text-dark",
    danger: "bg-danger text-white",
    info: "bg-info text-dark",
  };
  const el = document.createElement("div");
  el.className = `toast ${cores[tipo as TipoToast] || cores.info}`;
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.dataset.bsDelay = tipo === "danger" ? "20000" : "4000"; // erro fica mais tempo para dar tempo de ler
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${titulo ? `<strong>${escapeHtml(titulo)}</strong><br>` : ""}${escapeHtml(mensagem)}</div>
      <button type="button" class="btn-close ${tipo === "warning" || tipo === "info" ? "" : "btn-close-white"} me-2 m-auto"
              data-bs-dismiss="toast" aria-label="Fechar"></button>
    </div>`;
  container.appendChild(el);
  new bootstrap.Toast(el).show();
  el.addEventListener("hidden.bs.toast", () => el.remove());
}

export const fmtNum = (n: unknown): string => Number(n || 0).toLocaleString("pt-BR");

/**
 * Cor de uma faixa de QB% (ok, atencao, alerta, critico): vem do tema.css
 * (--faixa-ok ...), para as cores ficarem num lugar só e mudarem no tema escuro.
 * Sem o tema, usa a cor do config.js.
 */
export function corFaixa(f: Faixa | null | undefined): string {
  if (!f) return "#9aa3a8";
  const v =
    typeof getComputedStyle === "function" ? getComputedStyle(document.documentElement).getPropertyValue(`--faixa-${f.chave}`).trim() : "";
  return v || f.cor;
}
export const fmtPct = (v: number | null | undefined): string =>
  v === null || v === undefined || Number.isNaN(v)
    ? "—"
    : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

export function fmtDataHora(ms: number | string | Date): string {
  const d = new Date(ms);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/**
 * Hora em que o TOA GEROU o arquivo, para MOSTRAR e para contar prazos (igual ao Farol v6.84).
 * O .xlsx guarda essa hora em UTC e o leitor a lê como hora local: no Brasil, 3 h a mais. Os
 * valores guardados ficam como estão (todos têm o mesmo desvio, então "o mais novo vence"
 * continua certo); só o que aparece na tela e os prazos passam por aqui.
 */
export function horaDoToa(ms: unknown): number {
  const n = Number(ms) || 0;
  return n ? n - new Date(n).getTimezoneOffset() * 60000 : 0;
}

export function fmtHora(ms: number | string | Date): string {
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// Agrupa uma lista: chave(item) -> [itens]
export function agruparPor<T, K>(lista: Iterable<T>, chave: (item: T) => K): Map<K, T[]> {
  const mapa = new Map<K, T[]>();
  for (const item of lista) {
    const k = chave(item);
    let g = mapa.get(k);
    if (!g) mapa.set(k, (g = []));
    g.push(item);
  }
  return mapa;
}

// Tela de carregamento (modo nuvem: os dados online levam um tempinho para chegar).
// Só aparece se o carregamento passar de um instante (evita "piscar" quando é rápido).
export const Carregando = (() => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const el = () => document.getElementById("app-carregando");
  function criar(texto?: string): HTMLElement {
    let o = el();
    if (!o) {
      o = document.createElement("div");
      o.id = "app-carregando";
      o.className = "carregando-overlay";
      o.setAttribute("role", "status");
      o.setAttribute("aria-live", "polite");
      o.innerHTML =
        '<div class="carregando-caixa"><div class="carregando-spinner" aria-hidden="true"></div>' +
        '<p class="carregando-texto"></p></div>';
      (document.body || document.documentElement).appendChild(o);
    }
    o.querySelector(".carregando-texto")!.textContent = texto || "Carregando…";
    return o;
  }
  function mostrar(texto?: string, atrasoMs = 120): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const o = criar(texto);
      o.classList.remove("saindo");
      o.hidden = false;
    }, Math.max(0, atrasoMs));
  }
  function ocultar(): void {
    clearTimeout(timer);
    const o = el();
    if (!o) return;
    o.classList.add("saindo");
    setTimeout(() => o.parentNode && o.parentNode.removeChild(o), 250);
  }
  return { mostrar, ocultar };
})();

/** O texto tem todas as palavras da busca? Sem acento, e "car speed" acha "CAR-SPEED_02". */
export function buscaCombina(texto: string, busca: string): boolean {
  const limpar = (s: string) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const n = ` ${limpar(texto)}`;
  // cada palavra digitada vale inteira ("sal-x" não vira "sal" e "x"); a curta só casa no começo de uma palavra
  return String(busca ?? "")
    .split(/\s+/)
    .map(limpar)
    .every((p) => n.includes(p.length <= 2 ? ` ${p}`.trimEnd() : p));
}
