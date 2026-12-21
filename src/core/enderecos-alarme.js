// GERADO por scripts/sincronizar-nucleo.mjs a partir do Farol v6.77 (js/enderecos-alarme.js).
// Não edite à mão: mude no Farol e rode o script de novo.
/* eslint-disable */
// @ts-nocheck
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
const ENDERECOS_ALARME = [];

const REGRAS_ALARME = {};

export { ENDERECOS_ALARME, REGRAS_ALARME };
