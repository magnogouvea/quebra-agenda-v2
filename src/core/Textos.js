// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v6.87 (js/components/Textos.js).
// Não edite à mão: mude no Farol e rode o script de novo.
/* eslint-disable */
// @ts-nocheck
/**
 * Textos — os textos do TOA vêm em MAIÚSCULAS e sem acento. Nas filas e listas eles
 * aparecem como frase; o texto original continua nas dicas e no Excel.
 */
const SIGLAS = new Set("GPON HFC MDU NAP TAP DG TV OS ONT CDO VT PON".split(" "));
const ACENTOS = {
  nao: "não", area: "área", predio: "prédio", tubulacao: "tubulação", instalacao: "instalação", servico: "serviço", eletrica: "elétrica",
  regiao: "região", residencia: "residência", desistencia: "desistência", divergencia: "divergência", distancia: "distância", informacao: "informação",
  correcao: "correção", politica: "política", necessario: "necessário", adequacao: "adequação", concluida: "concluída", concluido: "concluído",
  interligacao: "interligação", obstruida: "obstruída", solucao: "solução", endereco: "endereço", construcao: "construção", configuracao: "configuração",
  minima: "mínima", contemplara: "contemplará", padrao: "padrão", habilitacao: "habilitação", situacao: "situação", sotao: "sótão", comodo: "cômodo",
  tecnica: "técnica", tecnico: "técnico", mudanca: "mudança", manutencao: "manutenção", reinstalacao: "reinstalação", desconexao: "desconexão",
  modernizacao: "modernização", prioritario: "prioritário",
};
function frase(texto) {
  const t = String(texto || "").toLowerCase().replace(/[a-zà-ú]+/g, (p) => (SIGLAS.has(p.toUpperCase()) ? p.toUpperCase() : ACENTOS[p] || p));
  return t.charAt(0).toUpperCase() + t.slice(1);
}
// "RUA DAS FLORES, 12" -> "Rua das Flores, 12"
function titulo(texto) {
  return String(texto || "").toLowerCase().replace(/[a-zà-ú]+/g, (p, i) => (i && /^(d[aeo]s?|e|em)$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)));
}
// "217 - BACKBONE GPON COM PROBLEMA" -> "Backbone GPON com problema"
function codigoFrase(cb) {
  return frase(String(cb || "").replace(/^\s*\d+\s*-?\s*/, "")) || (cb ? `Código ${cb}` : "");
}

export { SIGLAS, ACENTOS, frase, titulo, codigoFrase };
