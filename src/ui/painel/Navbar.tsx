import { useEffect, useState, type ReactNode } from "react";
import { vidroLigado } from "../tema";
import { APP_NOME, APP_VERSION } from "../../core/utils";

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
              <i className="fas fa-tower-broadcast me-2" aria-hidden="true"></i>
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
            <i className="fas fa-tower-broadcast" aria-hidden="true"></i>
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
          <ChaveVidro />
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
