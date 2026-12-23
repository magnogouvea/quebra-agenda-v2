// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/enderecos-alarme.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
/**
 * ENDEREÇOS DE ALARME — shoppings, empresariais e prédios que precisam de atenção.
 *
 * Toda atividade do TOA nesses endereços aparece no Painel com o selo ALARME e entra
 * no aviso "Endereços de alarme" (e no Backlog).
 *
 *  - Uma linha por endereço: ["NOME DO EMPRESARIAL", "RUA, NÚMERO - BAIRRO"].
 *  - A comparação usa só a RUA e o NÚMERO (antes do " - "): o bairro, os acentos e a
 *    pontuação não importam ("CAM ARVORES" e "CAMINHO ARVORES" dão no mesmo).
 *  - Para incluir um endereço, copie uma linha e troque; para tirar, apague a linha.
 *  - As REGRAS DE ACESSO (Guia de Instalação) ficam em REGRAS_ALARME, mais abaixo.
 */
// v2 (repositório público): a lista de endereços de alarme e as regras de acesso
// são dados internos e ficam SÓ no Farol. Aqui elas vêm vazias.
const ENDERECOS_ALARME: [string, string][] = [];

const REGRAS_ALARME: Dicionario = {};

export { ENDERECOS_ALARME, REGRAS_ALARME };
