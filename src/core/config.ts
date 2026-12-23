// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/config.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
/**
 * config.js — REGRAS DO PAINEL (edite aqui, sem mexer no resto do código)
 *
 * Tudo o que o painel considera "quebra", os filtros de cada segmento,
 * as faixas de cor e os subclusters ficam neste arquivo.
 */
const BASE = {
  // ---------- QUEM PODE EDITAR ----------
  // Sem a senha, o painel fica em SOMENTE LEITURA (não importa, não limpa e não grava
  // na pasta compartilhada). senhaHash = SHA-256 da senha: para trocar, abra
  // senha-edicao.html, digite a senha nova e cole aqui o código que aparecer.
  // exigirSenha: false libera a edição para todos.
  edicao: {
    exigirSenha: true,
    senhaHash: "",
    adm: {
      senhaHash: "",
    },
  },

  // Regional do painel principal (cartões, ranking, visitas, técnicos...)
  regiao: "RBS",
  ufs: ["BA", "SE"],

  // ---------- REGIONAIS (planilha basetoa_diario: UF -> REG) ----------
  // O painel guarda as atividades de TODAS estas UFs, para a aba "Regionais".
  // A ordem aqui é a ordem em que aparecem no gráfico e na tabela.
  regionais: {
    RSC: { nome: "RSC", ufs: [] }, // SP capital (ver regionalSP abaixo)
    RSI: { nome: "RSI", ufs: [] }, // SP demais cidades
    RRE: { nome: "RRE", ufs: ["ES", "RJ"] },
    RMG: { nome: "RMG", ufs: ["MG"] },
    RPS: { nome: "RPS", ufs: ["PR", "SC"] },
    RRS: { nome: "RRS", ufs: ["RS"] },
    RCO: { nome: "RCO", ufs: ["DF", "GO", "MS", "MT"] },
    RBS: { nome: "RBS", ufs: ["BA", "SE"] },
    RNE: { nome: "RNE", ufs: ["AL", "CE", "PB", "PE", "PI", "RN"] },
    RNO: { nome: "RNO", ufs: ["AC", "AM", "AP", "RO", "RR", "TO", "MA", "PA"] },
  },
  // SP se divide pela cidade: a capital é RSC, as demais cidades são RSI
  regionalSP: { uf: "SP", capital: "RSC", cidadesCapital: ["SAO PAULO"], demais: "RSI" },
  // Regionais com menos atividades que isto (no segmento) ficam fora da comparação:
  // são atividades soltas de regionais que vêm em outra exportação do TOA.
  minimoAtividadesRegional: 20,

  // ---------- QUEBRA ----------
  // Quebra = atividade com "Status da Atividade" concluído
  //          E "Status da O.S 1" = Não Executada.
  // QB% = quebras ÷ concluídas.
  statusConcluido: ["concluído"],
  // Conectados = concluídas SEM quebra (cartão próprio, verde claro)
  statusOsQuebra: ["Não Executada"],

  // Cancelada conta como QUEBRA (e também entra no total de concluídas, ou seja,
  // no denominador do QB%, então o QB% continua <= 100%). Exceção: segmentos com
  // "canceladaForaDaQuebra: true" (ex.: VT) não contam cancelada como quebra.
  // Coloque false para voltar a ignorar as canceladas (como era antes da v6.48).
  statusCancelado: ["cancelado"], // quais "Status da Atividade" são cancelamento
  canceladaContaComoQuebra: true,

  // Atividade com "Cód de Baixa 1" preenchido conta como CONCLUÍDA, mesmo que o
  // status no TOA ainda não seja "concluído" (o técnico já baixou a atividade).
  // Coloque false para voltar a usar só o status do TOA.
  concluirComCodigoBaixa: true,

  // Quando uma atividade é suspensa, o TOA cria uma NOVA atividade para a mesma O.S
  // e a linha antiga continua no arquivo como "suspenso". Com true, a linha suspensa
  // sai da conta quando a mesma O.S ("Número da O.S 1") tem outra atividade.
  ignorarSuspensaReaberta: true,

  // REVERSÃO: a visita teve QUEBRA e voltou mais tarde no dia (mesmo contrato e mesmo
  // tipo de O.S, com a mesma O.S ou uma nova) e a volta foi EXECUTADA.
  //  - volta ainda aberta ou cancelada: não é reversão (a quebra mostra "VOLTOU")
  //  - a quebra continua contando no QB%
  //  - a atividade que voltou NÃO soma no total, em nenhum caso (o contador fica o mesmo)
  contarReversoes: true,

  // Faixas de cor do QB% (iguais ao BI). "ate" = limite superior da faixa, em %.
  faixas: [
    { ate: 20, chave: "ok", rotulo: "OK", legenda: "OK ≤ 20%", cor: "#10b981" },
    { ate: 25, chave: "atencao", rotulo: "ATENÇÃO", legenda: "Atenção 20–25%", cor: "#3b82f6" },
    { ate: 27, chave: "alerta", rotulo: "ALERTA", legenda: "Alerta 25–27%", cor: "#f59e0b" },
    { ate: Infinity, chave: "critico", rotulo: "CRÍTICO", legenda: "Crítico > 27%", cor: "#ef4444" },
  ],

  // ---------- SEGMENTOS (as abas do topo) ----------
  // Cada segmento filtra a base antes de tudo. Campo vazio ([] ou ausente) = não filtra.
  //   segmentacao: valores da coluna "Segmentação" ("" = vazio)
  //   tiposOS:     códigos do começo das colunas "Tipo O.S" (ex.: 1 = "1 - ADESAO - ...")
  //   qualquerTipoOS: true procura o código nas tarefas 1 a 10; sem isso, usa apenas "Tipo O.S 1"
  //   tiposAtividade: valores da coluna "Tipo de Atividade" (a 2ª, com Instalacao, Visita...)
  //   capacidade:  valores da coluna "Categorias da Capacidade"
  segmentos: [
    {
      id: "PME",
      rotulo: "PME",
      icone: "fa-briefcase",
      segmentacao: ["PME", "PURPLE PME PF"],
      tiposOS: [1, 51, 516, 510, 43],
      capacidade: ["Classe 1", "Classe 1, Classe 1 (PME)", "Classe 1 (PME), Classe 1"],
    },
    {
      id: "CONSUMO",
      rotulo: "Consumo",
      icone: "fa-house",
      segmentacao: ["", "PURPLE", "PURPLE INTERNET", "SEM SEGMENTO", "BSOD"],
      tiposOS: [1, 51, 516, 510, 43],
      capacidade: ["Classe 1", "Classe 1, Classe 1 (PME)", "Classe 1 (PME), Classe 1"],
    },
    {
      id: "MIGRACAO",
      rotulo: "Migração",
      icone: "fa-right-left",
      tiposOS: [191, 24],
      tiposAtividade: ["INST GPON - INST CABO", "Mudanca de Pacote"],
      habilidadeContem: ["PON"], // coluna Z "Habilidade de Trabalho" precisa ter PON
    },
    {
      id: "VT",
      rotulo: "VT",
      icone: "fa-screwdriver-wrench",
      tiposAtividade: ["Visita Tecnica", "VT Cump Especial"],
      canceladaForaDaQuebra: true, // VT: cancelada NÃO conta como quebra
    },
    {
      id: "BL",
      rotulo: "BL",
      icone: "fa-wifi",
      tiposOS: [43, 44],
      qualquerTipoOS: true,
    },
    {
      // ME: recorta pela coluna "Tipo de Atividade". Só MUDANÇA DE ENDEREÇO.
      // Casa por texto normalizado (sem acento/caixa), então não depende de como vem escrito.
      id: "ME",
      rotulo: "ME",
      icone: "fa-truck-ramp-box",
      tiposAtividadeNorm: ["MUDANCA DE ENDERECO"],
    },
    {
      // RC: Retorno de Credenciada, pela coluna "Tipo de Atividade".
      // Casa por texto normalizado (sem acento/caixa).
      id: "RC",
      rotulo: "RC",
      icone: "fa-rotate-left",
      tiposAtividadeNorm: ["RETORNO CREDENCIADA"],
    },
    {
      id: "TODOS",
      rotulo: "Todas",
      icone: "fa-layer-group",
    },
  ],
  segmentoInicial: "PME",

  // ---------- SUBCLUSTERS (planilha Gestores.xlsx; nomes dos gestores retirados por LGPD) ----------
  // Cidade (como vem no TOA, em maiúsculas e sem acento) -> subcluster.
  // Cidade nova no TOA que não estiver aqui aparece como "(sem subcluster)".
  subclusterPorCidade: {
    SALVADOR: "SUBCLUSTER SALVADOR",
    "LAURO DE FREITAS": "SUBCLUSTER METROPOLITANA",
    CAMACARI: "SUBCLUSTER METROPOLITANA",
    "MATA DE SAO JOAO": "SUBCLUSTER METROPOLITANA",
    "VITORIA DA CONQUISTA": "SUBCLUSTER SUDOESTE",
    BARREIRAS: "SUBCLUSTER SUDOESTE",
    JEQUIE: "SUBCLUSTER SUDOESTE",
    "LUIS EDUARDO MAGALHAES": "SUBCLUSTER SUDOESTE",
    JUAZEIRO: "SUBCLUSTER JUAZEIRO",
    "FEIRA DE SANTANA": "SUBCLUSTER NORTE",
    ALAGOINHAS: "SUBCLUSTER NORTE",
    "PAULO AFONSO": "SUBCLUSTER NORTE",
    ILHEUS: "SUBCLUSTER SUL",
    ITABUNA: "SUBCLUSTER SUL",
    "PORTO SEGURO": "SUBCLUSTER EXTREMO SUL",
    EUNAPOLIS: "SUBCLUSTER EXTREMO SUL",
    "TEIXEIRA DE FREITAS": "SUBCLUSTER EXTREMO SUL",
    ARACAJU: "SUBCLUSTER ARACAJU",
  },

  // ---------- BASE DE PARCEIROS (PROCV pelo contrato) ----------
  // Planilha "AGENDA D-0 UNIDADE CLARO EMPRESAS", aba Base. O painel liga
  // NR_CONTRATO ao Contrato do TOA e traz o parceiro e o subgrupo.
  // Se o cabeçalho mudar de nome, vale a letra da coluna ("coluna").
  baseParceiros: {
    aba: "Base",
    chave: { cabecalho: "NR_CONTRATO", coluna: "C" },
    campos: {
      parceiro: { cabecalho: "NM_PARCEIRO", coluna: "E", rotulo: "Parceiro" },
      subgrupo: { cabecalho: "NM_CANAL_VENDA_SUBGRUPO", coluna: "H", rotulo: "Subgrupo" },
    },
    // Cada agenda importada SOMA à base (o mais recente vale). Contratos que não
    // aparecem em nenhuma agenda há mais que isto são descartados.
    manterDias: 60,
  },

  // ---------- PÁGINA PRODUÇÃO RBS ----------
  // Quadro inspirado na planilha operacional "PRODUÇÃO RBS". A página usa as mesmas
  // regras de conclusão, quebra, reabertura e reversão do Painel; só a apresentação
  // é própria. As colunas SAL, ALH, BES etc. são cidades e vêm do prefixo de
  // "Recurso Pai": SAL-ESTRATEGIC entra em SAL. Só cidades presentes aparecem.
  producao: {
    segmentoInicial: "PME+CONSUMO",
    regional: "RBS",
    ufBahia: "BA",
    ufSergipe: "SE",
    cidadesCapital: ["SALVADOR"],
    rotuloCapital: "SAL",
    rotuloSergipe: "AJU",
    campoRecursoPai: "un",
    // Prefixos reconhecidos como BA INT. A lista define grupo e ordem, não cria
    // colunas zeradas. Prefixo RBS fora deste mapa aparece separado e gera aviso.
    cidadesInteriorOrdem: ["ALH", "BES", "CAR", "EUS", "FSA", "ILH", "ITB", "JEE", "JUO", "LFR", "MJO", "MIOO", "PAF", "PGU", "TAF", "VCA"],

    // % Produtividade = Previsão ÷ Rota. Verde >= 80; amarelo 64–79,99; vermelho < 64.
    produtividade: { verdeAPartir: 80, amareloAPartir: 64 },

    // Todas as linhas usam o campo "canal" trazido pela base de parceiros. Um valor
    // novo encontrado nos dados é acrescentado automaticamente ao fim do quadro.
    canais: [
      { rotulo: "Agente Autorizado", grupo: "indireto" },
      { rotulo: "Canais Exclusivo Empresas", grupo: "indireto" },
      { rotulo: "Lojas Próprias", valores: ["Lojas Próprias", "Lojas Proprias"], grupo: "indireto" },
      { rotulo: "Porta Porta Indireto", grupo: "indireto" },
      { rotulo: "Porta Porta Exclusivo", grupo: "indireto" },
      { rotulo: "Varejo", grupo: "indireto" },
      { rotulo: "Outros", grupo: "indireto" },
      { rotulo: "Não informado", valores: ["Não informado", ""], grupo: "indireto" },
      { rotulo: "Ativo", grupo: "direto" },
      { rotulo: "Canais Eletrônicos", valores: ["Canais Eletrônicos", "Canais Eletronicos"], grupo: "direto" },
      { rotulo: "DAC", grupo: "direto" },
      { rotulo: "Receptivo", grupo: "direto" },
    ],

    // Exceções à classificação central de js/codigos-tecnicos.js. A regra principal
    // agrupa COMERCIAL/CANCELAMENTO como Comercial e MDU/IMPLANTACAO/REDES/
    // INSTALACAO como Área Técnica. Código não abrangido continua em Outros.
    // O 106 não consta na tabela central, mas já foi confirmado como Comercial.
    responsabilidadePorCodigo: {
      106: "comercial",
    },
  },

  // ---------- VISITAS ----------
  // Status que aparecem marcados no quadro "Visitas por cidade / U.N / contrato"
  statusVisitasPadrao: ["pendente", "iniciado", "em rota"],

  // ---------- REVISITAS e CONTRATO ----------
  // Só o que for diferente do padrão (veja Visitas.conf em js/services/Visitas.js):
  // dias guardados, prazos, mínimo de visitas por técnico e tipos de atividade ignorados.
  revisitas: {},

  // ---------- TÉCNICOS ----------
  // Para entrar no "Top 10 melhores técnicos" é preciso ter pelo menos isto de concluídas
  minimoConcluidasRanking: 2,

  // ---------- NUVEM (modo online, Azure) ----------
  // De quantos em quantos segundos o painel relê os dados online (um importa, todos veem)
  intervaloNuvemSegundos: 25,

  // ---------- PASTA COMPARTILHADA ----------
  intervaloPastaSegundos: 30,
  // Arquivos do TOA na pasta gerados há mais que isto são ignorados (gente que saiu, cópias velhas)
  pastaIgnorarDias: 30,
  // Na janela da pasta, marca como "desatualizado" quem está mais que isto atrás do arquivo mais novo
  pastaAvisoDias: 2,

  // ---------- HISTÓRICO ----------
  // Quantos dias de resumo diário guardar (evolução do QB%, hoje × dia anterior, técnicos)
  historicoDias: 60,
};

/**
 * Campos OPCIONAIS que as regras consultam mas que o config.js do Farol nem sempre traz
 * (sem eles, valem os padrões de cada regra).
 */
export interface ConfigOpcional {
  adm?: { senhaHash: string };
  bruto?: { maxUploadMB?: number };
  backlog?: Record<string, any>;
  reincidentes?: Record<string, any>;
  codigosReversao?: (string | number)[];
  quebraSemJanelaForaDaConta?: boolean;
  semJanelaForaDaConta?: boolean;
}
export type Config = typeof BASE & ConfigOpcional;
const CONFIG: Config = BASE;

export { CONFIG };
