// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/Acesso.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import { CONFIG } from "./config";
/**
 * Acesso — modo SOMENTE LEITURA x modo EDIÇÃO.
 *
 *  - Por padrão o painel abre em somente leitura: não importa arquivos, não limpa
 *    e não grava nada na pasta compartilhada. Exportar e imprimir continuam livres.
 *  - Quem pode editar digita a senha (CONFIG.edicao.senhaHash = SHA-256 da senha).
 *    O desbloqueio fica lembrado neste navegador até "Sair do modo edição".
 *  - Trocar a senha (gerar outro hash em senha-edicao.html) desbloqueia ninguém:
 *    todos precisam digitar a nova.
 *
 *  - MODO ADM (opcional): CONFIG.adm.senhaHash. O ADM digita a senha dele na mesma
 *    janela e faz tudo o que o editor faz, mais o que é só do ADM (ex.: trocar a
 *    equipe no Backlog direto e validar os pedidos de troca). Sem CONFIG.adm,
 *    não existe ADM e o editor faz tudo, como antes.
 *
 * Atenção: isto evita o uso comum. A proteção de verdade é a permissão do OneDrive:
 * quem só visualiza deve ter acesso de SOMENTE LEITURA à pasta compartilhada.
 */
const Acesso = (function () {
  const CHAVE = "quebra-agenda:edicao";
  const CHAVE_ADM = "quebra-agenda:adm";
  const MAX_TENTATIVAS = 5;
  const ESPERA_MS = 60000;
  let tentativas = 0;
  let bloqueadoAte = 0;

  const exigeSenha = () => !!(CONFIG.edicao && CONFIG.edicao.exigirSenha && CONFIG.edicao.senhaHash);

  /** Existe a senha de ADM no config.js? */
  // aceita o bloco adm fora (CONFIG.adm) ou colado dentro do bloco edicao (CONFIG.edicao.adm)
  const hashAdm = () => String((CONFIG.adm && CONFIG.adm.senhaHash) || (CONFIG.edicao && CONFIG.edicao.adm && CONFIG.edicao.adm.senhaHash) || "").trim().toLowerCase();
  const temAdm = () => /^[0-9a-f]{64}$/.test(hashAdm());

  function ehAdmGuardado() {
    try {
      return temAdm() && localStorage.getItem(CHAVE_ADM) === hashAdm();
    } catch (e: any) {
      return false;
    }
  }

  function podeEditar() {
    if (ehAdmGuardado()) return true;
    if (!exigeSenha()) return true;
    try {
      return localStorage.getItem(CHAVE) === CONFIG.edicao.senhaHash;
    } catch (e: any) {
      return false;
    }
  }

  /** ADM: com a senha de ADM. Sem ADM no config.js, quem edita faz tudo (como antes). */
  function ehAdm() {
    return temAdm() ? ehAdmGuardado() : podeEditar();
  }

  async function hash(texto: any) {
    if (!(window.crypto && crypto.subtle)) throw new Error("Este navegador não permite conferir a senha. Use o Chrome ou o Edge.");
    const dados = new TextEncoder().encode(String(texto));
    const h = await crypto.subtle.digest("SHA-256", dados);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /** Confere a senha. Devolve true se entrou no modo edição. */
  async function desbloquear(senha: any) {
    if (Date.now() < bloqueadoAte) {
      const s = Math.ceil((bloqueadoAte - Date.now()) / 1000);
      throw new Error(`Muitas tentativas. Aguarde ${s} segundos.`);
    }
    const h = await hash(senha);
    const adm = temAdm() && h === hashAdm();
    const ok = adm || (exigeSenha() && h === CONFIG.edicao.senhaHash);
    if (!ok) {
      if (++tentativas >= MAX_TENTATIVAS) {
        tentativas = 0;
        bloqueadoAte = Date.now() + ESPERA_MS;
      }
      return false;
    }
    tentativas = 0;
    if (adm) localStorage.setItem(CHAVE_ADM, hashAdm());
    else localStorage.removeItem(CHAVE_ADM);
    if (exigeSenha()) localStorage.setItem(CHAVE, CONFIG.edicao.senhaHash);
    document.dispatchEvent(new CustomEvent("acesso:mudou"));
    return true;
  }

  function sair() {
    localStorage.removeItem(CHAVE);
    localStorage.removeItem(CHAVE_ADM);
    document.dispatchEvent(new CustomEvent("acesso:mudou"));
  }

  return { podeEditar, ehAdm, temAdm, exigeSenha, desbloquear, sair, hash };
})();

export { Acesso };
