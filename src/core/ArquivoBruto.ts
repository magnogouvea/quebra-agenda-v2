/**
 * ArquivoBruto — guarda TUDO do TOA, não só as colunas que o painel usa.
 *
 * Duas camadas:
 *  1) o ARQUIVO ORIGINAL (.xlsx) inteiro, como veio (nada é descartado);
 *  2) a MATRIZ COMPLETA (todas as colunas, todas as linhas, todas as UFs),
 *     para consulta sem reabrir o arquivo.
 *
 * Persistência local em IndexedDB (histórico por dispositivo). A camada de
 * nuvem (Azure Blob) fica atrás de uma interface, para ligar quando o backend
 * estiver pronto — o painel não guarda isso na API aberta de dados.
 *
 * Observação: o bruto do TOA pode conter dados pessoais (CEP, coordenadas etc.).
 * Fica arquivado à parte, fora do que o painel exibe.
 */
import { LeitorXlsx } from "./LeitorXlsx.js";

export interface MetaBruto {
  id: string;
  nome: string;
  tamanho: number;
  modificadoEm: number;
  importadoEm: number;
  linhas: number;
  colunas: number;
  enviadoNuvemEm?: number;
}

export interface MatrizCompleta {
  cabecalho: string[];
  linhas: unknown[][];
}

const DB = "quebra-agenda-v2";
const STORE = "toa-bruto";

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return abrir().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, modo);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        t.oncomplete = () => db.close();
      }),
  );
}

const idDe = (file: File) => `${file.lastModified}-${file.size}-${file.name}`.replace(/[^\w.-]+/g, "_");

export const ArquivoBruto = {
  /**
   * Arquiva o TOA inteiro: guarda o arquivo original e a matriz completa
   * (todas as colunas e linhas, de todas as regionais). Devolve a metadata.
   */
  async arquivar(file: File, onProgresso?: (lido: number) => void): Promise<MetaBruto> {
    const matriz = await this.lerCompleto(file, onProgresso);
    const meta: MetaBruto = {
      id: idDe(file),
      nome: file.name,
      tamanho: file.size,
      modificadoEm: file.lastModified || Date.now(),
      importadoEm: Date.now(),
      linhas: Math.max(0, matriz.linhas.length),
      colunas: matriz.cabecalho.length,
    };
    // registro = metadata + arquivo original (Blob) + matriz completa
    const registro = { ...meta, arquivo: file, matriz };
    await tx("readwrite", (s) => s.put(registro));
    return meta;
  },

  /** Lê a planilha INTEIRA (sem descartar coluna nenhuma). */
  async lerCompleto(file: File, onProgresso?: (lido: number) => void): Promise<MatrizCompleta> {
    const linhas: unknown[][] = [];
    await LeitorXlsx.lerLinhas(file, {
      aoLinha: (l: unknown[]) => linhas.push(l),
      aoProgresso: onProgresso,
      // sem colunasUteis => todas as colunas
    });
    const cabecalho = (linhas.shift() as string[]) || [];
    return { cabecalho, linhas };
  },

  async listar(): Promise<MetaBruto[]> {
    const todos = await tx<any[]>("readonly", (s) => s.getAll());
    return todos
      .map(({ arquivo, matriz, ...meta }) => meta as MetaBruto)
      .sort((a, b) => b.modificadoEm - a.modificadoEm);
  },

  async obterArquivo(id: string): Promise<File | null> {
    const r = await tx<any>("readonly", (s) => s.get(id));
    return r ? (r.arquivo as File) : null;
  },

  async obterMatriz(id: string): Promise<MatrizCompleta | null> {
    const r = await tx<any>("readonly", (s) => s.get(id));
    return r ? (r.matriz as MatrizCompleta) : null;
  },

  async remover(id: string): Promise<void> {
    await tx("readwrite", (s) => s.delete(id));
  },

  /**
   * Envio para a nuvem (Azure Blob). Interface pronta; a gravação de fato
   * depende do endpoint de arquivo no backend. Lança enquanto não houver.
   */
  async enviarNuvem(_id: string, _base = ""): Promise<never> {
    throw new Error("arquivo-nuvem-nao-configurado");
  },
};
