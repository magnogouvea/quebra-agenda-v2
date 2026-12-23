// Motivo principal das quebras de um grupo do ranking ("Cliente ausente: 15 das 41 quebras").
import type { Atividade } from "../types";

// Os códigos do TOA vêm em MAIÚSCULAS e sem acento (mesma regra do Textos.js do Farol)
const SIGLAS = new Set("GPON HFC MDU NAP TAP DG TV OS ONT CDO VT PON".split(" "));
const ACENTOS: Record<string, string> = {
  nao: "não", area: "área", predio: "prédio", tubulacao: "tubulação", instalacao: "instalação", servico: "serviço", eletrica: "elétrica",
  regiao: "região", residencia: "residência", desistencia: "desistência", divergencia: "divergência", distancia: "distância", informacao: "informação",
  correcao: "correção", politica: "política", necessario: "necessário", adequacao: "adequação", concluida: "concluída", concluido: "concluído",
  interligacao: "interligação", obstruida: "obstruída", solucao: "solução", endereco: "endereço", construcao: "construção", configuracao: "configuração",
  minima: "mínima", contemplara: "contemplará", padrao: "padrão", habilitacao: "habilitação", situacao: "situação", sotao: "sótão", comodo: "cômodo",
  tecnica: "técnica", tecnico: "técnico", mudanca: "mudança", manutencao: "manutenção", reinstalacao: "reinstalação", desconexao: "desconexão",
  modernizacao: "modernização", prioritario: "prioritário",
};

/** "217 - BACKBONE GPON COM PROBLEMA" -> "Backbone GPON com problema" */
export function codigoFrase(cb: unknown): string {
  const cod = String(cb || "").trim();
  if (!cod) return "Sem código de baixa";
  const t = cod
    .replace(/^\d+\s*-?\s*/, "")
    .toLowerCase()
    .replace(/[a-zà-ú]+/g, (p) => (SIGLAS.has(p.toUpperCase()) ? p.toUpperCase() : ACENTOS[p] || p));
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : `Código ${cod}`;
}

// no meio da frase a inicial é minúscula, menos em sigla ("NAP cheia")
const minuscula = (s: string) => (/^[A-Z][A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

export interface Motivo {
  texto: string;
  conta: string;
  dica: string; // códigos originais, com a quantidade
}

/** Motivo mais frequente das quebras; empate de dois mostra os dois, de três ou mais não há principal. */
export function motivoPrincipal(itens: Atividade[]): Motivo | null {
  const quebras = itens.filter((a) => a.quebra);
  if (!quebras.length) return null;
  const cont = new Map<string, number>();
  for (const a of quebras) cont.set(String(a.cb || "").trim(), (cont.get(String(a.cb || "").trim()) || 0) + 1);
  const ord = [...cont].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "pt-BR"));
  const dica = ord.slice(0, 5).map(([c, n]) => `${n} × ${c || "sem código de baixa"}`).join("\n") + (ord.length > 5 ? `\ne mais ${ord.length - 5} códigos` : "");
  const total = quebras.length;
  const n = ord[0][1];
  const empate = ord.filter((x) => x[1] === n);
  if (empate.length > 2) return { texto: "Sem um motivo principal", conta: `${ord.length} códigos em ${total} quebras`, dica };
  if (empate.length === 2) return { texto: empate.map(([c], i) => (i ? minuscula(codigoFrase(c)) : codigoFrase(c))).join(" e "), conta: `${n} de ${total} quebras cada`, dica };
  return { texto: codigoFrase(ord[0][0]), conta: total === 1 ? "1 quebra" : n === total ? `todas as ${total} quebras` : `${n} das ${total} quebras`, dica };
}
