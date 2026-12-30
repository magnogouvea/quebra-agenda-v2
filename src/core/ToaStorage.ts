// CONVERTIDO para TypeScript a partir do Farol v6.94 (js/services/ToaStorage.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { Acesso } from "./Acesso";
import { AgendaD1 } from "./AgendaD1";
import { Antiquebra } from "./Antiquebra";
import { BacklogService } from "./BacklogService";
import { BaseParceiros } from "./BaseParceiros";
import { BaseReincidentes } from "./BaseReincidentes";
import { Capacidade } from "./Capacidade";
import { Dashboard } from "./Dashboard";
import { Historico } from "./Historico";
import { Nuvem } from "./Nuvem";
import { showToast } from "./utils";
import { Visitas } from "./Visitas";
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
  static _falhas: any;
  static nuvem: any;
  static _prontaNuvem: any;
  // bases que vão para a nuvem quando a API está disponível
  static get TIPOS_NUVEM() {
    return new Set(["backlog", "dashboard", "historico", "reincidentes", "parceiros", "retrato", "qualificados", "contatosqualif", "nomestec", "antiquebra", "agendad1", "capacidade", "visitas"]);
  }

  /** v7.19: base de reincidentes de uma das outras regionais ("reincidentes_RNE"...). */
  static ehReincRegional(chave: any): boolean {
    return /^reincidentes_[A-Za-z]{3}$/.test(String(chave || ""));
  }
  /** A base vai para a nuvem quando a API está disponível? */
  static vaiParaNuvem(chave: any): boolean {
    return this.TIPOS_NUVEM.has(chave) || this.ehReincRegional(chave);
  }

  /** Decide (uma vez) se estamos na nuvem: há API /api respondendo? */
  static async iniciarNuvem() {
    if (this._prontaNuvem) return this.nuvem;
    this._prontaNuvem = (async () => {
      this.nuvem = false;
      if (typeof Nuvem === "undefined" || (typeof location !== "undefined" && location.protocol === "file:")) return false;
      try {
        // Pergunta por um tipo que não existe: a API responde 400 na hora, sem abrir o
        // Storage (antes pedia o "retrato" e baixava o arquivo do TOA inteiro, ~7 MB, à toa).
        const r = await fetch("/api/dados/_existe", { method: "GET", credentials: "include" });
        this.nuvem = r.status !== 404; // 404 = app estático puro (sem API)
      } catch (e: any) {
        this.nuvem = false;
      }
      if (this.nuvem) console.info("Painel em modo NUVEM (dados online).");
      return this.nuvem;
    })();
    return this._prontaNuvem;
  }

  /** Função de "juntar" de cada base (reaproveita a lógica que já existe). */
  static mesclaDe(chave: any): ((atual: any, novos: any) => any) | null | undefined {
    if (this.ehReincRegional(chave)) return this.mesclaDe("reincidentes"); // v7.19: mesma juntada
    switch (chave) {
      case "backlog":
        return (s: Dicionario, l: Dicionario) => BacklogService.mesclar(s, l);
      case "dashboard":
        return (s: Dicionario | null, l: Dicionario | null) => Dashboard.mesclar(s, l);
      case "historico":
        return (s: any, l: any) => Historico.mesclar(s, l);
      case "reincidentes":
        return (s: Dicionario | null, l: Dicionario) => BaseReincidentes.montar(BaseReincidentes.mesclar(s, l), { atualizadoEm: Date.now(), arquivo: (l && l.arquivo) || (s && s.arquivo), importadoPor: (l && l.importadoPor) || (s && s.importadoPor) });
      case "parceiros":
        return (s: Dicionario, l: Dicionario) => BaseParceiros.montar(BaseParceiros.mesclar(s, l), { atualizadoEm: Date.now(), arquivo: (l && l.arquivo) || (s && s.arquivo), importadoPor: (l && l.importadoPor) || (s && s.importadoPor), os: BaseParceiros.mesclarOs(s, l) });
      case "retrato":
        return (s: any, l: any) => this._retratoMaisNovo(s, l); // o arquivo do TOA mais novo vence
      case "qualificados":
        return (s: any, l: any) => this._retratoMaisNovo(s, l); // a planilha de qualificações mais nova vence
      case "agendad1":
        return (s: Dicionario, l: Dicionario) => AgendaD1.mesclar(s, l); // vale a agenda importada por último
      case "capacidade":
        return (s: Dicionario, l: Dicionario) => Capacidade.mesclar(s, l); // escala e atividades: vale a importação mais nova de cada
      case "visitas":
        return (s: any, l: any) => Visitas.podar(Visitas.mesclar(Visitas.validar(s), l)); // cada dia fica com o arquivo mais novo
      case "antiquebra":
        return (s: Dicionario, l: Dicionario) => Antiquebra.mesclar(s, l); // cada mês fica com a importação mais nova
      // "contatosqualif" (telefone, só-Adm) também não: cada upload substitui o anterior.
      // "nomestec" NÃO tem mescla no cliente: o editor não pode ler a base (só-Adm),
      // então envia só os nomes novos e o SERVIDOR faz a juntada.
      default:
        return null;
    }
  }
  static _retratoMaisNovo(a: any, b: any) {
    if (!a) return b;
    if (!b) return a;
    const t = (x: Dicionario) => (x && x.arquivo && x.arquivo.modificadoEm) || 0;
    return t(b) >= t(a) ? b : a;
  }

  /** Nome que aparece para as pessoas (aviso de falha ao gravar). */
  static nomeDaBase(chave: any) {
    const nomes: Dicionario = {
      retrato: "o arquivo do TOA",
      backlog: "o Backlog",
      dashboard: "o Dashboard",
      historico: "o histórico do dia",
      reincidentes: "a base de reincidentes",
      parceiros: "a base de parceiros",
      qualificados: "os qualificados",
      contatosqualif: "os telefones dos qualificados",
      nomestec: "os nomes dos técnicos",
      antiquebra: "o Anti-quebra",
      agendad1: "a agenda D-1",
      capacidade: "a capacidade",
      visitas: "as visitas por contrato",
    };
    if (this.ehReincRegional(chave)) return `a base de reincidentes da ${String(chave).slice(13).toUpperCase()}`;
    return nomes[chave] || chave;
  }

  /**
   * A gravação na nuvem falhou: avisa NA TELA (antes ficava só no console e quem
   * importou achava que todos já estavam vendo). Junta as falhas que vêm em sequência
   * num aviso só.
   */
  static avisarFalhaGravar(chave: any, erro: any) {
    if (typeof showToast !== "function") return;
    // somente leitura: a pessoa não importou nada, então não há o que avisar
    if (erro && erro.status === 403 && !Acesso.podeEditar()) return;
    this._falhas = this._falhas || new Map<any, any>();
    this._falhas.set(chave, (erro && erro.message) || "erro desconhecido");
    clearTimeout(this._timerFalhas);
    this._timerFalhas = setTimeout(() => {
      const itens = [...this._falhas].map(([k, m]) => `${this.nomeDaBase(k)} (${m})`);
      this._falhas.clear();
      showToast(
        `Não consegui guardar na nuvem: ${itens.join("; ")}. Quem está com o Farol aberto NÃO vai ver essa atualização. Confira a internet e importe o arquivo de novo.`,
        "danger",
        "Nuvem",
      );
    }, 800);
  }
  static _timerFalhas: ReturnType<typeof setTimeout> | undefined;

  // ---------- leitura/gravação (roteia nuvem x local) ----------

  static async ler(chave: string) {
    if (this.vaiParaNuvem(chave)) {
      await this.iniciarNuvem();
      if (this.nuvem) {
        try {
          return await Nuvem.ler(chave);
        } catch (e: any) {
          console.warn(`Falha ao ler ${chave} da nuvem:`, e.message);
          return undefined;
        }
      }
    }
    return this.lerLocal(chave);
  }

  /** valor undefined = apagar/limpar. Devolve true se gravou. */
  static async gravar(chave: string, valor: any) {
    if (this.vaiParaNuvem(chave)) {
      await this.iniciarNuvem();
      if (this.nuvem) {
        try {
          if (valor === undefined || valor === null) await Nuvem.gravar(chave, null); // limpar = grava vazio
          else await Nuvem.gravar(chave, valor, this.mesclaDe(chave));
          return true;
        } catch (e: any) {
          console.warn(`Falha ao gravar ${chave} na nuvem:`, e.message);
          this.avisarFalhaGravar(chave, e);
          return false;
        }
      }
    }
    return this.gravarLocal(chave, valor);
  }

  // ---------- IndexedDB (local) ----------

  static abrir() {
    return new Promise<any>((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB indisponível"));
      const pedido = indexedDB.open("quebra-agenda", 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore("estado");
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => reject(pedido.error);
      pedido.onblocked = () => reject(new Error("Banco do navegador bloqueado por outra aba"));
    });
  }

  static async lerLocal(chave: any) {
    try {
      const db = await this.abrir();
      return await new Promise<any>((resolve, reject) => {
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
    } catch (e: any) {
      console.warn("Não foi possível ler do navegador:", e);
      return undefined;
    }
  }

  static async gravarLocal(chave: any, valor?: any) {
    try {
      const db = await this.abrir();
      await new Promise<void>((resolve, reject) => {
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
    } catch (e: any) {
      console.warn("Não foi possível gravar no navegador:", e);
      return false;
    }
  }
}

export { ToaStorage };
