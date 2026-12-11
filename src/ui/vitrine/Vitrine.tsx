import { Animacoes } from "./Animacoes";
import { FiltrosCruzados } from "./FiltrosCruzados";
import { MapaBrasil } from "./MapaBrasil";
import { TabelaVirtual } from "./TabelaVirtual";
import "./vitrine.css";

function Secao({ n, icone, titulo, desc, children }: { n: number; icone: string; titulo: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="card mb-4">
      <div className="card-header">
        <h2 className="h6 mb-0">
          <span className="vit-num">{n}</span>
          <i className={`fas ${icone} me-2`}></i>
          {titulo}
        </h2>
      </div>
      <div className="card-body">
        <p className="text-muted small mb-3">{desc}</p>
        {children}
      </div>
    </div>
  );
}

export function Vitrine() {
  return (
    <div className="vitrine">
      <div className="alert alert-warning py-2 small mb-4">
        <i className="fas fa-flask me-1"></i>
        <strong>Vitrine de visuais</strong> — tudo aqui usa <strong>dados fictícios nacionais</strong>, só pra você sentir o que o React torna
        viável. Não são dados reais do TOA.
      </div>

      <Secao
        n={1}
        icone="fa-map-location-dot"
        titulo="Mapa de calor por estado"
        desc="Choropleth do Brasil em SVG (sem servidor de mapa externo), colorido pela faixa de QB% de cada UF. Passe o mouse para ver os números — pense nisso para a visão nacional, QB% por regional."
      >
        <MapaBrasil />
      </Secao>

      <Secao
        n={2}
        icone="fa-table-cells-large"
        titulo="Tabela com 20 mil OS (virtualizada)"
        desc="Rola liso mesmo com dezenas de milhares de linhas porque só renderiza o que aparece na tela. Filtre por texto e por quebra — tente rolar rápido."
      >
        <TabelaVirtual />
      </Secao>

      <Secao
        n={3}
        icone="fa-diagram-project"
        titulo="Filtros cruzados (cross-filter)"
        desc="Clique numa barra de qualquer painel: os KPIs e os outros painéis recalculam na hora. É o jeito React de manter tudo em sincronia sem código manual de 'liga um, atualiza o outro'."
      >
        <FiltrosCruzados />
      </Secao>

      <Secao
        n={4}
        icone="fa-wand-magic-sparkles"
        titulo="Animações e transições"
        desc="Números que sobem até o valor e um ranking que reordena com transição ao trocar o canal (framer-motion). Troque o canal nos botões abaixo."
      >
        <Animacoes />
      </Secao>
    </div>
  );
}
