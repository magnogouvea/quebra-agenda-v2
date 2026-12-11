// Dados FICTÍCIOS só para a vitrine de visuais (nacional). Não são dados reais do TOA.
// Gerador determinístico (mesma semente => mesmo resultado) para o visual ficar estável.

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const UFS: { sigla: string; nome: string; regiao: string }[] = [
  { sigla: "AC", nome: "Acre", regiao: "Norte" },
  { sigla: "AL", nome: "Alagoas", regiao: "Nordeste" },
  { sigla: "AM", nome: "Amazonas", regiao: "Norte" },
  { sigla: "AP", nome: "Amapá", regiao: "Norte" },
  { sigla: "BA", nome: "Bahia", regiao: "Nordeste" },
  { sigla: "CE", nome: "Ceará", regiao: "Nordeste" },
  { sigla: "DF", nome: "Distrito Federal", regiao: "Centro-Oeste" },
  { sigla: "ES", nome: "Espírito Santo", regiao: "Sudeste" },
  { sigla: "GO", nome: "Goiás", regiao: "Centro-Oeste" },
  { sigla: "MA", nome: "Maranhão", regiao: "Nordeste" },
  { sigla: "MG", nome: "Minas Gerais", regiao: "Sudeste" },
  { sigla: "MS", nome: "Mato Grosso do Sul", regiao: "Centro-Oeste" },
  { sigla: "MT", nome: "Mato Grosso", regiao: "Centro-Oeste" },
  { sigla: "PA", nome: "Pará", regiao: "Norte" },
  { sigla: "PB", nome: "Paraíba", regiao: "Nordeste" },
  { sigla: "PE", nome: "Pernambuco", regiao: "Nordeste" },
  { sigla: "PI", nome: "Piauí", regiao: "Nordeste" },
  { sigla: "PR", nome: "Paraná", regiao: "Sul" },
  { sigla: "RJ", nome: "Rio de Janeiro", regiao: "Sudeste" },
  { sigla: "RN", nome: "Rio Grande do Norte", regiao: "Nordeste" },
  { sigla: "RO", nome: "Rondônia", regiao: "Norte" },
  { sigla: "RR", nome: "Roraima", regiao: "Norte" },
  { sigla: "RS", nome: "Rio Grande do Sul", regiao: "Sul" },
  { sigla: "SC", nome: "Santa Catarina", regiao: "Sul" },
  { sigla: "SE", nome: "Sergipe", regiao: "Nordeste" },
  { sigla: "SP", nome: "São Paulo", regiao: "Sudeste" },
  { sigla: "TO", nome: "Tocantins", regiao: "Norte" },
];

export interface UfMetrica {
  sigla: string;
  nome: string;
  regiao: string;
  total: number;
  concl: number;
  quebras: number;
  qb: number;
}

export function metricasPorUf(seed = 7): UfMetrica[] {
  const r = rng(seed);
  // Peso de volume por UF (SP/MG/BA/RJ maiores) só pra parecer realista.
  const peso: Record<string, number> = { SP: 9, MG: 6, BA: 6, RJ: 5, RS: 4, PR: 4, PE: 4, CE: 3, SC: 3, GO: 3 };
  return UFS.map((u) => {
    const base = (peso[u.sigla] || 1.2) * 1200;
    const total = Math.round(base * (0.7 + r() * 0.6));
    const concl = Math.round(total * (0.72 + r() * 0.16));
    const qb = 12 + r() * 22; // 12%..34%
    const quebras = Math.round((concl * qb) / 100);
    return { sigla: u.sigla, nome: u.nome, regiao: u.regiao, total, concl, quebras, qb: (quebras * 100) / concl };
  });
}

// ---- Base grande (flat) para a tabela virtualizada ----
const CANAIS = ["LOJA PRÓPRIA", "PARCEIRO PME", "TELEVENDAS", "DIGITAL", "REVENDA", "PAP"];
const STATUS = ["concluído", "pendente", "em rota", "iniciado", "suspenso", "cancelado"];
const CBS = ["CLIENTE AUSENTE", "SEM VIABILIDADE", "REDE SEM INFRA", "RECUSA DO CLIENTE", "ENDEREÇO NÃO LOCALIZADO", "INSTALADO OK", "REAGENDADO"];
const JANELAS = ["08 - 12", "08 - 18", "12 - 15", "15 - 18"];
const PARCEIROS = ["ALFA TELECOM", "BETA REDES", "GAMA SERVIÇOS", "DELTA FIBRA", "ÔMEGA INFRA", "SIGMA NET"];

export interface LinhaTabela {
  os: string;
  uf: string;
  cidade: string;
  subcluster: string;
  un: string;
  canal: string;
  parceiro: string;
  status: string;
  cb: string;
  janela: string;
  qb: boolean;
  abertura: string;
}

export function baseGrande(qtd = 20000, seed = 11): LinhaTabela[] {
  const r = rng(seed);
  const ufsMetr = metricasPorUf(seed);
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)];
  const out: LinhaTabela[] = [];
  for (let i = 0; i < qtd; i++) {
    const uf = pick(ufsMetr);
    const status = r() < 0.78 ? "concluído" : pick(STATUS);
    const concl = status === "concluído";
    const qb = concl && r() * 100 < uf.qb;
    const cb = qb ? pick(CBS.slice(0, 5)) : concl ? "INSTALADO OK" : "";
    const h = 8 + Math.floor(r() * 10);
    const m = Math.floor(r() * 60);
    out.push({
      os: "OS" + String(100000 + i),
      uf: uf.sigla,
      cidade: `CIDADE ${uf.sigla}-${1 + Math.floor(r() * 40)}`,
      subcluster: `SUBCLUSTER ${pick(["NORTE", "SUL", "LESTE", "OESTE", "CENTRO", "METRO"])}`,
      un: `UN-${uf.sigla}-${String(1 + Math.floor(r() * 12)).padStart(2, "0")}`,
      canal: pick(CANAIS),
      parceiro: pick(PARCEIROS),
      status,
      cb,
      janela: pick(JANELAS),
      qb,
      abertura: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
    });
  }
  return out;
}

export { CANAIS, STATUS };
