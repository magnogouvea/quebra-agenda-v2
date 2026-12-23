// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/BaseQualificados.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { BaseParceiros } from "./BaseParceiros";
import { NomesTec } from "./NomesTec";
import { ToaLeitor } from "./ToaLeitor";
import { ToaStorage } from "./ToaStorage";
/**
 * BaseQualificados — contratos QUALIFICADOS (RETORNO - QUALIFICAÇÕES D-1).
 *
 * Qualificado = contrato que recebeu ligação de confirmação no dia anterior (D-1)
 * e cujo STATUS ficou "CONFIRMADO". O painel liga o CONTRATO da planilha ao
 * Contrato do TOA (mesmo PROCV da base de parceiros) e, na atividade, mostra o
 * selo "Qualificado" + a OBSERVAÇÃO daquele contrato.
 *
 * Diferente da base de parceiros/reincidentes, cada upload SUBSTITUI a base: a
 * qualificação é do dia (a lista de hoje), não um histórico que se acumula.
 *
 * Guarda só os CONFIRMADOS e só o necessário para a tela (sem nome do cliente — LGPD).
 * Formato:
 *   { formato, versao, atualizadoEm, arquivo, importadoPor,
 *     contratos: { "<contrato>": [obs, canal, periodo, cidade, parceiro] } }
 *
 * O TELEFONE (coluna CONTATO) é dado pessoal: NÃO entra nessa base (que todos leem).
 * Vai num blob à parte ("contatosqualif") que só o Adm consegue LER no servidor,
 * e só aparece na tela no modo Adm (mesma regra do nome do técnico).
 *   { formato: "quebra-agenda-contatosqualif", versao, atualizadoEm, contatos: { "<contrato>": "(71) 99999-9999" } }
 */
class BaseQualificados {
  static _fones: any;
  static get FORMATO() {
    return "quebra-agenda-qualificados";
  }
  static get VERSAO() {
    return 1;
  }

  /** Só este STATUS conta como qualificado. */
  static confirmado(status: any) {
    return this._norm(status) === "CONFIRMADO";
  }

  static _norm(v: any) {
    return String(v ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .trim()
      .toUpperCase();
  }

  /** Reaproveita a chave de contrato da base de parceiros (mesmo PROCV). */
  static chaveContrato(v: string) {
    return typeof BaseParceiros !== "undefined" ? BaseParceiros.chaveContrato(v) : String(v ?? "").trim();
  }

  /** O cabeçalho é o da planilha de qualificações (D-1)? */
  static ehCabecalho(linha: any) {
    const cab = (linha || []).map((c: any) => ToaLeitor.normalizarCabecalho(c));
    const tem = (h: any) => cab.includes(ToaLeitor.normalizarCabecalho(h));
    return tem("DATA CONTATO") && tem("DATA AGENDAMENTO") && tem("CONTRATO") && tem("STATUS");
  }

  /**
   * Processador linha a linha (mesmo jeito do ToaLeitor / BaseParceiros).
   *   p.linha(array) ... p.finalizar() -> { contratos, total, confirmados }
   */
  static novoProcessador() {
    const self = this;
    const campos = [
      ["obs", "OBSERVAÇÕES"],
      ["canal", "CANAL"],
      ["periodo", "PERÍODO"],
      ["cidade", "CIDADE"],
      ["parceiro", "PARCEIRO"],
    ];
    let idx: any = null; // { contrato, status, contato, obs, canal, periodo, cidade, parceiro }
    let antes = 0;
    let total = 0;
    let confirmados = 0;
    const contratos: Dicionario = Object.create(null);
    const fones: Dicionario = Object.create(null); // contrato -> telefone (só confirmados; base só-Adm)

    return {
      linha(bruta: any[]) {
        bruta = bruta || [];
        if (!idx) {
          if (antes++ >= 10) return;
          const cab = bruta.map((c: any) => ToaLeitor.normalizarCabecalho(c));
          const ache = (h: any) => cab.indexOf(ToaLeitor.normalizarCabecalho(h));
          const iCtr = ache("CONTRATO");
          const iSt = ache("STATUS");
          if (iCtr < 0 || iSt < 0) return;
          idx = { contrato: iCtr, status: iSt, contato: ache("CONTATO") };
          for (const [k, h] of campos) idx[k] = ache(h);
          return;
        }
        const contrato = self.chaveContrato(bruta[idx.contrato]);
        if (!contrato || contrato.length > 30) return;
        total++;
        if (!self.confirmado(bruta[idx.status])) return; // só CONFIRMADO vira qualificado
        confirmados++;
        const val = (k: string) => (idx[k] >= 0 ? ToaLeitor.texto(bruta[idx[k]], 300) : "");
        contratos[contrato] = [val("obs"), val("canal"), val("periodo"), val("cidade"), val("parceiro")];
        const fone = idx.contato >= 0 ? self.formatarFone(bruta[idx.contato]) : "";
        if (fone) fones[contrato] = fone;
      },
      finalizar() {
        if (!idx) throw new Error('Não encontrei as colunas CONTRATO e STATUS. Este arquivo é o "RETORNO - QUALIFICAÇÕES D-1"?');
        if (!total) throw new Error("A planilha não tem contratos.");
        return { contratos, total, confirmados, fones };
      },
    };
  }

  static montar(contratos: any, extras: Dicionario = {}) {
    return {
      formato: this.FORMATO,
      versao: this.VERSAO,
      atualizadoEm: extras.atualizadoEm || Date.now(),
      arquivo: extras.arquivo || { nome: "", modificadoEm: 0 },
      importadoPor: extras.importadoPor || null,
      contratos,
    };
  }

  /** Confere uma base lida do navegador. Devolve a base limpa ou null. */
  static validar(b: Dicionario) {
    if (!b || typeof b !== "object" || b.formato !== this.FORMATO) return null;
    if (!b.contratos || typeof b.contratos !== "object" || Array.isArray(b.contratos)) return null;
    const contratos: Dicionario = Object.create(null);
    let n = 0;
    for (const [c, v] of Object.entries<any>(b.contratos)) {
      if (++n > 200000) break;
      if (!Array.isArray(v) || c === "__proto__" || c === "constructor" || c === "prototype") continue;
      contratos[this.chaveContrato(c)] = [
        String(v[0] ?? "").slice(0, 300),
        String(v[1] ?? "").slice(0, 150),
        String(v[2] ?? "").slice(0, 60),
        String(v[3] ?? "").slice(0, 120),
        String(v[4] ?? "").slice(0, 150),
      ];
    }
    const arq = b.arquivo && typeof b.arquivo === "object" ? b.arquivo : {};
    const por = b.importadoPor && typeof b.importadoPor === "object" ? b.importadoPor : null;
    return this.montar(contratos, {
      atualizadoEm: Number(b.atualizadoEm) || 0,
      arquivo: { nome: String(arq.nome || "").slice(0, 200), modificadoEm: Number(arq.modificadoEm) || 0 },
      importadoPor: por ? { id: String(por.id || "").slice(0, 40), nome: String(por.nome || "").slice(0, 60) } : null,
    });
  }

  static tamanho(b: Dicionario) {
    return b ? Object.keys(b.contratos).length : 0;
  }

  /** Assinatura para detectar mudança (sincronização com a nuvem). */
  static assinatura(b: Dicionario) {
    if (!b) return "";
    const ks = Object.keys(b.contratos);
    let soma = 0;
    for (const k of ks) for (let i = 0; i < k.length; i += 3) soma = (soma * 31 + k.charCodeAt(i)) % 1e12;
    return `${ks.length}|${b.atualizadoEm}|${soma}`;
  }

  /** Dados de um contrato: { obs, canal, periodo, cidade, parceiro, achou }. */
  static dados(base: Dicionario, contrato: any) {
    const v = base && contrato ? base.contratos[this.chaveContrato(contrato)] : null;
    if (!v) return { obs: "", canal: "", periodo: "", cidade: "", parceiro: "", achou: false };
    return { obs: v[0] || "", canal: v[1] || "", periodo: v[2] || "", cidade: v[3] || "", parceiro: v[4] || "", achou: true };
  }

  // ---------- Telefone do contato (só Adm) ----------

  static get FORMATO_CONTATOS() {
    return "quebra-agenda-contatosqualif";
  }

  /** "71999998888" -> "(71) 99999-8888". Vários números na célula viram "a / b". */
  static formatarFone(v: any) {
    const txt = ToaLeitor.texto(v, 120);
    if (!txt) return "";
    const nums = (txt.match(/\d[\d\s().-]{6,}\d/g) || [])
      .map((n) => n.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, ""))
      .filter((n) => n.length >= 8 && n.length <= 13);
    if (!nums.length) return txt.slice(0, 60);
    const fmt = (n: any) =>
      n.length === 11 ? `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}` : n.length === 10 ? `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}` : n;
    return [...new Set(nums.map(fmt))].slice(0, 3).join(" / ");
  }

  static montarContatos(fones: any, atualizadoEm: any) {
    return { formato: this.FORMATO_CONTATOS, versao: 1, atualizadoEm: atualizadoEm || Date.now(), contatos: fones || {} };
  }

  static validarContatos(b: Dicionario) {
    const contatos: Dicionario = Object.create(null);
    if (!b || typeof b !== "object" || b.formato !== this.FORMATO_CONTATOS || !b.contatos || typeof b.contatos !== "object") return contatos;
    let n = 0;
    for (const [c, v] of Object.entries<any>(b.contatos)) {
      if (++n > 200000) break;
      if (c === "__proto__" || c === "constructor" || c === "prototype") continue;
      const f = String(v ?? "").slice(0, 60);
      if (f) contatos[this.chaveContrato(c)] = f;
    }
    return contatos;
  }

  /** Guarda na memória os telefones (vazio para quem não é Adm). */
  static definirContatos(contatos: Dicionario | null) {
    this._fones = contatos || Object.create(null);
  }

  /** Lê o blob só-Adm. Quem não é Adm recebe 403 -> fica vazio. */
  static async carregarContatos() {
    if (typeof NomesTec !== "undefined" && !NomesTec.ehAdm()) return this.definirContatos(null);
    try {
      this.definirContatos(this.validarContatos(await ToaStorage.ler("contatosqualif")));
    } catch (e: any) {
      this.definirContatos(null);
    }
  }

  /** Telefone do contrato, só no modo Adm (e se o Adm não escolheu ocultar). */
  static fone(contrato: any) {
    if (!contrato || !this._fones) return "";
    if (typeof NomesTec === "undefined" || !NomesTec.mostraNome()) return "";
    return this._fones[this.chaveContrato(contrato)] || "";
  }

  /** Marca a.qualificado nas atividades cujo contrato está na base (confirmados). */
  static marcar(atividades: any, base: any) {
    for (const a of atividades) {
      delete a.qualificado;
      if (!base) continue;
      const d = this.dados(base, a.ctr);
      if (d.achou) a.qualificado = d;
    }
    return atividades;
  }
}

export { BaseQualificados };
