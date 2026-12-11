// Atividade já expandida pelo núcleo (QuebraService.expandir). É um objeto rico;
// aqui marcamos os campos que a UI usa e deixamos o resto aberto.
export interface Atividade {
  [k: string]: unknown;
  st: string;
  concl: boolean;
  quebra: boolean;
  revertida?: boolean;
  repetida?: boolean;
  regional?: string;
  uf?: string;
  cid?: string;
  un?: string;
  canal?: string;
  subcluster?: string;
  parceiro?: string;
  janela?: string;
  cb?: string;
  ini?: string;
}

export interface Grupo {
  chave: string;
  itens: Atividade[];
  total: number;
  concl: number;
  quebras: number;
  qb: number | null;
}

export type Excluidos = Record<string, Set<string>>;
