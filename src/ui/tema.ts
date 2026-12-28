// Tema claro/escuro (versão TypeScript do js/theme.js do Farol). É importado ANTES do
// App em main.tsx: o tema salvo vale antes de a primeira tela pintar.
// Chave única: "theme" (light|dark). Ao alternar, dispara document "temaalterado"
// (detail: "light" | "dark").

type Tema = "light" | "dark";

declare global {
  interface Window {
    alternarTema?: () => void;
    toggleDarkMode?: () => void;
    alternarVidro?: () => void;
  }
}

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

function temaSalvo(): Tema {
  try {
    return localStorage.getItem(CHAVE) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function aplicar(tema: Tema) {
  // data-bs-theme: usado pelo Bootstrap 5.3 e pelo tema.css; data-theme: compatibilidade
  document.documentElement.setAttribute("data-bs-theme", tema);
  document.documentElement.setAttribute("data-theme", tema);
  // ícone de qualquer botão de tema da página
  document.querySelectorAll("[data-icone-tema]").forEach((icone) => {
    icone.className = tema === "dark" ? "fas fa-sun" : "fas fa-moon";
  });
}

window.alternarTema = () => {
  const novo: Tema = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(CHAVE, novo);
  } catch {
    /* sessão apenas */
  }
  aplicar(novo);
  document.dispatchEvent(new CustomEvent("temaalterado", { detail: novo }));
};
window.toggleDarkMode = window.alternarTema;

// ----- Animações (Farol v7.01): fazem parte do sistema, para todos (sem chave). html[data-anima="on"]
// liga o movimento de public/css/vidro-liquido*.css e ./vidroLiquido*.ts; só "reduzir movimento" desliga.
document.documentElement.setAttribute("data-anima", "on");

// ----- Visual "Liquid Glass" (Farol v6.94): html[data-vidro="on"], public/css/vidro*.css -----
// Farol v7.01: DESATIVADO (estava pesado). A chave sai do menu e o vidro fica desligado para todos.
export const VIDRO_DISPONIVEL = false;
// Chave "quebra-agenda:vidro" (on|off), desligado por padrão; também pela URL: ?vidro=on / ?vidro=off.
// Ao alternar, dispara document "vidroalterado" (detail: true | false).
const CHAVE_VIDRO = "quebra-agenda:vidro";
try {
  const pedido = new URLSearchParams(location.search).get("vidro");
  if (pedido === "on" || pedido === "off") localStorage.setItem(CHAVE_VIDRO, pedido);
} catch {
  /* sem localStorage */
}

export function vidroLigado(): boolean {
  return document.documentElement.getAttribute("data-vidro") === "on";
}

function vidroSalvo(): boolean {
  if (!VIDRO_DISPONIVEL) return false;
  try {
    return localStorage.getItem(CHAVE_VIDRO) === "on";
  } catch {
    return false;
  }
}

function aplicarVidro(ligado: boolean) {
  if (ligado) document.documentElement.setAttribute("data-vidro", "on");
  else document.documentElement.removeAttribute("data-vidro");
}

window.alternarVidro = () => {
  if (!VIDRO_DISPONIVEL) return;
  const novo = !vidroLigado();
  try {
    localStorage.setItem(CHAVE_VIDRO, novo ? "on" : "off");
  } catch {
    /* sessão apenas */
  }
  aplicarVidro(novo);
  document.dispatchEvent(new CustomEvent("vidroalterado", { detail: novo }));
};
aplicarVidro(vidroSalvo());

// aplicar já (evita flash) e de novo quando a tela existir (para achar os ícones)
aplicar(temaSalvo());
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => aplicar(temaSalvo()));

