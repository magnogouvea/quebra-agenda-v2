// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v6.77 (js/services/ToaStorage.js).
// Não edite à mão: mude no Farol e rode o script de novo.
/* eslint-disable */
// @ts-nocheck
import { AgendaD1 } from "./AgendaD1.js";
import { Antiquebra } from "./Antiquebra.js";
import { BacklogService } from "./BacklogService.js";
import { BaseParceiros } from "./BaseParceiros.js";
import { BaseReincidentes } from "./BaseReincidentes.js";
import { Capacidade } from "./Capacidade.js";
import { Dashboard } from "./Dashboard.js";
import { Historico } from "./Historico.js";
import { Nuvem } from "./Nuvem.js";
/**
 * ToaStorage — onde o painel guarda os dados.
 *
 *  - NA NUVEM (quando servido pelo Azure Static Web Apps, com a API /api disponível):
 *    as bases (backlog, dashboard, histórico, reincidentes, parceiros e o último arquivo
 *    do TOA) ficam ONLINE, numa fonte única — todo mundo vê o mesmo. A gravação junta a
 *    sua mudança com a do servidor (ETag), então ninguém sobrescreve ninguém.
 *  - LOCAL (abrindo o arquivo direto / sem API): continua no IndexedDB do navegador,
 *    como antes. Assim o mesmo código serve nos dois jeitos.
 *
 * "usuario" e "pasta" ficam sempre no navegador (são locais por natureza).
 */
class ToaStorage {
  // bases que vão para a nuvem quando a API está disponível
  static get TIPOS_NUVEM() {
    return new Set(["backlog", "dashboard", "historico", "reincidentes", "parceiros", "retrato", "qualificados", "contatosqualif", "nomestec", "antiquebra", "agendad1", "capacidade"]);
  }

  /** Decide (uma vez) se estamos na nuvem: há API /api respondendo? */
  static async iniciarNuvem() {
    if (this._prontaNuvem) return this.nuvem;
    this._prontaNuvem = (async () => {
      this.nuvem = false;
      if (typeof Nuvem === "undefined" || (typeof location !== "undefined" && location.protocol === "file:")) return false;
      try {
        const r = await fetch("/api/dados/retrato", { method: "GET", credentials: "include" });
        this.nuvem = r.status !== 404; // 404 = app estático puro (sem API)
      } catch (e) {
        this.nuvem = false;
      }
      if (this.nuvem) console.info("Painel em modo NUVEM (dados online).");
      return this.nuvem;
    })();
    return this._prontaNuvem;
  }

  /** Função de "juntar" de cada base (reaproveita a lógica que já existe). */
  static mesclaDe(chave) {
    switch (chave) {
      case "backlog":
        return (s, l) => BacklogService.mesclar(s, l);
      case "dashboard":
        return (s, l) => Dashboard.mesclar(s, l);
      case "historico":
        return (s, l) => Historico.mesclar(s, l);
      case "reincidentes":
        return (s, l) => BaseReincidentes.montar(BaseReincidentes.mesclar(s, l), { atualizadoEm: Date.now(), arquivo: (l && l.arquivo) || (s && s.arquivo), importadoPor: (l && l.importadoPor) || (s && s.importadoPor) });
      case "parceiros":
        return (s, l) => BaseParceiros.montar(BaseParceiros.mesclar(s, l), { atualizadoEm: Date.now(), arquivo: (l && l.arquivo) || (s && s.arquivo), importadoPor: (l && l.importadoPor) || (s && s.importadoPor) });
      case "retrato":
        return (s, l) => this._retratoMaisNovo(s, l); // o arquivo do TOA mais novo vence
      case "qualificados":
        return (s, l) => this._retratoMaisNovo(s, l); // a planilha de qualificações mais nova vence
      case "agendad1":
        return (s, l) => AgendaD1.mesclar(s, l); // vale a agenda importada por último
      case "capacidade":
        return (s, l) => Capacidade.mesclar(s, l); // escala e atividades: vale a importação mais nova de cada
      case "antiquebra":
        return (s, l) => Antiquebra.mesclar(s, l); // cada mês fica com a importação mais nova
      // "contatosqualif" (telefone, só-Adm) também não: cada upload substitui o anterior.
      // "nomestec" NÃO tem mescla no cliente: o editor não pode ler a base (só-Adm),
      // então envia só os nomes novos e o SERVIDOR faz a juntada.
      default:
        return null;
    }
  }
  static _retratoMaisNovo(a, b) {
    if (!a) return b;
    if (!b) return a;
    const t = (x) => (x && x.arquivo && x.arquivo.modificadoEm) || 0;
    return t(b) >= t(a) ? b : a;
  }

  // ---------- leitura/gravação (roteia nuvem x local) ----------

  static async ler(chave) {
    if (this.TIPOS_NUVEM.has(chave)) {
      await this.iniciarNuvem();
      if (this.nuvem) {
        try {
          return await Nuvem.ler(chave);
        } catch (e) {
          console.warn(`Falha ao ler ${chave} da nuvem:`, e.message);
          return undefined;
        }
      }
    }
    return this.lerLocal(chave);
  }

  /** valor undefined = apagar/limpar. Devolve true se gravou. */
  static async gravar(chave, valor) {
    if (this.TIPOS_NUVEM.has(chave)) {
      await this.iniciarNuvem();
      if (this.nuvem) {
        try {
          if (valor === undefined || valor === null) await Nuvem.gravar(chave, null); // limpar = grava vazio
          else await Nuvem.gravar(chave, valor, this.mesclaDe(chave));
          return true;
        } catch (e) {
          console.warn(`Falha ao gravar ${chave} na nuvem:`, e.message);
          return false;
        }
      }
    }
    return this.gravarLocal(chave, valor);
  }

  // ---------- IndexedDB (local) ----------

  static abrir() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB indisponível"));
      const pedido = indexedDB.open("quebra-agenda", 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore("estado");
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => reject(pedido.error);
      pedido.onblocked = () => reject(new Error("Banco do navegador bloqueado por outra aba"));
    });
  }

  static async lerLocal(chave) {
    try {
      const db = await this.abrir();
      return await new Promise((resolve, reject) => {
        const q = db.transaction("estado").objectStore("estado").get(chave);
        q.onsuccess = () => {
          db.close();
          resolve(q.result);
        };
        q.onerror = () => {
          db.close();
          reject(q.error);
        };
      });
    } catch (e) {
      console.warn("Não foi possível ler do navegador:", e);
      return undefined;
    }
  }

  static async gravarLocal(chave, valor) {
    try {
      const db = await this.abrir();
      await new Promise((resolve, reject) => {
        const tx = db.transaction("estado", "readwrite");
        if (valor === undefined) tx.objectStore("estado").delete(chave);
        else tx.objectStore("estado").put(valor, chave);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      });
      return true;
    } catch (e) {
      console.warn("Não foi possível gravar no navegador:", e);
      return false;
    }
  }
}

export { ToaStorage };
