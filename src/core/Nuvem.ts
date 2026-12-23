// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/Nuvem.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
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
 *
 * Volume (a API fica em outro continente e as bases somam ~30 MB): quando o navegador sabe
 * compactar (CompressionStream), os dados vão e voltam em gzip (~6x menor). Antes de gravar,
 * só rebaixa a base se ela mudou desde a última leitura (ETag); senão usa a que já tem.
 */
const Nuvem = (() => {

  const etags: Dicionario = Object.create(null);
  const cache: Dicionario = Object.create(null); // último valor lido por tipo (reusado quando o servidor responde 304)
  let base = ""; // "" = mesma origem (/api). Dá para apontar para outro host nos testes.

  const url = (tipo: any) => `${base}/api/dados/${encodeURIComponent(tipo)}`;
  const sabeGzip = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

  async function descompactar(resp: Response) {
    return new Response(resp.body!.pipeThrough(new DecompressionStream("gzip"))).text();
  }
  async function compactar(texto: BlobPart) {
    return new Response(new Blob([texto]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  }

  // condicional=true: manda If-Match do ETag que já temos; se nada mudou o servidor
  // responde 304 e reusamos o valor em memória, sem rebaixar/re-parsear o arquivo.
  async function ler(tipo: string, { condicional = true }: Dicionario = {}) {
    // manda também o hash de edição/ADM: alguns tipos (ex.: nome do técnico) só
    // são devolvidos para quem é Adm, e o servidor confere por este cabeçalho.
    const headers: Dicionario = { Accept: "application/json", ...credenciais() };
    if (sabeGzip()) headers["x-aceita"] = "gzip";
    if (condicional && etags[tipo] && tipo in cache) headers["If-None-Match"] = etags[tipo];
    const r = await fetch(url(tipo), { headers, credentials: "include" });
    if (r.status === 304) return tipo in cache ? cache[tipo] : null;
    if (r.status === 403) throw new ErroNuvem("sem permissão para ver os dados", 403);
    if (!r.ok) throw new ErroNuvem(`falha ao ler ${tipo} (${r.status})`, r.status);
    const etag = r.headers.get("ETag");
    const txt = /gzip/i.test(r.headers.get("x-compactado") || "") ? await descompactar(r) : await r.text();
    const val = txt ? JSON.parse(txt) : null;
    // ETag e valor andam juntos: um 304 depois devolve exatamente este valor
    cache[tipo] = val;
    if (etag) etags[tipo] = etag;
    else delete etags[tipo];
    return val;
  }

  // Hash da senha de edição/ADM (o login guarda em localStorage). No modo SEM login
  // Microsoft (Opção B), é o que prova ao servidor que a pessoa pode gravar.
  function credenciais() {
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

  async function gravar(tipo: any, novos: any, mesclar?: ((atual: any, novos: any) => any) | null, tentativas = 4) {
    for (let i = 0; i < tentativas; i++) {
      // Sem função de mesclar, não precisa (nem pode, p/ tipos só-Adm) ler antes:
      // envia direto e o servidor resolve a juntada quando for o caso.
      // Só rebaixa se mudou desde a nossa última leitura (304 = usa a que já temos).
      const atual = typeof mesclar === "function" ? await ler(tipo) : null;
      const junto = typeof mesclar === "function" ? mesclar(atual, novos) : novos;
      const texto = JSON.stringify(junto == null ? null : junto);
      const headers: Dicionario = { "If-Match": etags[tipo] || "*", ...credenciais() };
      let body: string | ArrayBuffer = texto;
      if (sabeGzip()) {
        body = await compactar(texto);
        headers["Content-Type"] = "application/octet-stream";
        headers["x-compactado"] = "gzip";
      } else headers["Content-Type"] = "application/json";
      const r = await fetch(url(tipo), { method: "PUT", credentials: "include", headers, body });
      if (r.ok) {
        const b = await r.json().catch(() => ({}));
        if (b && b.etag) etags[tipo] = b.etag;
        cache[tipo] = junto; // mantém o cache coerente com o ETag novo (p/ um 304 futuro)
        return junto;
      }
      if (r.status === 412) continue; // conflito: alguém gravou antes — relê e tenta de novo
      if (r.status === 403) throw new ErroNuvem("sem permissão para gravar", 403);
      if (r.status === 413) throw new ErroNuvem(`${tipo} ficou grande demais para a nuvem`, 413);
      throw new ErroNuvem(`falha ao gravar ${tipo} (${r.status})`, r.status);
    }
    throw new ErroNuvem(`conflito persistente ao gravar ${tipo}`, 409);
  }

  class ErroNuvem extends Error {
    status: number;
    constructor(msg: any, status: number) {
      super(msg);
      this.status = status;
    }
  }

  // Para os testes locais: aponta a API para outro endereço.
  function usarBase(b: any) {
    base = String(b || "");
  }

  return { ler, gravar, usarBase, ErroNuvem };
})();

export { Nuvem };
