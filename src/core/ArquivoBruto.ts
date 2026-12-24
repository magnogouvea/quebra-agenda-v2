// CONVERTIDO para TypeScript a partir do Farol v6.88 (js/services/ArquivoBruto.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { CONFIG } from "./config";
import { LeitorXlsx } from "./LeitorXlsx";
import { ToaStorage } from "./ToaStorage";
/**
 * ArquivoBruto — guarda TUDO do TOA, não só o que o painel usa.
 *
 * O painel trata o arquivo e guarda só as colunas úteis ("retrato", no ToaStorage).
 * Aqui, à parte, fica o BRUTO: o arquivo ORIGINAL (.xlsx) inteiro — para quando
 * precisarmos de algum dado que o painel não usa hoje.
 *
 * ONDE FICA:
 *  - NA NUVEM (quando há API /api): manda o .xlsx original (bytes crus, sem inflar para JSON)
 *    para /api/bruto. NÃO guarda nada pesado no navegador — nem matriz, nem o arquivo. Assim
 *    não enche a memória/cache de ninguém e todo mundo vê o mesmo histórico.
 *  - LOCAL / app estático (sem API): não dá para guardar fora do navegador, e a decisão é
 *    NÃO encher o navegador — então, neste modo, o bruto não é guardado (só o painel guarda
 *    o "retrato" de sempre). Qualquer resto antigo no navegador é apagado.
 *
 * LGPD: o bruto pode ter contrato, CEP, coordenadas etc. Por isso fica à parte do painel e
 * só é acessível por quem administra (baixar/remover pelo Backup).
 */
class ArquivoBruto {
  static _jaLimpou: any;
  // Banco local legado (v6.42 guardava aqui): mantido só para LER e APAGAR o que sobrou.
  static get DB() { return "quebra-agenda-bruto"; }
  static get STORE() { return "toa-bruto"; }

  /**
   * Acima disso o arquivo não vai para a nuvem. Desde a v6.88 ele vai em PARTES (o teto de
   * ~30 MB por requisição do SWA vale para cada parte), então o limite é do arquivo inteiro.
   */
  static get MAX_UPLOAD_MB() {
    return (typeof CONFIG !== "undefined" && CONFIG.bruto && CONFIG.bruto.maxUploadMB) || 300;
  }
  /** Tamanho de cada parte no envio (bem abaixo do teto por requisição). */
  static get PARTE_MB() {
    return 8;
  }

  // ---------------------------------------------------------------- nuvem

  static async _naNuvem() {
    try {
      if (typeof ToaStorage === "undefined") return false;
      await ToaStorage.iniciarNuvem();
      return !!ToaStorage.nuvem;
    } catch (e: any) {
      return false;
    }
  }

  static _url(id?: any) {
    return id ? `/api/bruto/${encodeURIComponent(id)}` : "/api/bruto";
  }

  // Hash da senha de edição/ADM (modo sem login Microsoft) — prova ao servidor que pode gravar.
  static _credenciais() {
    const h: Dicionario = {};
    try {
      const e = localStorage.getItem("quebra-agenda:edicao");
      const a = localStorage.getItem("quebra-agenda:adm");
      if (e) h["x-edicao"] = e;
      if (a) h["x-adm"] = a;
    } catch (err: any) {
      /* sem localStorage */
    }
    return h;
  }

  static _id(file: Dicionario) {
    return `${file.lastModified || 0}-${file.size}-${file.name}`.replace(/[^\w.-]+/g, "_").slice(0, 160);
  }

  // Conta linhas/colunas SEM guardar nada (passagem em streaming; a matriz é descartada).
  static async _contar(file: any, aoProgresso: any) {
    let linhas = -1; // a primeira linha é o cabeçalho
    let colunas = 0;
    await LeitorXlsx.lerLinhas(file, {
      aoLinha: (l: any) => {
        if (linhas < 0) colunas = l.length;
        linhas++;
      },
      aoProgresso,
      // sem colunasUteis => todas as colunas
    });
    return { linhas: Math.max(0, linhas), colunas };
  }

  /**
   * Arquiva o TOA inteiro. Devolve a metadata. Nunca deixa a importação quebrar
   * (o chamador usa .catch). No modo nuvem, manda o arquivo original para a API.
   */
  static async arquivar(file: File, aoProgresso?: any) {
    if (await this._naNuvem()) {
      this._limparLocalUmaVez(); // reaproveita o espaço que a v6.42 deixou no navegador
      return this._arquivarNuvem(file, aoProgresso);
    }
    // Modo local/estático: não guardamos o bruto (decisão: nada pesado no navegador).
    this._limparLocalUmaVez();
    return {
      id: this._id(file),
      nome: file.name,
      tamanho: file.size,
      modificadoEm: file.lastModified || Date.now(),
      importadoEm: Date.now(),
      linhas: null,
      colunas: null,
      guardado: false,
      local: true,
    };
  }

  static async _arquivarNuvem(file: Dicionario, aoProgresso: any) {
    const limite = this.MAX_UPLOAD_MB * 1024 * 1024;
    if (file.size > limite) {
      throw new Error(`arquivo grande demais para a nuvem (${Math.round(file.size / 1048576)} MB, máximo ${this.MAX_UPLOAD_MB} MB)`);
    }
    // Metadados leves: conta linhas/colunas (sem guardar a matriz). Se falhar, segue sem eles.
    let linhas = null;
    let colunas = null;
    if (/\.xls[xm]$/i.test(file.name) && typeof LeitorXlsx !== "undefined" && LeitorXlsx.suportado()) {
      try {
        const c = await this._contar(file, aoProgresso);
        linhas = c.linhas;
        colunas = c.colunas;
      } catch (e: any) {
        console.warn("ArquivoBruto: não consegui contar linhas/colunas:", e);
      }
    }
    const id = this._id(file);
    const headers: Dicionario = {
      "Content-Type": "application/octet-stream",
      "x-nome": encodeURIComponent(file.name),
      "x-tamanho": String(file.size),
      "x-modificado-em": String(file.lastModified || Date.now()),
      "x-importado-em": String(Date.now()),
      ...this._credenciais(),
    };
    if (linhas != null) headers["x-linhas"] = String(linhas);
    if (colunas != null) headers["x-colunas"] = String(colunas);
    await this._enviarEmPartes(file, id, headers);
    return {
      id,
      nome: file.name,
      tamanho: file.size,
      modificadoEm: file.lastModified || Date.now(),
      importadoEm: Date.now(),
      linhas,
      colunas,
      guardado: true,
      nuvem: true,
    };
  }

  /**
   * Manda o arquivo em partes de PARTE_MB (bytes crus, fatiados do próprio File: não carrega o
   * arquivo inteiro na memória). As do meio vão 2 por vez; a ÚLTIMA vai sozinha, no fim, porque é
   * ela que faz o servidor juntar tudo. Cada parte tenta de novo se a rede falhar.
   */
  static async _enviarEmPartes(file: Dicionario, id: string, headers: Dicionario) {
    const tam = this.PARTE_MB * 1024 * 1024;
    const partes = Math.max(1, Math.ceil(file.size / tam));
    const enviar = async (k: number) => {
      const corpo = await file.slice(k * tam, Math.min(file.size, (k + 1) * tam)).arrayBuffer();
      let ultimoErro: unknown = null;
      for (let tentativa = 0; tentativa < 3; tentativa++) {
        if (tentativa) await new Promise((ok) => setTimeout(ok, 1500 * tentativa));
        try {
          const r = await fetch(this._url(id), {
            method: "PUT",
            credentials: "include",
            headers: { ...headers, "x-parte": String(k), "x-partes": String(partes) },
            body: corpo,
          });
          if (r.ok) return;
          ultimoErro = new Error(`falha ao enviar o bruto à nuvem (${r.status})`);
          if (r.status < 500 && r.status !== 409 && r.status !== 429) break; // erro do pedido: não adianta repetir
        } catch (e) {
          ultimoErro = e;
        }
      }
      throw ultimoErro;
    };
    const meio = Array.from({ length: partes - 1 }, (_, k) => k);
    const trabalhadores = Array.from({ length: Math.min(2, meio.length) }, async () => {
      while (meio.length) await enviar(meio.shift()!);
    });
    await Promise.all(trabalhadores);
    await enviar(partes - 1);
  }

  // ---------------------------------------------------------------- consulta (nuvem x local)

  /** Metadados de todos os arquivos, do mais novo ao mais antigo. */
  static async listar() {
    if (await this._naNuvem()) {
      try {
        const r = await fetch(this._url(), { credentials: "include", headers: { Accept: "application/json" } });
        if (!r.ok) return [];
        const lista = await r.json();
        return (Array.isArray(lista) ? lista : []).sort((a, b) => b.modificadoEm - a.modificadoEm || b.importadoEm - a.importadoEm);
      } catch (e: any) {
        console.warn("ArquivoBruto: falha ao listar da nuvem:", e);
        return [];
      }
    }
    return this._listarLocal();
  }

  /** Devolve o arquivo original como File (com nome), pronto para baixar. */
  static async obterArquivo(id: string) {
    if (await this._naNuvem()) {
      // aos pedaços: um arquivo acima de ~30 MB não passaria numa resposta só
      const pedacos: Blob[] = [];
      let partes = 1;
      for (let k = 0; k < partes; k++) {
        const r = await fetch(`${this._url(id)}?parte=${k}`, { credentials: "include" });
        if (!r.ok) return null;
        partes = Number(r.headers.get("x-partes")) || 1;
        pedacos.push(await r.blob());
      }
      const blob = new Blob(pedacos, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      let nome = `${id}.xlsx`;
      try {
        const metas = await this.listar();
        const m = metas.find((x: Dicionario) => x.id === id);
        if (m && m.nome) nome = m.nome;
      } catch (e: any) {
        /* usa o nome padrão */
      }
      return new File([blob], nome, { type: blob.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    }
    return this._obterArquivoLocal(id);
  }

  static async remover(id: string) {
    if (await this._naNuvem()) {
      const r = await fetch(this._url(id), { method: "DELETE", credentials: "include", headers: this._credenciais() });
      if (!r.ok) throw new Error(`falha ao remover da nuvem (${r.status})`);
      return;
    }
    return this._removerLocal(id);
  }

  static async limpar() {
    if (await this._naNuvem()) {
      const r = await fetch(this._url("_todos"), { method: "DELETE", credentials: "include", headers: this._credenciais() });
      if (!r.ok) throw new Error(`falha ao limpar na nuvem (${r.status})`);
    }
    await this._limparLocal(); // apaga também qualquer resto local legado
  }

  /** Resumo para a tela: quantos arquivos e quanto ocupam. */
  static async resumo() {
    const metas = await this.listar();
    const bytes = metas.reduce((s: any, m: Dicionario) => s + (m.tamanho || 0), 0);
    return { arquivos: metas.length, bytes };
  }

  // ---------------------------------------------------------------- IndexedDB local (legado)
  // Mantido só para LER/APAGAR o que a v6.42 deixou guardado no navegador.

  static abrir() {
    return new Promise<any>((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB indisponível"));
      const pedido = indexedDB.open(this.DB, 1);
      pedido.onupgradeneeded = () => {
        const db = pedido.result;
        if (!db.objectStoreNames.contains(this.STORE)) db.createObjectStore(this.STORE, { keyPath: "id" });
      };
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => reject(pedido.error);
      pedido.onblocked = () => reject(new Error("Banco do navegador bloqueado por outra aba"));
    });
  }

  static _tx(modo: string, fn: any) {
    return this.abrir().then(
      (db) =>
        new Promise<any>((resolve, reject) => {
          const t = db.transaction(this.STORE, modo);
          const req = fn(t.objectStore(this.STORE));
          let resultado: unknown;
          if (req) req.onsuccess = () => (resultado = req.result);
          t.oncomplete = () => {
            db.close();
            resolve(resultado);
          };
          t.onerror = t.onabort = () => {
            db.close();
            reject(t.error);
          };
        }),
    );
  }

  static async _listarLocal() {
    try {
      const todos = (await this._tx("readonly", (s: Dicionario) => s.getAll())) || [];
      return todos
        .map(({ arquivo, matriz, ...meta }: any) => meta)
        .sort((a: Dicionario, b: Dicionario) => b.modificadoEm - a.modificadoEm || b.importadoEm - a.importadoEm);
    } catch (e: any) {
      return [];
    }
  }

  static async _obterArquivoLocal(id: any) {
    try {
      const r = await this._tx("readonly", (s: Dicionario) => s.get(id));
      return r ? r.arquivo : null;
    } catch (e: any) {
      return null;
    }
  }

  static async _removerLocal(id: any) {
    try {
      await this._tx("readwrite", (s: Dicionario) => s.delete(id));
    } catch (e: any) {
      /* nada a apagar */
    }
  }

  static async _limparLocal() {
    try {
      await this._tx("readwrite", (s: Dicionario) => s.clear());
    } catch (e: any) {
      /* nada a apagar */
    }
  }

  // Apaga o que a v6.42 deixou no navegador — uma vez por carregamento, em segundo plano.
  static _limparLocalUmaVez() {
    if (this._jaLimpou) return;
    this._jaLimpou = true;
    this._limparLocal().catch(() => {});
  }
}

export { ArquivoBruto };
