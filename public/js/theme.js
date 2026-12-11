/**
 * Tema claro/escuro compartilhado por TODAS as páginas.
 * Carregar no <head>, antes do CSS pintar, para evitar "flash".
 * Chave única: "theme" (light|dark)
 *
 * Evento disparado ao alternar: document "temaalterado" (detail: "light"|"dark")
 */
(function () {
  const CHAVE = "theme";

  // Fonte de teste: abra a página com ?fonte=apple (San Francisco, só em Mac/iPhone/iPad)
  // e volte com ?fonte=padrao. A escolha fica guardada neste navegador.
  try {
    const pedida = new URLSearchParams(location.search).get("fonte");
    if (pedida === "apple") localStorage.setItem("quebra-agenda:fonte", "apple");
    else if (pedida) localStorage.removeItem("quebra-agenda:fonte");
    if (localStorage.getItem("quebra-agenda:fonte") === "apple") document.documentElement.setAttribute("data-fonte", "apple");
  } catch {
    /* sem localStorage: fica a fonte padrão */
  }

  function temaSalvo() {
    try {
      return localStorage.getItem(CHAVE) === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  }

  function aplicar(tema) {
    // data-bs-theme: usado pelo Bootstrap 5.3 e pelo tema.css; data-theme: compatibilidade
    document.documentElement.setAttribute("data-bs-theme", tema);
    document.documentElement.setAttribute("data-theme", tema);

    // Ícone de qualquer botão de tema da página
    document.querySelectorAll("[data-icone-tema]").forEach((icone) => {
      icone.className = tema === "dark" ? "fas fa-sun" : "fas fa-moon";
    });

    // Compatibilidade com o id antigo (#icone-tema)
    const legado = document.getElementById("icone-tema");
    if (legado)
      legado.className = tema === "dark" ? "fas fa-sun" : "fas fa-moon";

    // Toggle de switch (index.html usa #darkModeToggle)
    const toggle = document.getElementById("darkModeToggle");
    if (toggle) toggle.checked = tema === "dark";
  }

  window.alternarTema = function () {
    const atual = document.documentElement.getAttribute("data-theme");
    const novo = atual === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(CHAVE, novo);
    } catch {
      /* sessão apenas */
    }
    aplicar(novo);
    document.dispatchEvent(new CustomEvent("temaalterado", { detail: novo }));
  };

  // Back-compat: app.js ainda chama toggleDarkMode() no index
  window.toggleDarkMode = window.alternarTema;

  // Aplicar já (evita flash)
  aplicar(temaSalvo());

  // Reaplicar após DOM pronto (para achar ícones/toggles)
  document.addEventListener("DOMContentLoaded", () => aplicar(temaSalvo()));
})();
