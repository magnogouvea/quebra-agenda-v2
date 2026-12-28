// CONVERTIDO para TypeScript a partir do Farol v7.03 (js/services/NomesTec.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { Acesso } from "./Acesso";
import { ToaStorage } from "./ToaStorage";
/**
 * NomesTec — nome do técnico (coluna "Recurso" do TOA) por login.
 *
 *  Base SEPARADA e visível SÓ no modo Adm. O nome do técnico é dado pessoal e
 *  foi tirado do retrato por LGPD; aqui ele fica num blob próprio ("nomestec")
 *  que o servidor só devolve para quem é Adm (papel "adm" ou senha de ADM).
 *  Quem não é Adm nunca recebe o nome — vê só uma máscara na tela.
 *
 *  - montar/validar/mesclar/assinatura: como as outras bases (parceiros etc.).
 *  - definir/nome: mapa login -> nome em memória, usado só para exibir.
 *  - rotuloHtml(login): devolve o <span> pronto — o NOME (Adm) ou a máscara.
 *  - carregar(): lê a base da nuvem (Adm recebe; não-Adm recebe vazio/403).
 *  - v7.03: no Farol a mesma base guarda o NOME do vendedor, na chave "V:<código>" (o código vem
 *    de BaseParceiros.codigoVendedor). Login do TOA não tem ":", então as chaves não se misturam.
 *    A v2 (pública, sem Adm) nunca grava nem mostra esses nomes: nomeVendedor() devolve "".
 *  - aoMudar(cb): quando o acesso muda (liga/desliga Adm), recarrega e re-renderiza.
 */
class NomesTec {
  static _ultimaAssinatura: string;
  static _reRender: any;
  static _mapa: any;
  static get FORMATO() {
    return "quebra-agenda-nomes-tec";
  }
  static get VERSAO() {
    return 1;
  }

  static _limpaLogin(v: any) {
    return String(v == null ? "" : v)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);
  }
  static _limpaNome(v: null) {
    return String(v == null ? "" : v)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);
  }

  /** Monta a base a partir de um objeto simples { login: nome }. */
  static montar(nomes: Dicionario, meta: Dicionario = {}) {
    const limpo: Dicionario = {};
    const src = nomes && typeof nomes === "object" ? nomes : {};
    for (const k of Object.keys(src)) {
      const login = this._limpaLogin(k);
      const nome = this._limpaNome(src[k]);
      if (login && nome) limpo[login] = nome;
    }
    return { formato: this.FORMATO, versao: this.VERSAO, atualizadoEm: Number(meta.atualizadoEm) || Date.now(), nomes: limpo };
  }

  /** Confere a base vinda da nuvem/navegador (nunca confia no conteúdo). */
  static validar(b: Dicionario) {
    if (!b || typeof b !== "object" || b.formato !== this.FORMATO) return null;
    const src = b.nomes && typeof b.nomes === "object" && !Array.isArray(b.nomes) ? b.nomes : {};
    const nomes: Dicionario = {};
    for (const k of Object.keys(src)) {
      const login = this._limpaLogin(k);
      const nome = this._limpaNome(src[k]);
      if (login && nome) nomes[login] = nome;
    }
    return { formato: this.FORMATO, versao: this.VERSAO, atualizadoEm: Number(b.atualizadoEm) || 0, nomes };
  }

  /** Junta a base atual com a nova importação: os nomes mais novos vencem. */
  static mesclar(atual: any, novos: any) {
    const a = (this.validar(atual) || { nomes: {} }).nomes;
    const b = (this.validar(novos) || { nomes: {} }).nomes;
    return this.montar({ ...a, ...b }, { atualizadoEm: Date.now() });
  }

  static tamanho(b: Dicionario) {
    return b && b.nomes ? Object.keys(b.nomes).length : 0;
  }

  static assinatura(b: Dicionario) {
    if (!b || !b.nomes) return "";
    return `${Object.keys(b.nomes).length}|${b.atualizadoEm}`;
  }

  // ---------- memória / exibição ----------

  /** Aceita a base validada ({nomes}) ou um objeto simples {login:nome}. */
  static definir(base: Dicionario) {
    if (base && base.formato) this._mapa = base.nomes || {};
    else this._mapa = base && typeof base === "object" ? base : {};
  }
  /** Junta nomes ao mapa em memória (sem apagar os que já estão: técnicos + vendedores). */
  static juntar(nomes: Dicionario) {
    this._mapa = { ...(this._mapa || {}), ...(nomes || {}) };
  }

  /** NOME do vendedor pelo código, só quando o nome pode aparecer (Adm que não ocultou). */
  static nomeVendedor(codigo: string) {
    if (!codigo || !this.mostraNome()) return "";
    return this.nome(`V:${codigo}`);
  }

  static limpar() {
    this._mapa = null;
  }
  static temBase() {
    return !!this._mapa && Object.keys(this._mapa).length > 0;
  }

  /** NOME do técnico por login, ou "" se desconhecido. */
  static nome(login: any) {
    if (!this._mapa || !login) return "";
    return this._mapa[this._limpaLogin(login)] || "";
  }

  /** É Adm? (defensivo: sem Acesso, trata como não-Adm). */
  static ehAdm() {
    return typeof Acesso !== "undefined" && typeof Acesso.ehAdm === "function" && Acesso.ehAdm();
  }

  // Preferência (por navegador) do Adm de OCULTAR o nome mesmo estando em Adm.
  static ocultando() {
    try {
      return localStorage.getItem("quebra-agenda:ocultar-nome") === "1";
    } catch (e: any) {
      return false;
    }
  }
  static definirOcultar(v: boolean) {
    try {
      if (v) localStorage.setItem("quebra-agenda:ocultar-nome", "1");
      else localStorage.removeItem("quebra-agenda:ocultar-nome");
    } catch (e: any) {
      /* sem localStorage */
    }
  }

  /** Mostra o NOME? Só quando é Adm E não escolheu ocultar. */
  static mostraNome() {
    return this.ehAdm() && !this.ocultando();
  }

  /**
   * <span> pronto para a tela: o NOME (Adm que não ocultou) ou a máscara
   * "nome oculto" (demais, e o Adm que escolheu ocultar).
   * esc: função de escape de HTML (escapeHtml), passada pelo chamador.
   */
  static rotuloHtml(login: any, esc: any) {
    const escapa = typeof esc === "function" ? esc : (s: null) => String(s == null ? "" : s);
    if (!login) return "";
    if (this.mostraNome()) {
      const nome = this.nome(login);
      if (!nome) return "";
      return `<span class="nome-tec" title="Nome do técnico (visível no modo Adm)"><i class="fas fa-id-badge"></i> ${escapa(nome)}</span>`;
    }
    return `<span class="nome-oculto" title="Nome do técnico — visível só no modo Adm"><i class="fas fa-user-lock"></i> nome oculto</span>`;
  }

  /** Lê a base da nuvem/navegador. Não-Adm recebe vazio (403 tratado em ToaStorage). */
  static async carregar() {
    try {
      const b = this.validar(await ToaStorage.ler("nomestec"));
      this.definir(b || {});
      return b;
    } catch (e: any) {
      console.warn("NomesTec: falha ao carregar:", e && e.message);
      this.definir({});
      return null;
    }
  }

  /** Grava a base (só Adm/editor conseguem no servidor) juntando com o que já existe. */
  static async gravar(nomes: any) {
    // Na nuvem o servidor junta com o que já está lá. Sem nuvem (modo local) a base é
    // regravada inteira: junta com o que está em memória para não perder técnicos/vendedores.
    const base = this.montar(typeof ToaStorage !== "undefined" && ToaStorage.nuvem ? nomes || {} : { ...(this._mapa || {}), ...(nomes || {}) });
    if (!this.tamanho(base)) return false;
    return ToaStorage.gravar("nomestec", base);
  }

  /**
   * Liga a UI do nome do técnico na página:
   *  - ao ligar/desligar o modo Adm: recarrega a base e redesenha;
   *  - botão "Ocultar/Mostrar nomes" (só aparece no modo Adm): alterna a
   *    preferência deste navegador e redesenha, sem recarregar a base.
   */
  static iniciarUI(reRender: any) {
    this._reRender = typeof reRender === "function" ? reRender : null;
    document.addEventListener("acesso:mudou", async () => {
      await this.carregar();
      this._atualizarBotao();
      if (this._reRender) this._reRender();
    });
    const b = typeof document !== "undefined" && document.getElementById("btn-ocultar-nome");
    if (b) {
      b.addEventListener("click", () => {
        this.definirOcultar(!this.ocultando());
        this._atualizarBotao();
        if (this._reRender) this._reRender();
      });
    }
    this._atualizarBotao();
  }

  /** Mostra o botão só no modo Adm e ajusta o rótulo (Ocultar / Mostrar). */
  static _atualizarBotao() {
    const b = typeof document !== "undefined" && document.getElementById("btn-ocultar-nome");
    if (!b) return;
    const adm = this.ehAdm();
    b.hidden = !adm; // o botão só existe no modo Adm
    if (!adm) return;
    const oculto = this.ocultando();
    b.innerHTML = oculto
      ? '<i class="fas fa-eye" aria-hidden="true"></i><span class="d-none d-lg-inline ms-1">Mostrar nomes</span>'
      : '<i class="fas fa-eye-slash" aria-hidden="true"></i><span class="d-none d-lg-inline ms-1">Ocultar nomes</span>';
    b.title = oculto
      ? "Nomes dos técnicos ocultos neste computador. Clique para mostrar."
      : "Clique para ocultar os nomes dos técnicos neste computador.";
    b.setAttribute("aria-pressed", oculto ? "true" : "false");
    b.classList.toggle("active", oculto);
  }

  /** Compatibilidade: liga só o recarregar+redesenhar no acesso (sem o botão). */
  static aoMudar(reRender: any) {
    this.iniciarUI(reRender);
  }
}

NomesTec._mapa = null;
NomesTec._ultimaAssinatura = "";

export { NomesTec };
