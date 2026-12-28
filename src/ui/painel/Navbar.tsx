import { useEffect, useState, type ReactNode } from "react";
import { VIDRO_DISPONIVEL, vidroLigado } from "../tema";
import { APP_NOME, APP_VERSION } from "../../core/utils";

// Marca do Farol (v6.99): redesenho em vetor da referência do dono, inspirada no Farol da
// Barra. Mesmo desenho do Farol (js/components/Navbar.js) e do public/favicon.svg. Texto fixo,
// sem dado nenhum; "p" prefixa os ids dos degradês (a marca aparece 2 vezes).
const LOGO_FAROL = (p: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" focusable="false"><defs><linearGradient id="${p}lf-e" x1="27" y1="0" x2="3" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f6b81c"/><stop offset="1" stop-color="#f6b81c" stop-opacity="0.15"/></linearGradient><linearGradient id="${p}lf-d" x1="37" y1="0" x2="61" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f6b81c"/><stop offset="1" stop-color="#f6b81c" stop-opacity="0.15"/></linearGradient><linearGradient id="${p}la-e" x1="27" y1="0" x2="9" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3a9ad9"/><stop offset="1" stop-color="#3a9ad9" stop-opacity="0.2"/></linearGradient><linearGradient id="${p}la-d" x1="37" y1="0" x2="55" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3a9ad9"/><stop offset="1" stop-color="#3a9ad9" stop-opacity="0.2"/></linearGradient></defs><g stroke-linecap="round"><path d="M27 13.2 L5 6.5 M27 14.5 L3.5 14.2 M27 15.8 L5.5 22" stroke="url(#${p}lf-e)" stroke-width="1.6"/><path d="M37 13.2 L59 6.5 M37 14.5 L60.5 14.2 M37 15.8 L58.5 22" stroke="url(#${p}lf-d)" stroke-width="1.6"/><path d="M27 12.2 L10 4 M27 16.8 L10 26" stroke="url(#${p}la-e)" stroke-width="1"/><path d="M37 12.2 L54 4 M37 16.8 L54 26" stroke="url(#${p}la-d)" stroke-width="1"/></g><circle cx="32" cy="14.5" r="5.5" fill="#ffd54a" opacity="0.45"/><path d="M14.2 43 A18 18 0 0 1 26.6 26" fill="none" stroke="#3a9ad9" stroke-width="1.2"/><path d="M37.4 26 A18 18 0 0 1 49.8 43" fill="none" stroke="#3a9ad9" stroke-width="1.2"/><path d="M17.8 43 A14.4 14.4 0 0 1 21.6 33" fill="none" stroke="#9fb4c8" stroke-width="0.9"/><path d="M44.6 30.4 L47 28.2" stroke="#3a9ad9" stroke-width="1"/><circle cx="47.6" cy="27.6" r="1.4" fill="#fff" stroke="#3a9ad9" stroke-width="1"/><path d="M18.6 31.2 l1.4 -.8 l1.4 .8 v1.6 l-1.4 .8 l-1.4 -.8 Z" fill="#fff" stroke="#3a9ad9" stroke-width="0.9"/><path d="M32 3.6 V6.4" stroke="#13294b" stroke-width="1"/><path d="M29.2 9 Q32 5.2 34.8 9 Z" fill="#13294b"/><rect x="28.8" y="9" width="6.4" height="6.6" fill="#13294b"/><rect x="30" y="10.2" width="1.6" height="4.2" fill="#fff6c8"/><rect x="32.4" y="10.2" width="1.6" height="4.2" fill="#fff6c8"/><rect x="27" y="15.6" width="10" height="2.2" rx="0.5" fill="#13294b"/><path d="M28 17.8 H36 L37.8 43 H26.2 Z" fill="#13294b"/><path d="M27.6 23.4 H36.4 L36.9 29.6 H27.1 Z M26.9 33 H37.1 L37.6 39.2 H26.4 Z" fill="#fff"/><path d="M31.2 25 h1.6 v2.6 h-1.6 Z M31.2 34.8 h1.6 v2.6 h-1.6 Z" fill="#13294b"/><path d="M37.6 38.5 L41 36 L44.4 38.5 V43 H37.6 Z" fill="#dfe5ec" stroke="#13294b" stroke-width="0.9"/><path d="M11 43 H53 L55.5 53 H8.5 Z" fill="#13294b"/><path d="M12 45.2 H52" stroke="#dfe5ec" stroke-width="0.9"/><path d="M9.6 43 V39.6 Q11.4 37.4 13.2 39.6 V43 Z M50.8 43 V39.6 Q52.6 37.4 54.4 39.6 V43 Z M22.4 43 V40.4 Q24 38.6 25.6 40.4 V43 Z" fill="#13294b"/><path d="M17.6 53 V49.4 Q19 47.6 20.4 49.4 V53 Z" fill="none" stroke="#dfe5ec" stroke-width="0.9"/><path d="M31 48 H35.5 L38.5 51 H42" fill="none" stroke="#3a9ad9" stroke-width="1"/><circle cx="31" cy="48" r="1.1" fill="#3a9ad9"/><path d="M10 54.5 Q21 51 32 54.5 T54 53.5 Q49 59.5 32 60 Q17 59.5 10 54.5 Z" fill="#2d8fd6"/><path d="M14 56.4 Q24 53.6 33 56.4 T52 55.4" fill="none" stroke="#fff" stroke-width="1.1" opacity="0.9"/></svg>`;

function MarcaFarol({ classe = "", p }: { classe?: string; p: string }) {
  return <i className={`marca-farol ${classe}`.trim()} aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGO_FAROL(p) }} />;
}

export type Aba = "painel" | "nacional" | "vitrine";

// Páginas do menu lateral. As que têm "aba" já existem no v2; as outras são do Farol e
// ainda não foram migradas (aparecem desabilitadas, "em breve").
const PAGINAS: { rotulo: string; icone: string; aba?: Aba }[] = [
  { rotulo: "Painel", icone: "fa-chart-pie", aba: "painel" },
  { rotulo: "Nacional", icone: "fa-map-location-dot", aba: "nacional" },
  { rotulo: "Vitrine", icone: "fa-wand-magic-sparkles", aba: "vitrine" },
  { rotulo: "Backlog", icone: "fa-list-check" },
  { rotulo: "Dashboard", icone: "fa-chart-line" },
  { rotulo: "Técnicos", icone: "fa-users-gear" },
  { rotulo: "Antiquebra", icone: "fa-clipboard-check" },
  { rotulo: "Agenda D+1", icone: "fa-calendar-day" },
  { rotulo: "Capacidade D+1", icone: "fa-people-arrows" },
];

/** Fecha o menu lateral (offcanvas do Bootstrap, carregado no index.html). */
function fecharMenu() {
  const el = document.getElementById("menu-lateral");
  const bs = (window as any).bootstrap;
  if (el && bs?.Offcanvas) bs.Offcanvas.getOrCreateInstance(el).hide();
}

/**
 * Barra do topo + menu lateral (hambúrguer) — mesmo markup do js/components/Navbar.js do Farol:
 * ☰ no canto, marca, página atual e, à direita, as ações da página. O menu lateral tem as
 * páginas, o backup e o tema.
 */
export function Navbar({
  aba,
  setAba,
  acoes,
  alertas,
  onBackup,
}: {
  aba: Aba;
  setAba: (a: Aba) => void;
  acoes?: ReactNode;
  alertas?: ReactNode;
  onBackup?: () => void;
}) {
  const atual = PAGINAS.find((p) => p.aba === aba);
  return (
    <>
      <nav className="navbar navbar-dark">
        <div className="container-fluid gap-2">
          <div className="d-flex align-items-center gap-2 nav-esq">
            <button
              type="button"
              className="btn-menu"
              data-bs-toggle="offcanvas"
              data-bs-target="#menu-lateral"
              aria-controls="menu-lateral"
              aria-label="Abrir menu"
              title="Menu"
            >
              <i className="fas fa-bars" aria-hidden="true"></i>
            </button>
            <a
              className="navbar-brand mb-0 h1 d-flex align-items-center text-decoration-none"
              href="#"
              onClick={(e) => {
                e.preventDefault();
                setAba("painel");
              }}
            >
              <MarcaFarol classe="me-2" p="nb-" />
              <span>{String(APP_NOME)}</span>
              <small className="versao ms-2">v{String(APP_VERSION)}</small>
            </a>
            {atual ? (
              <span className="nav-atual">
                <i className={`fas ${atual.icone}`} aria-hidden="true"></i>
                {atual.rotulo}
              </span>
            ) : null}
          </div>
          <div className="d-flex align-items-center flex-wrap gap-2">
            {alertas}
            <span id="acoes-slot" className="d-flex align-items-center">
              {acoes}
            </span>
          </div>
        </div>
      </nav>
      <div
        className="offcanvas offcanvas-start menu-lateral"
        tabIndex={-1}
        id="menu-lateral"
        aria-labelledby="menu-lateral-titulo"
      >
        <div className="offcanvas-header">
          <h2 className="offcanvas-title menu-marca" id="menu-lateral-titulo">
            <MarcaFarol p="ml-" />
            <span>{String(APP_NOME)}</span>
            <small className="versao">v{String(APP_VERSION)}</small>
          </h2>
          <button type="button" className="btn-close" data-bs-dismiss="offcanvas" aria-label="Fechar menu"></button>
        </div>
        <div className="offcanvas-body">
          <div className="menu-secao">Páginas</div>
          <nav className="menu-paginas" aria-label="Páginas">
            {PAGINAS.map((p) => {
              const ativa = !!p.aba && p.aba === aba;
              return (
                <a
                  key={p.rotulo}
                  className={`menu-pagina${ativa ? " ativa" : ""}${p.aba ? "" : " menu-em-breve"}`}
                  href="#"
                  aria-current={ativa ? "page" : undefined}
                  aria-disabled={p.aba ? undefined : true}
                  title={p.aba ? undefined : "Ainda não migrada para o v2 (em breve)"}
                  onClick={(e) => {
                    e.preventDefault();
                    if (!p.aba) return;
                    setAba(p.aba);
                    fecharMenu();
                  }}
                >
                  <i className={`fas ${p.icone}`} aria-hidden="true"></i>
                  <span>{p.rotulo}</span>
                  {p.aba ? null : <small className="ms-auto texto-suave">em breve</small>}
                </a>
              );
            })}
          </nav>
          <div className="menu-secao">Ferramentas</div>
          <button
            type="button"
            id="btn-backup"
            className="menu-item"
            data-bs-dismiss="offcanvas"
            aria-haspopup="dialog"
            title="Backup: salvar/restaurar tudo que está guardado neste computador"
            onClick={onBackup}
          >
            <i className="fas fa-database" aria-hidden="true"></i>
            <span>Backup</span>
          </button>
          <button
            type="button"
            className="menu-item"
            aria-label="Alternar tema claro/escuro"
            onClick={() => (window as any).alternarTema?.()}
          >
            <i data-icone-tema className="fas fa-moon" aria-hidden="true"></i>
            <span>Tema claro / escuro</span>
          </button>
          {VIDRO_DISPONIVEL && <ChaveVidro />}
        </div>
      </div>
    </>
  );
}

/** Chave do visual "Liquid Glass" (Farol v6.94): liga/desliga html[data-vidro="on"] (src/ui/tema.ts). */
function ChaveVidro() {
  const [ligado, setLigado] = useState(vidroLigado);
  useEffect(() => {
    const ouvir = (e: Event) => setLigado(Boolean((e as CustomEvent<boolean>).detail));
    document.addEventListener("vidroalterado", ouvir);
    return () => document.removeEventListener("vidroalterado", ouvir);
  }, []);
  return (
    <button
      type="button"
      className={`menu-item menu-vidro${ligado ? " ligado" : ""}`}
      role="switch"
      aria-checked={ligado}
      data-interruptor-vidro
      title="Visual em vidro translúcido (em teste)"
      onClick={() => window.alternarVidro?.()}
    >
      <i className="fas fa-droplet" aria-hidden="true"></i>
      <span>
        Liquid Glass <small className="menu-teste">teste</small>
      </span>
      <span className="menu-chave" aria-hidden="true"></span>
    </button>
  );
}
