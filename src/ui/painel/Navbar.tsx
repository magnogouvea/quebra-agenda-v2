import { APP_NOME, APP_VERSION } from "../../core/utils.js";

export type Aba = "painel" | "nacional" | "vitrine";

const PAGINAS: { rotulo: string; icone: string; aba?: Aba }[] = [
  { rotulo: "Painel", icone: "fa-chart-pie", aba: "painel" },
  { rotulo: "Nacional", icone: "fa-map-location-dot", aba: "nacional" },
  { rotulo: "Vitrine", icone: "fa-wand-magic-sparkles", aba: "vitrine" },
  { rotulo: "Backlog", icone: "fa-list-check" },
  { rotulo: "Dashboard", icone: "fa-chart-line" },
  { rotulo: "Produção", icone: "fa-table-list" },
  { rotulo: "Técnicos", icone: "fa-users-gear" },
];

// Reproduz o markup do Navbar.js do sistema atual.
export function Navbar({ onImportar, aba, setAba }: { onImportar: () => void; aba: Aba; setAba: (a: Aba) => void }) {
  return (
    <nav className="navbar navbar-dark">
      <div className="container-fluid flex-wrap gap-2">
        <div className="d-flex align-items-center flex-wrap gap-3">
          <a className="navbar-brand mb-0 h1 d-flex align-items-center text-decoration-none" href="#">
            <i className="fas fa-calendar-xmark me-2"></i>
            <span>{String(APP_NOME)}</span>
            <small className="versao ms-2">v{String(APP_VERSION)}</small>
          </a>
          <nav className="nav-paginas" aria-label="Páginas">
            {PAGINAS.map((p) => {
              const ativa = !!p.aba && p.aba === aba;
              return (
                <a
                  key={p.rotulo}
                  className={`nav-pagina${ativa ? " ativa" : ""}`}
                  href="#"
                  aria-current={ativa ? "page" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    if (p.aba) setAba(p.aba);
                  }}
                >
                  <i className={`fas ${p.icone} me-1`}></i>
                  {p.rotulo}
                </a>
              );
            })}
          </nav>
        </div>
        <div className="d-flex align-items-center flex-wrap gap-2">
          <button type="button" className="btn btn-sm btn-outline-light" onClick={onImportar}>
            <i className="fas fa-file-upload me-1"></i>Importar TOA
          </button>
          <button type="button" className="btn btn-sm btn-outline-light" title="Backup (em breve)">
            <i className="fas fa-database"></i>
            <span className="d-none d-lg-inline ms-1">Backup</span>
          </button>
          <button
            type="button"
            className="btn btn-outline-light btn-sm"
            title="Alternar tema claro/escuro"
            aria-label="Alternar tema"
            onClick={() => (window as any).alternarTema?.()}
          >
            <i className="fas fa-moon"></i>
          </button>
        </div>
      </div>
    </nav>
  );
}
