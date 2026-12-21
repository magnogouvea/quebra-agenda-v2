// Acumulado nacional por UF: soma as métricas a cada importação (por dia do arquivo),
// diferente do Painel, que mostra só o retrato do dia atual.
// Guarda um registro por (UF + dia); reimportar o mesmo dia SUBSTITUI aquele dia (idempotente),
// e dias diferentes se SOMAM. Assim o mapa vai "enchendo" conforme você importa.

const DB = "quebra-agenda-v2-acumulado";
const STORE = "uf-dia";

export interface RegistroUfDia {
  chave: string; // `${uf}__${dia}`
  uf: string;
  dia: string; // YYYY-MM-DD
  total: number;
  concl: number;
  quebras: number;
  atualizadoEm: number;
}

export interface TotalUf {
  uf: string;
  total: number;
  concl: number;
  quebras: number;
  qb: number;
  dias: number;
}

const SIGLAS = new Set([
  "AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO",
]);

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "chave" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function diaDe(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const ArquivoAcumulado = {
  /** Soma um retrato (lista processada) ao acumulado, agrupando por UF, no dia informado. */
  async registrar(lista: { uf?: string; concl?: boolean; quebra?: boolean }[], dia: string): Promise<void> {
    const porUf = new Map<string, { total: number; concl: number; quebras: number }>();
    for (const a of lista) {
      const uf = String(a.uf || "").toUpperCase();
      if (!SIGLAS.has(uf)) continue;
      const o = porUf.get(uf) || { total: 0, concl: 0, quebras: 0 };
      o.total++;
      if (a.concl) o.concl++;
      if (a.quebra) o.quebras++;
      porUf.set(uf, o);
    }
    if (!porUf.size) return;
    const db = await abrir();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const st = tx.objectStore(STORE);
      for (const [uf, v] of porUf) {
        const reg: RegistroUfDia = { chave: `${uf}__${dia}`, uf, dia, ...v, atualizadoEm: Date.now() };
        st.put(reg);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  },

  /** Lê tudo e soma por UF (quantos dias contribuíram, total/concl/quebras acumulados e QB%). */
  async totais(): Promise<Record<string, TotalUf>> {
    const db = await abrir();
    const regs: RegistroUfDia[] = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const porUf: Record<string, TotalUf> = {};
    for (const r of regs) {
      const t = (porUf[r.uf] ||= { uf: r.uf, total: 0, concl: 0, quebras: 0, qb: 0, dias: 0 });
      t.total += r.total;
      t.concl += r.concl;
      t.quebras += r.quebras;
      t.dias += 1;
    }
    for (const uf in porUf) {
      const t = porUf[uf];
      t.qb = t.concl ? (t.quebras * 100) / t.concl : 0;
    }
    return porUf;
  },

  /** Quantos dias distintos existem no acumulado (para mostrar "N dias acumulados"). */
  async resumo(): Promise<{ dias: number; ufs: number; importacoes: number }> {
    const db = await abrir();
    const regs: RegistroUfDia[] = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const dias = new Set(regs.map((r) => r.dia));
    const ufs = new Set(regs.map((r) => r.uf));
    return { dias: dias.size, ufs: ufs.size, importacoes: regs.length };
  },

  async limpar(): Promise<void> {
    const db = await abrir();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  },

  /**
   * Apaga os dias FICTÍCIOS que versões antigas do v2 gravavam ao abrir (1.600 atividades
   * de exemplo). Elas davam sempre os mesmos totais por UF; um dia real com exatamente
   * esses três números é praticamente impossível. Devolve quantos registros apagou.
   */
  async limparExemplo(): Promise<number> {
    const EXEMPLO: Record<string, [number, number, number]> = { BA: [1406, 1156, 327], SE: [194, 162, 50] };
    const db = await abrir();
    const apagados = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const st = tx.objectStore(STORE);
      let n = 0;
      const req = st.getAll();
      req.onsuccess = () => {
        for (const r of req.result as RegistroUfDia[]) {
          const e = EXEMPLO[r.uf];
          if (e && r.total === e[0] && r.concl === e[1] && r.quebras === e[2]) {
            st.delete(r.chave);
            n++;
          }
        }
      };
      tx.oncomplete = () => resolve(n);
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return apagados;
  },
};
