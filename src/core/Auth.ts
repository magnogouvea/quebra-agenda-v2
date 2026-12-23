// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/Auth.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
/**
 * Auth — login Microsoft (Entra ID) do Static Web Apps e o papel da pessoa.
 * Lê /.auth/me (que o Static Web Apps fornece depois do login) e diz se a pessoa
 * é Visualizador, Editor ou ADM.
 *
 *  Auth.carregar()   -> lê quem está logado e os papéis (chame uma vez ao abrir)
 *  Auth.logado()     -> true se há alguém logado
 *  Auth.papel()      -> "adm" | "editor" | "visualizador" | "visitante"
 *  Auth.podeEditar() -> editor ou adm
 *  Auth.ehAdm()      -> adm
 *  Auth.entrar()/sair() -> login/logout Microsoft
 */
const Auth = (() => {

  let info: { logado: boolean; nome: string; papeis: string[]; papel: string; semAuth?: boolean } = { logado: false, nome: "", papeis: [], papel: "visitante" };
  let carregado = false;

  async function carregar() {
    try {
      const r = await fetch("/.auth/me", { headers: { Accept: "application/json" }, credentials: "include" });
      const j = await r.json();
      const p = j && j.clientPrincipal;
      if (p) {
        const papeis = (p.userRoles || []).map((x: any) => String(x).toLowerCase());
        info = {
          logado: true,
          nome: p.userDetails || "",
          papeis,
          papel: papeis.includes("adm") ? "adm" : papeis.includes("editor") ? "editor" : "visualizador",
        };
      } else {
        info = { logado: false, nome: "", papeis: [], papel: "visitante" };
      }
    } catch (e: any) {
      // /.auth/me indisponível (ex.: rodando fora do Static Web Apps): fica como visitante
      info = { logado: false, nome: "", papeis: [], papel: "visitante", semAuth: true };
    }
    carregado = true;
    document.dispatchEvent(new CustomEvent("auth:pronto"));
    return info;
  }

  const atual = () => info;
  const prontos = () => carregado;
  const logado = () => info.logado;
  const papel = () => info.papel;
  const podeEditar = () => info.papel === "editor" || info.papel === "adm";
  const ehAdm = () => info.papel === "adm";
  const nome = () => info.nome || "";
  // true quando o app está rodando no Static Web Apps com login (não em file:// / sem auth)
  const comLogin = () => !info.semAuth;

  function entrar() {
    const volta = encodeURIComponent(location.pathname + location.search);
    location.href = `/.auth/login/aad?post_login_redirect_uri=${volta}`;
  }
  function sair() {
    location.href = "/.auth/logout?post_logout_redirect_uri=/";
  }

  return { carregar, atual, prontos, logado, papel, podeEditar, ehAdm, nome, comLogin, entrar, sair };
})();

export { Auth };
