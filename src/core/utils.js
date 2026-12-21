// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v6.77 (js/utils.js).
// Não edite à mão: mude no Farol e rode o script de novo.
/* eslint-disable */
// @ts-nocheck
/**
 * Utilitários compartilhados. Carregar ANTES dos demais scripts.
 */
const APP_VERSION = "6.77"; // histórico de versões: CHANGELOG.txt
const APP_NOME = "Farol";

function escapeHtml(valor) {
  if (valor === null || valor === undefined) return "";
  return String(valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Mensagem rápida no canto da tela. O texto é SEMPRE escapado.
function showToast(mensagem, tipo = "info", titulo = "") {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container position-fixed bottom-0 end-0 p-3";
    container.style.zIndex = "1100";
    document.body.appendChild(container);
  }
  const cores = {
    success: "bg-success text-white",
    warning: "bg-warning text-dark",
    danger: "bg-danger text-white",
    info: "bg-info text-dark",
  };
  const el = document.createElement("div");
  el.className = `toast ${cores[tipo] || cores.info}`;
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.dataset.bsDelay = "4000";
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

const fmtNum = (n) => Number(n || 0).toLocaleString("pt-BR");

/**
 * Cor de uma faixa de QB% (ok, atencao, alerta, critico): vem do tema.css
 * (--faixa-ok ...), para as cores ficarem num lugar só e mudarem no tema escuro.
 * Sem o tema, usa a cor do config.js.
 */
function corFaixa(f) {
  if (!f) return "#9aa3a8";
  const v = typeof getComputedStyle === "function" ? getComputedStyle(document.documentElement).getPropertyValue(`--faixa-${f.chave}`).trim() : "";
  return v || f.cor;
}
const fmtPct = (v) =>
  v === null || v === undefined || Number.isNaN(v)
    ? "—"
    : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

function fmtDataHora(ms) {
  const d = new Date(ms);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function fmtHora(ms) {
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// Agrupa uma lista: chave(item) -> [itens]
function agruparPor(lista, chave) {
  const mapa = new Map();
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
const Carregando = (() => {
  let timer = null;
  const el = () => document.getElementById("app-carregando");
  function criar(texto) {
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
    o.querySelector(".carregando-texto").textContent = texto || "Carregando…";
    return o;
  }
  function mostrar(texto, atrasoMs = 120) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const o = criar(texto);
      o.classList.remove("saindo");
      o.hidden = false;
    }, Math.max(0, atrasoMs));
  }
  function ocultar() {
    clearTimeout(timer);
    const o = el();
    if (!o) return;
    o.classList.add("saindo");
    setTimeout(() => o.parentNode && o.parentNode.removeChild(o), 250);
  }
  return { mostrar, ocultar };
})();

export { APP_VERSION, APP_NOME, escapeHtml, showToast, fmtNum, corFaixa, fmtPct, fmtDataHora, fmtHora, agruparPor, Carregando };
