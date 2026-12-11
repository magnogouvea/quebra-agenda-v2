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
export const ENDERECOS_ALARME = [
  ["CENTRO MÉDICO E EMPRESARIAL", "AV ANITA GARIBALDI, 1815 - FEDERACAO"],
  ["PROFISSIONAL CENTER", "AV ANTONIO CARLOS MAGALHAES, 2501 - ITAIGARA"],
  ["GOLDEN PLAZA", "AV ANTONIO CARLOS MAGALHAES, 3213 - BELA VISTA"],
  ["EMPRESARIAL THOMÉ DE SOUZA", "AV ANTONIO CARLOS MAGALHAES, 3244 - CAM ARVORES"],
  ["EMPRESARIAL THOMÉ DE SOUZA", "AV ANTONIO CARLOS MAGALHAES, 3244 - CAMINHO ARVORES"],
  ["SHOPPING ITAIGARA", "AV ANTONIO CARLOS MAGALHAES, 656 - ITAIGARA"],
  ["EMPRESARIAL TORRE DO PARQUE", "AV ANTONIO CARLOS MAGALHAES, 771 - ITAIGARA"],
  ["SHOPPING BROTAS CENTER", "AV D JOAO VI, 1050 - BROTAS"],
  ["SHOPPING BOULEVARD FSA", "AV GOV JOAO DURVAL CARNEIRO, 3665 - S JOAO"],
  ["HANGAR", "AV LUIS V FILHO, 13223 - S CRISTOVAO"],
  ["EMPRESARIAL PARALELA SHOPPING", "AV LUIS V FILHO, 1773 - PATAMARES"],
  ["SHOPPING AMAZONIA", "AV LUIS V FILHO, 1831 - PATAMARES"],
  ["WALL STREET", "AV LUIS V FILHO, 6462 - PARALELA"],
  ["WALL STREET", "AV LUIS V FILHO, 6462 - PATAMARES"],
  ["SHOPPING PARALELA", "AV LUIS V FILHO, 8544 - PARALELA"],
  ["EDF MAG EMPRESARIAL", "AV LUIZ T PONTES, 1904 - PITANGUEIRAS"],
  ["SHOPPING ESTRADA DO COCO", "AV SANTOS DUMONT, 6216 - PORTAO"],
  ["SHOPPING DA BAHIA", "AV TANCREDO NEVES, 148 - CAM ARVORES"],
  ["SHOPPING DA BAHIA", "AV TANCREDO NEVES, 148 - CAMINHO ARVORES"],
  ["CENTRO EMPRESARIAL GARCIA D'ÁVILA", "AV TANCREDO NEVES, 1543 - CAM ARVORES"],
  ["CENTRO EMPRESARIAL GARCIA D'ÁVILA", "AV TANCREDO NEVES, 1543 - CAMINHO ARVORES"],
  ["EDF. SALVADOR TRADE CENTER", "AV TANCREDO NEVES, 1632 - CAM ARVORES"],
  ["EDF. SALVADOR TRADE CENTER", "AV TANCREDO NEVES, 1632 - CAMINHO ARVORES"],
  ["CEO SALVADOR SHOPPING", "AV TANCREDO NEVES, 2539 - CAM ARVORES"],
  ["CEO SALVADOR SHOPPING", "AV TANCREDO NEVES, 2539 - CAMINHO ARVORES"],
  ["SALVADOR SHOPPING", "AV TANCREDO NEVES, 2915 - CAM ARVORES"],
  ["SALVADOR SHOPPING", "AV TANCREDO NEVES, 2915 - CAMINHO ARVORES"],
  ["SALVADOR SHOPPING", "AV TANCREDO NEVES, 3133 - CAM ARVORES"],
  ["SALVADOR SHOPPING", "AV TANCREDO NEVES, 3133 - CAMINHO ARVORES"],
  ["MUNDO PLAZA EMPRESARIAL", "AV TANCREDO NEVES, 620 - CAM ARVORES"],
  ["MUNDO PLAZA EMPRESARIAL", "AV TANCREDO NEVES, 620 - CAMINHO ARVORES"],
  ["FONTE NOVA", "LD DA FONTE DAS PEDRAS, 1 - NAZARE"],
  ["FONTE NOVA", "LD DA FONTE DAS PEDRAS, 99999 - NAZARE"],
  ["CONDOMINIO MONDIAL", "R ALCEU AMOROSO LIMA, 276 - CAM ARVORES"],
  ["CONDOMINIO MONDIAL", "R ALCEU AMOROSO LIMA, 276 - CAMINHO ARVORES"],
  ["AMÉRICA TOWER BUSINESS", "R ALCEU AMOROSO LIMA, 668 - CAM ARVORES"],
  ["AMÉRICA TOWER BUSINESS", "R ALCEU AMOROSO LIMA, 668 - CAMINHO ARVORES"],
  ["TANCREDO NEVES TRADE CENTER", "R ALCEU AMOROSO LIMA, 786 - CAM ARVORES"],
  ["TANCREDO NEVES TRADE CENTER", "R ALCEU AMOROSO LIMA, 786 - CAMINHO ARVORES"],
  ["CIVIL TOWERS", "R ARTHUR A MACHADO, 1225 - COSTA AZUL"],
  ["MARIA QUITÉRIA HOTEL E FLATS", "R CAMPINA GRANDE, 150 - QUEIMADINHA"],
  ["CENTRO COMERCIAL AQUARIUS", "R CLARA NUNES, 387 - AQUARIUS"],
  ["PRIME CENTER BURAQUINHO", "R FRANCISCO DAS MERCES, 43 - BURAQUINHO"],
  ["EDIFÍCIO LIZ EMPRESARIAL", "R FREDERICO SIMOES, 125 - CAM ARVORES"],
  ["EDIFÍCIO LIZ EMPRESARIAL", "R FREDERICO SIMOES, 125 - CAMINHO ARVORES"],
  ["EDF EMPRESARIAL SIMONSEN", "R FREDERICO SIMOES, 85 - CAM ARVORES"],
  ["EDF EMPRESARIAL SIMONSEN", "R FREDERICO SIMOES, 85 - CAMINHO ARVORES"],
  ["SHOPPING CIDADE JARDIM", "R LEONOR CALMON, 256 - CANDEAL"],
  ["HEMISPHERE 360", "R MANOEL ANTONIO GALVAO, 176 - PITUACU"],
  ["SHOPPING PASSEO", "R RUBENS GUELLI, 135 - ITAIGARA"],
  ["SHOPPING SALVADOR NORTE", "ROD BA-526, 305 - JD DAS MARGARIDAS"],
  ["SHOPPING SALVADOR NORTE", "ROD BA-526, 305 - S CRISTOVAO"],
  ["SHOPPING PRAIA SUL", "ROD DOS NAUFRAGOS, 4880 - ARUANA"],
  ["SALVADOR BUSINESS", "AL SALVADOR, 1057 - CAM ARVORES"],
  ["SALVADOR BUSINESS", "AL SALVADOR, 1057 - CAMINHO ARVORES"],
  ["BOULEVARD SHOPPING VCA", "AV OLIVIA FLORES, 2500 - CANDEIAS"],
  ["EMPRESARIAL VILAS TRADE CENTER", "AV LUIZ TARQUINIO PONTES, 2580 - BURAQUINHO"],
  ["SHOPPING CONQUISTA SUL VCA", "AV JURACY MAGALHAES, 3340 - FELICIA"],
  // Estão no Guia de Instalação, mas ainda sem endereço. Para ligar, tire o "//"
  // e troque pelo endereço como vem no TOA ("RUA, NÚMERO - BAIRRO"):
  // ["SHOPPING RIOMAR", "ENDEREÇO AQUI"],
  // ["SHOPPING JARDINS", "ENDEREÇO AQUI"],
  // ["BOULEVARD SIDE EMPRESARIAL", "ENDEREÇO AQUI"],
  // ["SALVADOR PRIME WORK", "ENDEREÇO AQUI"],
];

/**
 * REGRAS DE ACESSO — do "Guia de Instalação · Regional RBS".
 * A chave é o NOME usado em ENDEREÇOS_ALARME acima.
 *
 *  - acesso: lista de { dias, horas }
 *      dias:  "seg-sab", "seg-sex", "ter,qui", "qua"... (dom seg ter qua qui sex sab)
 *      horas: "8-18", "8-11,14-17", "17-24" (após 17h), "0-10" (até 10h), "22-5" (vira a noite)
 *    Se a atividade cair num dia ou horário fora disso, aparece "FORA DA REGRA".
 *  - texto: como a regra aparece na tela.
 *  - os: true = precisa de OS (envio até 24h antes).
 *  - obs: observação do guia.
 *  - variantes: regra diferente conforme o COMPLEMENTO (ex.: lojas × salas).
 *
 * Combinados: "antes da abertura" = até 10h; "horário comercial" = 8h às 18h.
 */
export const REGRAS_ALARME = {
  HANGAR: { texto: "Seg, ter e qui · até 15h", acesso: [{ dias: "seg,ter,qui", horas: "0-15" }], os: false, obs: "Acompanhamento da manutenção; acesso pelas docas" },
  "SHOPPING RIOMAR": { cidade: "Aracaju", texto: "Seg a sex · antes da abertura (até 10h)*", acesso: [{ dias: "seg-sex", horas: "0-10" }], os: true, obs: "Envio até 24h antes; horário especial. *Exceto substituição" },
  "SHOPPING DA BAHIA": { texto: "Seg a sáb · antes da abertura (até 10h)", acesso: [{ dias: "seg-sab", horas: "0-10" }], os: true, obs: "Envio até 24h antes; atendimento em horário especial" },
  "SHOPPING JARDINS": { cidade: "Aracaju", texto: "Seg a sex · antes da abertura (até 10h)", acesso: [{ dias: "seg-sex", horas: "0-10" }], os: true, obs: "Envio até 24h antes; atendimento em horário especial" },
  "SHOPPING SALVADOR NORTE": { texto: "Seg a sáb · 7h às 9h", acesso: [{ dias: "seg-sab", horas: "7-9" }], os: true, obs: "Envio até 24h antes; atendimento em horário especial" },
  "SHOPPING ITAIGARA": { texto: "Seg a sex · antes da abertura (até 10h)", acesso: [{ dias: "seg-sex", horas: "0-10" }], os: true, obs: "Envio até 24h antes; atendimento em horário especial" },
  "WALL STREET": { texto: "Seg a sáb · após 17h", acesso: [{ dias: "seg-sab", horas: "17-24" }], os: false, obs: "" },
  "SHOPPING BROTAS CENTER": { texto: "Seg a sáb · antes da abertura (até 10h)", acesso: [{ dias: "seg-sab", horas: "0-10" }], os: true, obs: "Envio até 24h antes; manutenção; horário especial" },
  "EDF. SALVADOR TRADE CENTER": { texto: "Ter e qui · 9h às 17h", acesso: [{ dias: "ter,qui", horas: "9-17" }], os: false, obs: "" },
  "AMÉRICA TOWER BUSINESS": { texto: "Seg a sex · horário comercial (8h às 18h) · sáb após 14h", acesso: [{ dias: "seg-sex", horas: "8-18" }, { dias: "sab", horas: "14-18" }], os: false, obs: "Sábados somente após 14h" },
  "SHOPPING BOULEVARD FSA": { cidade: "Feira de Santana", texto: "Seg a sáb · antes da abertura (até 10h)", acesso: [{ dias: "seg-sab", horas: "0-10" }], os: true, obs: "Envio até 24h antes; OS com acesso à galeria; horário especial" },
  "BOULEVARD SIDE EMPRESARIAL": { texto: "Somente quartas · horário comercial (8h às 18h)", acesso: [{ dias: "qua", horas: "8-18" }], os: false, obs: "" },
  "EMPRESARIAL THOMÉ DE SOUZA": { texto: "Seg a sáb · a partir de 18h", acesso: [{ dias: "seg-sab", horas: "18-24" }], os: false, obs: "" },
  "EDF EMPRESARIAL SIMONSEN": { texto: "Seg a sex · 8h–11h / 14h–17h · sáb 8h–11h", acesso: [{ dias: "seg-sex", horas: "8-11,14-17" }, { dias: "sab", horas: "8-11" }], os: false, obs: "Sábados somente pela manhã, 8h às 11h" },
  "SHOPPING ESTRADA DO COCO": { cidade: "Lauro de Freitas", texto: "Seg a sáb · antes da abertura (até 10h)", acesso: [{ dias: "seg-sab", horas: "0-10" }], os: true, obs: "Envio até 24h antes; atendimento em horário especial" },
  "MUNDO PLAZA EMPRESARIAL": {
    // salas das torres (padrão) × lojas do térreo (complemento com LJ / LOJA)
    local: "salas das torres",
    texto: "Seg, qua e sex · horário comercial (8h às 18h)",
    acesso: [{ dias: "seg,qua,sex", horas: "8-18" }],
    os: false,
    obs: "",
    variantes: [{ complemento: "LJ|LOJA|LOJAS|TERREO", local: "lojas do térreo", texto: "Seg a sáb · 22h às 5h", acesso: [{ dias: "seg-sab", horas: "22-5" }], os: false, obs: "Atendimento em horário especial" }],
  },
  "CONDOMINIO MONDIAL": { texto: "Seg e qui · até 15h", acesso: [{ dias: "seg,qui", horas: "0-15" }], os: false, obs: "Manutenção com a chave do shaft" },
  "SALVADOR BUSINESS": { texto: "Seg a sáb · horário comercial (8h às 18h)", acesso: [{ dias: "seg-sab", horas: "8-18" }], os: false, obs: "" },
  "CIVIL TOWERS": { texto: "Seg a sáb · a partir de 9h", acesso: [{ dias: "seg-sab", horas: "9-24" }], os: false, obs: "Acompanhamento do técnico do local" },
  "SALVADOR PRIME WORK": { texto: "Seg a sáb · horário comercial (8h às 18h)", acesso: [{ dias: "seg-sab", horas: "8-18" }], os: false, obs: "" },
};
