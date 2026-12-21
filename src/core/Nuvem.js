// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v6.77 (js/services/Nuvem.js).
// Não edite à mão: mude no Farol e rode o script de novo.
/* eslint-disable */
// @ts-nocheck
/**
 * Nuvem — camada de dados pela API (Azure Functions + Blob Storage).
 * Substitui a leitura/gravação local pela fonte ÚNICA online.
 *
 *  Nuvem.ler(tipo)                      -> devolve o dado guardado (ou null)
 *  Nuvem.gravar(tipo, novos, mesclar)   -> lê o atual, junta a sua mudança e grava,
 *                                          com ETag: se alguém gravou no meio, relê e
 *                                          tenta de novo (ninguém sobrescreve ninguém).
 *
 * "mesclar(atual, novos)" é a função de juntar de cada base (Backlog, Dashboard, etc.).
 * Sem "mesclar", grava "novos" por cima.
 */
const Nuvem = (() => {

  const etags = Object.create(null);
  const cache = Object.create(null); // último valor lido por tipo (reusado quando o servidor responde 304)
  let base = ""; // "" = mesma origem (/api). Dá para apontar para outro host nos testes.

  const url = (tipo) => `${base}/api/dados/${encodeURIComponent(tipo)}`;

  // condicional=true: manda If-Match do ETag que já temos; se nada mudou o servidor
  // responde 304 e reusamos o valor em memória, sem rebaixar/re-parsear o arquivo.
  async function ler(tipo, { condicional = true } = {}) {
    // manda também o hash de edição/ADM: alguns tipos (ex.: nome do técnico) só
    // são devolvidos para quem é Adm, e o servidor confere por este cabeçalho.
    const headers = { Accept: "application/json", ...credenciais() };
    if (condicional && etags[tipo]) headers["If-None-Match"] = etags[tipo];
    const r = await fetch(url(tipo), { headers, credentials: "include" });
    if (r.status === 304) return tipo in cache ? cache[tipo] : null;
    if (r.status === 403) throw new ErroNuvem("sem permissão para ver os dados", 403);
    if (!r.ok) throw new ErroNuvem(`falha ao ler ${tipo} (${r.status})`, r.status);
    const etag = r.headers.get("ETag");
    if (etag) etags[tipo] = etag;
    else delete etags[tipo];
    const txt = await r.text();
    const val = txt ? JSON.parse(txt) : null;
    cache[tipo] = val;
    return val;
  }

  // Hash da senha de edição/ADM (o login guarda em localStorage). No modo SEM login
  // Microsoft (Opção B), é o que prova ao servidor que a pessoa pode gravar.
  function credenciais() {
    const h = {};
    try {
      const e = localStorage.getItem("quebra-agenda:edicao");
      const a = localStorage.getItem("quebra-agenda:adm");
      if (e) h["x-edicao"] = e;
      if (a) h["x-adm"] = a;
    } catch (err) {
      /* sem localStorage */
    }
    return h;
  }

  async function gravar(tipo, novos, mesclar, tentativas = 4) {
    for (let i = 0; i < tentativas; i++) {
      // Sem função de mesclar, não precisa (nem pode, p/ tipos só-Adm) ler antes:
      // envia direto e o servidor resolve a juntada quando for o caso.
      const atual = typeof mesclar === "function" ? await ler(tipo, { condicional: false }) : null;
      const junto = typeof mesclar === "function" ? mesclar(atual, novos) : novos;
      const r = await fetch(url(tipo), {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json", "If-Match": etags[tipo] || "*", ...credenciais() },
        body: JSON.stringify(junto == null ? null : junto),
      });
      if (r.ok) {
        const b = await r.json().catch(() => ({}));
        if (b && b.etag) etags[tipo] = b.etag;
        cache[tipo] = junto; // mantém o cache coerente com o ETag novo (p/ um 304 futuro)
        return junto;
      }
      if (r.status === 412) continue; // conflito: alguém gravou antes — relê e tenta de novo
      if (r.status === 403) throw new ErroNuvem("sem permissão para gravar", 403);
      throw new ErroNuvem(`falha ao gravar ${tipo} (${r.status})`, r.status);
    }
    throw new ErroNuvem(`conflito persistente ao gravar ${tipo}`, 409);
  }

  class ErroNuvem extends Error {
    constructor(msg, status) {
      super(msg);
      this.status = status;
    }
  }

  // Para os testes locais: aponta a API para outro endereço.
  function usarBase(b) {
    base = String(b || "");
  }

  return { ler, gravar, usarBase, ErroNuvem };
})();

export { Nuvem };
