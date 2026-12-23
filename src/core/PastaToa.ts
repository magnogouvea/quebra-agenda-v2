// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/PastaToa.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { Acesso } from "./Acesso";
import { BacklogService } from "./BacklogService";
import { BaseParceiros } from "./BaseParceiros";
import { BaseReincidentes } from "./BaseReincidentes";
import { CONFIG } from "./config";
import { Dashboard } from "./Dashboard";
import { Historico } from "./Historico";
import { Retrato, ToaLeitor } from "./ToaLeitor";
import { ToaStorage } from "./ToaStorage";
import { APP_VERSION } from "./utils";
/**
 * PastaToa — compartilha o último arquivo importado por uma PASTA do OneDrive
 * (mesmo esquema da pasta compartilhada do sistema de atividades).
 *
 *  - Cada pessoa grava só o PRÓPRIO arquivo: toa_<nome>-<código>.json
 *    (assim ninguém sobrescreve o de outro e o OneDrive não cria cópias em conflito).
 *  - Quem abre o painel lê todos e mostra o MAIS NOVO: o do arquivo do TOA
 *    gerado mais tarde (empate: o importado por último).
 *  - Precisa do Chrome ou do Edge (acesso a pastas pelo navegador).
 */
class PastaToaClass {
  ultimoAviso: Dicionario = { em: 0, texto: "" };
  assinaturaParceirosProprio = "";
  pastaDoProjeto = false;
  _cache: Map<any, any>;
  ultimaLeitura: any;
  invalidos: number;
  arquivos: any;
  erro: string;
  estado: string;
  usuario: any;
  nomePasta: string;
  dir: any;
  constructor() {
    this.dir = null;
    this.nomePasta = "";
    this.usuario = null; // { id, nome }
    this.estado = "desconectado"; // desconectado | precisa-permissao | conectado | erro
    this.erro = "";
    this.arquivos = []; // resumo de cada arquivo da pasta (quem importou, quando)
    this.invalidos = 0;
    this.ultimaLeitura = null;
    this._cache = new Map<any, any>(); // nome -> { lastModified, size, retrato }
  }

  suportado() {
    return typeof window !== "undefined" && typeof (window as any).showDirectoryPicker === "function";
  }

  get conectado() {
    return this.estado === "conectado" && !!this.dir;
  }

  get nomeArquivoProprio() {
    return `toa_${this.usuario.id}.json`;
  }

  _definirEstado(estado: string, erro = "") {
    this.estado = estado;
    this.erro = erro;
    document.dispatchEvent(new CustomEvent("pasta:estado"));
  }

  _novoId(nome: string) {
    const slug =
      String(nome || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 20) || "usuario";
    return `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  }

  /** Ao abrir a página: retoma a pasta escolhida antes (se o navegador ainda permitir). */
  async iniciar() {
    this.usuario = (await ToaStorage.ler("usuario")) || null;
    const config = await ToaStorage.ler("pasta");
    if (!config || !config.handle || !this.usuario) return this._definirEstado("desconectado");
    this.dir = config.handle;
    this.nomePasta = this.dir.name;
    try {
      const permissao = await this.dir.queryPermission({ mode: this.modo });
      this._definirEstado(permissao === "granted" ? "conectado" : "precisa-permissao");
    } catch (e: any) {
      this._tratarErro(e);
    }
  }

  /** Abre o seletor de pasta. Precisa ser chamado direto de um clique. */
  async escolherPasta(nome: any) {
    const handle = await (window as any).showDirectoryPicker({ id: "quebra-agenda", mode: this.modo });
    const nomeLimpo = String(nome || "").trim().slice(0, 40) || "Sem nome";
    const anterior = this.usuario || (await ToaStorage.ler("usuario"));
    this.usuario = { id: anterior && anterior.id ? anterior.id : this._novoId(nomeLimpo), nome: nomeLimpo };
    this.dir = handle;
    this.nomePasta = handle.name;
    this._cache.clear();
    await ToaStorage.gravar("usuario", this.usuario);
    await ToaStorage.gravar("pasta", { handle });
    this._definirEstado("conectado");
  }

  /** Pede de novo a permissão (precisa de um clique). */
  // Somente leitura: pede só permissão de LER a pasta e nunca grava nela
  get modo() {
    return typeof Acesso === "undefined" || Acesso.podeEditar() ? "readwrite" : "read";
  }

  get podeGravar() {
    return typeof Acesso === "undefined" || Acesso.podeEditar();
  }

  /** Ao entrar no modo edição com a pasta já conectada: pede a permissão de gravar (precisa de um clique). */
  async pedirEscrita() {
    if (!this.dir) return false;
    try {
      const p = await this.dir.requestPermission({ mode: "readwrite" });
      if (p === "granted" && this.estado !== "conectado") this._definirEstado("conectado");
      return p === "granted";
    } catch (e: any) {
      this._tratarErro(e);
      return false;
    }
  }

  async reconectar() {
    try {
      const permissao = await this.dir.requestPermission({ mode: this.modo });
      this._definirEstado(permissao === "granted" ? "conectado" : "precisa-permissao", permissao === "granted" ? "" : "Permissão negada.");
      return permissao === "granted";
    } catch (e: any) {
      this._tratarErro(e);
      return false;
    }
  }

  async desconectar() {
    this.dir = null;
    this.nomePasta = "";
    this.arquivos = [];
    this._cache.clear();
    await ToaStorage.gravar("pasta", undefined);
    this._definirEstado("desconectado");
  }

  /** Grava o retrato no arquivo desta pessoa. */
  async publicar(retrato: Retrato) {
    if (!this.conectado || !this.podeGravar) return false;
    try {
      // formato compacto: o arquivo na pasta fica menor (menos para o OneDrive sincronizar)
      const conteudo = JSON.stringify(
        ToaLeitor.compactar({ ...retrato, importadoPor: retrato.importadoPor || this.usuario, versaoPainel: APP_VERSION }),
      );
      await this._gravar(this.nomeArquivoProprio, conteudo);
      return true;
    } catch (e: any) {
      this._tratarErro(e);
      return false;
    }
  }

  /** Lê a pasta e devolve o retrato mais novo (ou null). Arquivos sem mudança não são relidos. */
  async lerMaisRecente() {
    if (!this.conectado) return null;
    try {
      const vistos = new Set<any>();
      const resumo: Dicionario[] = [];
      let invalidos = 0;
      let melhor = null;
      let temIndex = false;
      let temJs = false;
      for await (const [nome, h] of this.dir.entries()) {
        // a pasta escolhida é a própria pasta do painel (código + dados juntos)?
        if (h.kind === "file" && nome.toLowerCase() === "index.html") temIndex = true;
        if (h.kind === "directory" && nome.toLowerCase() === "js") temJs = true;
        if (h.kind !== "file" || !/^toa_.+\.json$/i.test(nome)) continue;
        vistos.add(nome);
        let retrato = null;
        try {
          const arq = await h.getFile();
          const c = this._cache.get(nome);
          if (c && c.lastModified === arq.lastModified && c.size === arq.size) {
            retrato = c.retrato;
          } else {
            if (arq.size > 60 * 1024 * 1024) throw new Error("arquivo grande demais");
            retrato = ToaLeitor.validarRetrato(JSON.parse(await arq.text()));
            if (!retrato) throw new Error("formato inválido");
            this._cache.set(nome, { lastModified: arq.lastModified, size: arq.size, retrato });
          }
        } catch (e: any) {
          // ainda sincronizando no OneDrive, por exemplo: usa a última leitura boa
          invalidos++;
          retrato = this._cache.get(nome)?.retrato || null;
        }
        if (!retrato) continue;
        // muito antigo (gente que saiu da equipe, cópia esquecida): não entra na escolha
        const ignorado = retrato.arquivo.modificadoEm < Date.now() - (CONFIG.pastaIgnorarDias || 30) * 86400000;
        resumo.push({
          arquivo: nome,
          por: retrato.importadoPor?.nome || nome,
          eu: nome === this.nomeArquivoProprio,
          fotoEm: retrato.arquivo.modificadoEm,
          importadoEm: retrato.importadoEm,
          linhas: retrato.linhas.length,
          assinatura: ToaLeitor.assinatura(retrato),
          versao: retrato.versaoPainel || "",
          versaoAntiga: PastaToaClass.versaoMenor(retrato.versaoPainel, APP_VERSION),
          ignorado,
        });
        if (!ignorado) melhor = ToaLeitor.maisNovo(melhor, retrato);
      }
      // quem está mais de N dias atrás do arquivo mais novo da pasta
      const maisNovo = Math.max(0, ...resumo.filter((a) => !a.ignorado).map((a) => a.fotoEm));
      for (const a of resumo) {
        a.diasAtras = maisNovo ? Math.floor((maisNovo - a.fotoEm) / 86400000) : 0;
        a.desatualizado = !a.ignorado && a.diasAtras >= (CONFIG.pastaAvisoDias || 2);
      }
      for (const k of [...this._cache.keys()]) if (/^toa_/i.test(k) && !vistos.has(k)) this._cache.delete(k);
      // LGPD: os arquivos da pasta têm contratos e endereços. Eles não devem ficar
      // misturados com o código do painel, que é copiado e enviado para outras pessoas.
      this.pastaDoProjeto = temIndex && temJs;
      this.arquivos = resumo.sort((a, b) => b.fotoEm - a.fotoEm || b.importadoEm - a.importadoEm);
      this.invalidos = invalidos;
      this.ultimaLeitura = new Date();
      if (this.estado !== "conectado") this._definirEstado("conectado");
      else document.dispatchEvent(new CustomEvent("pasta:estado"));
      return melhor;
    } catch (e: any) {
      this._tratarErro(e);
      return null;
    }
  }

  /** "1.6" < "1.10"? (compara número a número; versão vazia = antiga) */
  static versaoMenor(a: any, b: string) {
    if (!a) return true;
    const pa = String(a).split(".").map(Number);
    const pb = String(b).split(".").map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const x = pa[i] || 0;
      const y = pb[i] || 0;
      if (x !== y) return x < y;
    }
    return false;
  }

  /** Quantos colegas aparecem com versão antiga ou arquivo desatualizado (para o aviso no topo) */
  get pendencias() {
    return this.arquivos.filter((a: Dicionario) => !a.eu && !a.ignorado && (a.versaoAntiga || a.desatualizado)).length;
  }

  // ---------- Histórico (historico_<nome>-<código>.json) ----------

  get nomeArquivoHistorico() {
    return `historico_${this.usuario.id}.json`;
  }

  async publicarHistorico(h: any) {
    if (!this.conectado || !this.podeGravar) return false;
    try {
      await this._gravar(this.nomeArquivoHistorico, JSON.stringify(h));
      return true;
    } catch (e: any) {
      this._tratarErro(e);
      return false;
    }
  }

  /** Junta os históricos de todos da pasta (ou null se não houver nenhum). */
  async lerHistorico() {
    if (!this.conectado) return null;
    try {
      let juntos = null;
      for await (const [nome, h] of this.dir.entries()) {
        if (h.kind !== "file" || !/^historico_.+\.json$/i.test(nome)) continue;
        let hist = null;
        try {
          const arq = await h.getFile();
          const c = this._cache.get(nome);
          if (c && c.lastModified === arq.lastModified && c.size === arq.size) {
            hist = c.hist;
          } else {
            if (arq.size > 30 * 1024 * 1024) throw new Error("arquivo grande demais");
            hist = Historico.validar(JSON.parse(await arq.text()));
            if (!hist) throw new Error("formato inválido");
            this._cache.set(nome, { lastModified: arq.lastModified, size: arq.size, hist });
          }
        } catch (e: any) {
          hist = this._cache.get(nome)?.hist || null;
        }
        if (hist) juntos = Historico.mesclar(juntos, hist);
      }
      return juntos;
    } catch (e: any) {
      this._tratarErro(e);
      return null;
    }
  }

  // ---------- Dashboard (dashboard_<nome>-<código>.json) ----------

  get nomeArquivoDashboard() {
    return `dashboard_${this.usuario.id}.json`;
  }

  async publicarDashboard(h: Dicionario) {
    if (!this.conectado || !this.podeGravar) return false;
    try {
      await this._gravar(this.nomeArquivoDashboard, JSON.stringify(h));
      return true;
    } catch (e: any) {
      this._tratarErro(e);
      return false;
    }
  }

  /** Junta os resumos do dashboard da pasta (semProprio: só os dos colegas). */
  async lerDashboard(semProprio = false) {
    if (!this.conectado) return null;
    try {
      let juntos = null;
      for await (const [nome, h] of this.dir.entries()) {
        if (h.kind !== "file" || !/^dashboard_.+\.json$/i.test(nome)) continue;
        if (semProprio && this.usuario && nome === this.nomeArquivoDashboard) continue;
        let dash = null;
        try {
          const arq = await h.getFile();
          const c = this._cache.get(nome);
          if (c && c.lastModified === arq.lastModified && c.size === arq.size) {
            dash = c.dash;
          } else {
            if (arq.size > 60 * 1024 * 1024) throw new Error("arquivo grande demais");
            dash = Dashboard.validar(JSON.parse(await arq.text()));
            if (!dash) throw new Error("formato inválido");
            this._cache.set(nome, { lastModified: arq.lastModified, size: arq.size, dash });
          }
        } catch (e: any) {
          dash = this._cache.get(nome)?.dash || null;
        }
        if (dash) juntos = Dashboard.mesclar(juntos, dash);
      }
      return juntos;
    } catch (e: any) {
      this._tratarErro(e);
      return null;
    }
  }

  // ---------- Base de parceiros (parceiros_<nome>-<código>.json) ----------

  get nomeArquivoParceiros() {
    return `parceiros_${this.usuario.id}.json`;
  }

  /** Grava a base de parceiros desta pessoa. */
  async publicarParceiros(base: Dicionario) {
    if (!this.conectado || !this.podeGravar) return false;
    try {
      await this._gravar(this.nomeArquivoParceiros, JSON.stringify({ ...base, importadoPor: base.importadoPor || this.usuario }));
      this.assinaturaParceirosProprio = BaseParceiros.assinatura(base);
      return true;
    } catch (e: any) {
      this._tratarErro(e);
      return false;
    }
  }

  /** Junta as bases de parceiros de todos da pasta (ou null se não houver nenhuma). */
  async lerParceiros() {
    if (!this.conectado) return null;
    try {
      let juntos = null;
      this.assinaturaParceirosProprio = "";
      for await (const [nome, h] of this.dir.entries()) {
        if (h.kind !== "file" || !/^parceiros_.+\.json$/i.test(nome)) continue;
        let base = null;
        try {
          const arq = await h.getFile();
          const c = this._cache.get(nome);
          if (c && c.lastModified === arq.lastModified && c.size === arq.size) {
            base = c.base;
          } else {
            if (arq.size > 60 * 1024 * 1024) throw new Error("arquivo grande demais");
            base = BaseParceiros.validar(JSON.parse(await arq.text()));
            if (!base) throw new Error("formato inválido");
            this._cache.set(nome, { lastModified: arq.lastModified, size: arq.size, base });
          }
        } catch (e: any) {
          base = this._cache.get(nome)?.base || null; // ainda sincronizando: usa a última leitura boa
        }
        if (!base) continue;
        if (nome === this.nomeArquivoParceiros) this.assinaturaParceirosProprio = BaseParceiros.assinatura(base);
        juntos = juntos
          ? BaseParceiros.montar(BaseParceiros.mesclar(juntos, base), {
              arquivo: base.atualizadoEm > juntos.atualizadoEm ? base.arquivo : juntos.arquivo,
              importadoPor: base.atualizadoEm > juntos.atualizadoEm ? base.importadoPor : juntos.importadoPor,
            })
          : base;
      }
      return juntos;
    } catch (e: any) {
      this._tratarErro(e);
      return null;
    }
  }

  // ---------- Base de reincidentes (reincidentes_<nome>-<código>.json) ----------

  get nomeArquivoReincidentes() {
    return `reincidentes_${this.usuario.id}.json`;
  }

  /** Grava a base de reincidentes desta pessoa. */
  async publicarReincidentes(base: Dicionario) {
    if (!this.conectado || !this.podeGravar) return false;
    try {
      await this._gravar(this.nomeArquivoReincidentes, JSON.stringify({ ...base, importadoPor: base.importadoPor || this.usuario }));
      return true;
    } catch (e: any) {
      this._tratarErro(e);
      return false;
    }
  }

  /**
   * Junta as bases de reincidentes da pasta (ou null se não houver nenhuma).
   * semProprio = true: só as dos colegas (para gravar no arquivo próprio só o que falta).
   */
  async lerReincidentes(semProprio = false) {
    if (!this.conectado) return null;
    try {
      let juntos = null;
      for await (const [nome, h] of this.dir.entries()) {
        if (h.kind !== "file" || !/^reincidentes_.+\.json$/i.test(nome)) continue;
        if (semProprio && this.usuario && nome === this.nomeArquivoReincidentes) continue;
        let base = null;
        try {
          const arq = await h.getFile();
          const c = this._cache.get(nome);
          if (c && c.lastModified === arq.lastModified && c.size === arq.size) {
            base = c.base;
          } else {
            if (arq.size > 60 * 1024 * 1024) throw new Error("arquivo grande demais");
            base = BaseReincidentes.validar(JSON.parse(await arq.text()));
            if (!base) throw new Error("formato inválido");
            this._cache.set(nome, { lastModified: arq.lastModified, size: arq.size, base });
          }
        } catch (e: any) {
          base = this._cache.get(nome)?.base || null; // ainda sincronizando: usa a última leitura boa
        }
        if (!base) continue;
        const recente = !juntos || base.atualizadoEm > juntos.atualizadoEm ? base : juntos;
        juntos = BaseReincidentes.montar(BaseReincidentes.mesclar(juntos, base), {
          atualizadoEm: Math.max(base.atualizadoEm, juntos ? juntos.atualizadoEm : 0),
          arquivo: recente.arquivo,
          importadoPor: recente.importadoPor,
        });
      }
      return juntos;
    } catch (e: any) {
      this._tratarErro(e);
      return null;
    }
  }

  // ---------- Backlog de quebras técnicas (backlog_<nome>-<código>.json) ----------

  get nomeArquivoBacklog() {
    return `backlog_${this.usuario.id}.json`;
  }

  /** Grava o backlog desta pessoa (com as marcações de equipe, status e observação). */
  async publicarBacklog(base: any) {
    if (!this.conectado || !this.podeGravar) return false;
    try {
      await this._gravar(this.nomeArquivoBacklog, JSON.stringify({ ...base, por: this.usuario, versaoPainel: APP_VERSION }));
      return true;
    } catch (e: any) {
      this._tratarErro(e);
      return false;
    }
  }

  /** Junta os backlogs de todos da pasta (ou null se não houver nenhum). Vale a linha editada por último. */
  async lerBacklog() {
    if (!this.conectado) return null;
    try {
      let juntos = null;
      for await (const [nome, h] of this.dir.entries()) {
        if (h.kind !== "file" || !/^backlog_.+\.json$/i.test(nome)) continue;
        let base = null;
        try {
          const arq = await h.getFile();
          const c = this._cache.get(nome);
          if (c && c.lastModified === arq.lastModified && c.size === arq.size) {
            base = c.base;
          } else {
            if (arq.size > 60 * 1024 * 1024) throw new Error("arquivo grande demais");
            base = BacklogService.validar(JSON.parse(await arq.text()));
            if (!base) throw new Error("formato inválido");
            this._cache.set(nome, { lastModified: arq.lastModified, size: arq.size, base });
          }
        } catch (e: any) {
          base = this._cache.get(nome)?.base || null; // ainda sincronizando: usa a última leitura boa
        }
        if (!base) continue;
        juntos = juntos ? BacklogService.mesclar(juntos, base) : base;
      }
      return juntos;
    } catch (e: any) {
      this._tratarErro(e);
      return null;
    }
  }

  /**
   * Erros passageiros: o OneDrive mexeu no arquivo (ou na pasta) enquanto o navegador lia
   * ou gravava ("...the state had changed since it was read from disk"). Na próxima leitura
   * (ou na nova tentativa) dá certo: não é motivo para desconectar a pasta.
   */
  static transitorio(e: any) {
    const nome = e && e.name;
    return ["InvalidStateError", "NotReadableError", "NoModificationAllowedError", "InvalidModificationError", "AbortError"].includes(nome);
  }

  /** Grava um arquivo na pasta; se o OneDrive estiver mexendo nele, tenta de novo (até 4 vezes). */
  async _gravar(nome: string, conteudo: string) {
    for (let tentativa = 1; ; tentativa++) {
      try {
        const fh = await this.dir.getFileHandle(nome, { create: true });
        const w = await fh.createWritable();
        await w.write(conteudo);
        await w.close();
        return;
      } catch (e: any) {
        if (!PastaToaClass.transitorio(e) || tentativa >= 4) throw e;
        await new Promise((r) => setTimeout(r, 400 * tentativa));
      }
    }
  }

  _tratarErro(e: any) {
    const nome = e && e.name;
    if (PastaToaClass.transitorio(e)) {
      // passageiro: a pasta continua conectada; a próxima leitura (a cada N segundos) acerta
      console.warn("Pasta: o OneDrive estava atualizando um arquivo; tento de novo na próxima leitura.", e);
      this.ultimoAviso = { em: Date.now(), texto: "O OneDrive estava atualizando um arquivo; tento de novo na próxima leitura." };
      if (this.estado === "erro" && this.dir) this._definirEstado("conectado");
      else document.dispatchEvent(new CustomEvent("pasta:estado"));
      return;
    }
    if (nome === "NotAllowedError" || nome === "SecurityError") {
      this._definirEstado("precisa-permissao", "O navegador pediu permissão para acessar a pasta de novo.");
    } else if (nome === "NotFoundError") {
      this._definirEstado("erro", "A pasta não foi encontrada (foi movida ou apagada?).");
    } else {
      this._definirEstado("erro", (e && e.message) || String(e));
    }
  }
}

const PastaToa = new PastaToaClass();

export { PastaToaClass, PastaToa };
