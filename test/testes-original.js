/**
 * Testes das regras do painel (abrir testes.html no navegador).
 * Usa atividades de exemplo, sem precisar do arquivo do TOA.
 * Também roda fora do navegador (o resultado fica em window.resultadoTestes).
 */
"use strict";

(function () {
  const resultados = [];
  function teste(nome, fn) {
    try {
      fn();
      resultados.push({ nome, ok: true });
    } catch (e) {
      resultados.push({ nome, ok: false, erro: e.message });
    }
  }
  // testes que esperam (gravação na pasta...): o resultado sai quando todos terminarem
  const pendentes = [];
  function testeAsync(nome, fn) {
    const i = resultados.push({ nome, ok: false, erro: "não terminou" }) - 1;
    pendentes.push(
      Promise.resolve()
        .then(fn)
        .then(
          () => (resultados[i] = { nome, ok: true }),
          (e) => (resultados[i] = { nome, ok: false, erro: e.message }),
        ),
    );
  }
  function igual(obtido, esperado, msg = "") {
    const a = JSON.stringify(obtido);
    const b = JSON.stringify(esperado);
    if (a !== b) throw new Error(`${msg} esperado ${b}, veio ${a}`);
  }

  // Monta um "retrato" como o do TOA a partir de objetos simples
  const COLS = ToaLeitor.COLUNAS.map((c) => c.k);
  function retratoDe(atividades, dataRef = "09/11/26") {
    return {
      formato: ToaLeitor.FORMATO,
      versao: 1,
      arquivo: { nome: "teste.xlsx", tamanho: 0, modificadoEm: Date.UTC(2026, 10, 9, 17) },
      importadoEm: Date.UTC(2026, 10, 9, 18),
      importadoPor: null,
      regiao: "RBS",
      ufs: ["BA"],
      dataRef,
      totalArquivo: atividades.length,
      foraDaRegiao: 0,
      colunas: COLS,
      linhas: atividades.map((a) => COLS.map((k) => a[k] ?? "")),
      avisos: [],
    };
  }
  const base = {
    id: "1", login: "Z1", data: "09/11/26", st: "concluído", end: "R A, 1 - CENTRO", compl: "", cid: "SALVADOR", uf: "BA",
    janela: "08 - 12", janelaHora: "08:00 - 09:00", ini: "08:10", fim: "08:50", ativ: "Instalacao", ctr: "100", cap: "Classe 1",
    seg: "PME", node: "N1", un: "SAL-X", os: "9001", tos: "1 - ADESAO - INSTALACAO DE ASSINATURA", stos: "Executada",
    cb: "409 - SERVICO CONCLUIDO", ntar: "1", critico: "não",
  };
  const atv = (extra) => ({ ...base, ...extra });
  const expandir = (lista) => {
    const todas = QuebraService.expandir(retratoDe(lista), CONFIG, null);
    QuebraService.marcarSuspensasReabertas(todas);
    QuebraService.marcarReversoes(todas);
    return todas;
  };

  // ---------- Regras de quebra ----------
  teste("Concluída com O.S Executada = conectado (não é quebra)", () => {
    const [a] = expandir([atv({})]);
    igual([a.concl, a.quebra], [true, false]);
  });
  teste("Concluída com O.S Não Executada = quebra", () => {
    const [a] = expandir([atv({ stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" })]);
    igual([a.concl, a.quebra], [true, true]);
  });
  teste("Com código de baixa conta como concluída, mesmo 'iniciado' no TOA", () => {
    const [a] = expandir([atv({ st: "iniciado" })]);
    igual([a.concl, a.st, a.stToa, a.concluidoPeloCodigo], [true, "concluído", "iniciado", true]);
  });
  teste("Pendente sem código de baixa não é concluída", () => {
    const [a] = expandir([atv({ st: "pendente", cb: "", stos: "" })]);
    igual([a.concl, a.quebra], [false, false]);
  });
  teste("QB% = quebras ÷ concluídas", () => {
    const l = expandir([atv({ id: "1", os: "1" }), atv({ id: "2", os: "2", stos: "Não Executada", cb: "106" }), atv({ id: "3", os: "3" }), atv({ id: "4", os: "4", st: "pendente", cb: "", stos: "" })]);
    const m = QuebraService.metricas(l.filter((a) => !a.repetida));
    igual([m.total, m.concl, m.quebras, Math.round(m.qb * 100) / 100], [4, 3, 1, 33.33]);
  });
  teste("Faixas: 20% OK, 20,01% Atenção, 25% Atenção, 27% Alerta, 27,01% Crítico", () => {
    igual([20, 20.01, 25, 27, 27.01].map((v) => QuebraService.faixa(v).chave), ["ok", "atencao", "atencao", "alerta", "critico"]);
  });

  // ---------- Repetições ----------
  teste("Suspensa que voltou (mesma O.S) não conta: total fica 1", () => {
    const l = expandir([atv({ id: "1", st: "suspenso", cb: "", stos: "", ini: "08:00" }), atv({ id: "2", st: "pendente", cb: "", stos: "", ini: "13:00" })]);
    igual(l.filter((a) => !a.repetida).map((a) => a.id), ["2"]);
  });
  teste("Suspensa sozinha continua contando como suspensa", () => {
    const l = expandir([atv({ id: "1", st: "suspenso", cb: "", stos: "" })]);
    igual(l.filter((a) => !a.repetida).length, 1);
  });
  const quebraManha = { id: "1", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE", ini: "08:10" };
  const so = (l) => l.filter((a) => !a.repetida);
  teste("Volta CONECTADA com 409 = reversão; a quebra sai da conta; total fica 1", () => {
    const v = so(expandir([atv(quebraManha), atv({ id: "2", ini: "14:30", janela: "15 - 18" })]));
    igual([v.length, v[0].id, v[0].concl, v[0].quebra, v[0].revertida, v[0].quebraAntes.id], [1, "2", true, false, true, "1"]);
  });
  teste("Volta PENDENTE: a quebra sai da conta, fica pendente, NÃO é concluída nem reversão", () => {
    const v = so(expandir([atv(quebraManha), atv({ id: "2", st: "pendente", cb: "", stos: "", ini: "", janela: "15 - 18", janelaHora: "15:45 - 17:00" })]));
    igual([v.length, v[0].id, v[0].st, v[0].concl, !!v[0].quebra, !!v[0].revertida], [1, "2", "pendente", false, false, false]);
  });
  teste("Volta EM ROTA: conta como em rota, não é reversão ainda", () => {
    const v = so(expandir([atv(quebraManha), atv({ id: "2", st: "em rota", cb: "", stos: "", ini: "14:30" })]));
    igual([v.length, v[0].st, !!v[0].revertida, v[0].quebraAntes.id], [1, "em rota", false, "1"]);
  });
  teste("Volta conectada com OUTRO código (não 409) não é reversão", () => {
    const v = so(expandir([atv(quebraManha), atv({ id: "2", ini: "14:30", cb: "430 - EQUIPAMENTO RETIRADO" })]));
    igual([v.length, v[0].concl, !!v[0].revertida], [1, true, false]);
  });
  teste("Volta com QUEBRA de novo: conta 1 quebra só (a da volta)", () => {
    const v = so(expandir([atv(quebraManha), atv({ id: "2", ini: "14:30", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" })]));
    igual([v.length, v[0].id, v[0].quebra, !!v[0].revertida], [1, "2", true, false]);
  });
  teste("Volta CANCELADA: a quebra continua valendo", () => {
    const v = so(expandir([atv(quebraManha), atv({ id: "2", st: "cancelado", cb: "", stos: "", ini: "", janela: "14 - 17", janelaHora: "" })]));
    igual([v.length, v[0].id, v[0].quebra, !!v[0].revertida, v[0].voltou.id], [1, "1", true, false, "2"]);
  });
  teste("Volta com O.S NOVA (mesmo contrato e mesmo tipo de O.S) também vale", () => {
    const v = so(expandir([atv(quebraManha), atv({ id: "2", os: "9999", ini: "15:20" })]));
    igual([v.length, v[0].id, v[0].revertida], [1, "2", true]);
  });
  teste("Serviço DIFERENTE do mesmo contrato não é volta", () => {
    const l = expandir([atv(quebraManha), atv({ id: "2", os: "9999", tos: "48 - VISITA TECNICA - VIRTUA", ini: "15:20" })]);
    igual([l.filter((a) => !a.repetida).length, !!l[0].revertida, !!l[0].voltou], [2, false, false]);
  });
  teste("Não é reversão se a outra atividade da O.S for ANTES da quebra", () => {
    const l = expandir([atv({ id: "1", stos: "Não Executada", cb: "106", ini: "14:00" }), atv({ id: "2", st: "pendente", cb: "", stos: "", ini: "08:00" })]);
    igual([l.filter((a) => !a.repetida).length, !!l[0].revertida], [2, false]);
  });
  teste("Mesmo número de O.S em UFs diferentes NÃO é a mesma atividade", () => {
    const l = expandir([
      atv({ id: "1", stos: "Não Executada", cb: "106", ini: "08:00", uf: "BA", ctr: "100" }),
      atv({ id: "2", st: "pendente", cb: "", stos: "", ini: "15:00", uf: "MG", cid: "BELO HORIZONTE", ctr: "777" }),
    ]);
    igual([l.filter((a) => !a.repetida).length, !!l[0].revertida], [2, false]);
  });

  // ---------- Segmentos, regionais, endereço ----------
  teste("Segmento PME: segmentação PME + tipo de O.S de adesão + Classe 1", () => {
    const l = expandir([atv({ id: "1", os: "1" }), atv({ id: "2", os: "2", seg: "PURPLE" }), atv({ id: "3", os: "3", tos: "48 - VISITA TECNICA" })]);
    igual(QuebraService.aplicarSegmento(l, QuebraService.segmento("PME")).map((a) => a.id), ["1"]);
  });
  teste("Aba BL fica entre VT e Todas", () => {
    const ids = CONFIG.segmentos.map((s) => s.id);
    igual(ids.slice(ids.indexOf("VT"), ids.indexOf("TODOS") + 1), ["VT", "BL", "TODOS"]);
  });
  teste("Aba BL aceita Tipo O.S 43 ou 44 em qualquer tarefa 1–10", () => {
    const l = expandir([
      atv({ id: "1", tos: "43 - ADESAO - INSTALAR PONTO VIRTUA" }),
      atv({ id: "2", tos: "1 - ADESAO", tos2: "43 - ADESAO - INSTALAR PONTO VIRTUA" }),
      atv({ id: "3", tos: "1 - ADESAO", tos10: "44 - INSTALAR PONTO VIRTUA" }),
      atv({ id: "4", tos: "45 - OUTRO SERVICO" }),
    ]);
    igual(QuebraService.aplicarSegmento(l, QuebraService.segmento("BL")).map((a) => a.id), ["1", "2", "3"]);
  });
  teste("Leitor do TOA mapeia Tipo O.S 2 e Tipo O.S 10", () => {
    const h = ["Status da Atividade", "Cidade", "UF", "Contrato", "Segmentação", "Recurso Pai", "Tipo O.S 1", "Tipo O.S 2", "Tipo O.S 10", "Status da O.S 1", "Cód de Baixa 1"];
    const m = ToaLeitor.mapearColunas([h]);
    igual([m.faltando, m.indices.tos, m.indices.tos2, m.indices.tos10], [[], 6, 7, 8]);
  });
  teste("Segmentos antigos continuam olhando somente Tipo O.S 1", () => {
    const l = expandir([atv({ id: "1", tos: "48 - VISITA TECNICA", tos2: "43 - ADESAO - INSTALAR PONTO VIRTUA" })]);
    igual(QuebraService.aplicarSegmento(l, QuebraService.segmento("PME")).length, 0);
  });
  teste("Regionais: BA→RBS, SE→RBS, MG→RMG, SP capital→RSC, SP interior→RSI", () => {
    igual(
      [["BA", "SALVADOR"], ["SE", "ARACAJU"], ["MG", "BH"], ["SP", "SÃO PAULO"], ["SP", "CAMPINAS"]].map(([u, c]) =>
        QuebraService.regionalDe(u, c, CONFIG, (x) => String(x).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase()),
      ),
      ["RBS", "RBS", "RMG", "RSC", "RSI"],
    );
  });
  teste("Subcluster pela cidade (sem acento)", () => {
    const [a] = expandir([atv({ cid: "LAURO DE FREITAS" })]);
    igual(a.subcluster, "SUBCLUSTER METROPOLITANA");
  });
  teste("Endereço + complemento (coluna AT)", () => {
    igual(
      [QuebraService.juntarEndereco("R A, 1 - B", ",CASA 4"), QuebraService.juntarEndereco("R A", ""), QuebraService.juntarEndereco("R A", ",")],
      ["R A, 1 - B,CASA 4", "R A", "R A"],
    );
  });

  // ---------- Formato guardado ----------
  teste("Compactar e ler de volta devolve os mesmos dados", () => {
    const r = retratoDe([atv({ id: "1" }), atv({ id: "2", cid: "FEIRA DE SANTANA" }), atv({ id: "3" })]);
    const volta = ToaLeitor.validarRetrato(JSON.parse(JSON.stringify(ToaLeitor.compactar(r))));
    igual(volta.linhas, r.linhas);
  });
  teste("Arquivo adulterado na pasta: índice inválido vira vazio, sem quebrar", () => {
    const c = ToaLeitor.compactar(retratoDe([atv({}), atv({ id: "2" })]));
    const j = c.colunas.indexOf("st");
    c.linhas[0][j] = 999;
    igual(ToaLeitor.validarRetrato(JSON.parse(JSON.stringify(c))).linhas[0][j], "");
  });
  teste("Coluna antiga com nome do técnico (LGPD) é descartada ao ler", () => {
    const r = retratoDe([atv({})]);
    r.colunas = ["tec", ...r.colunas];
    r.linhas = r.linhas.map((l) => ["FULANO DE TAL", ...l]);
    igual(ToaLeitor.validarRetrato(r).colunas.includes("tec"), false);
  });
  teste("Texto com HTML é escapado na tela", () => {
    igual(escapeHtml('<img src=x onerror="alert(1)">'), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  // ---------- Base de parceiros ----------
  teste("Contrato: 0170724793, 170724793 e '170724793.0' são o mesmo", () => {
    igual(["0170724793", 170724793, "170724793.0"].map((c) => BaseParceiros.chaveContrato(c)), ["170724793", "170724793", "170724793"]);
  });
  teste("Base de parceiros: o mais recente vale e o antigo sai após o prazo", () => {
    const agora = Date.now();
    const a = { contratos: { 1: ["A", "s", agora - 10] } };
    const b = { contratos: { 1: ["B", "s", agora], 2: ["C", "s", agora - 90 * 86400000] } };
    const junto = BaseParceiros.podar(BaseParceiros.mesclar(a, b), 60, agora);
    igual([junto[1][0], junto[2]], ["B", undefined]);
  });

  // ---------- Histórico ----------
  teste("Histórico: um resumo por dia, vale o arquivo gerado mais tarde", () => {
    const h1 = { dias: { "2026-11-09": { dia: "2026-11-09", geradoEm: 1, segmentos: {} } } };
    const h2 = { dias: { "2026-11-09": { dia: "2026-11-09", geradoEm: 2, segmentos: {} }, "2026-11-08": { dia: "2026-11-08", geradoEm: 1, segmentos: {} } } };
    const j = Historico.mesclar(h1, h2);
    igual([Object.keys(j.dias).sort(), j.dias["2026-11-09"].geradoEm], [["2026-11-08", "2026-11-09"], 2]);
  });
  teste("Histórico: resumo do dia soma total, concluídas, quebras e reversões", () => {
    const l = expandir([atv({ id: "1", os: "1" }), atv({ id: "2", os: "2", stos: "Não Executada", cb: "106" })]).filter((a) => !a.repetida);
    const r = Historico.resumir(retratoDe([]), l);
    igual([r.dia, r.segmentos.PME.regionais.RBS], ["2026-11-09", [2, 2, 1, 0]]);
  });
  teste("Data do TOA '09/11/26' vira '2026-11-09'", () => igual(Historico.diaIso("09/11/26"), "2026-11-09"));
  teste("Data em formato americano (11/12/26 gerado em 12/11) vira 12/11", () => {
    const gerado = Date.UTC(2026, 10, 12, 9, 0);
    igual(
      [ToaLeitor.corrigirData("11/12/26", gerado), ToaLeitor.corrigirData("12/11/26", gerado), ToaLeitor.corrigirData("01/11/26", Date.UTC(2026, 10, 1)), Historico.diaIso("11/12/26", gerado)],
      ["12/11/26", "12/11/26", "01/11/26", "2026-11-12"],
    );
  });
  teste("Histórico: dia gravado invertido (2026-12-11) volta para 2026-11-12", () => {
    const gerado = Date.UTC(2026, 10, 12, 9, 0);
    const h = Historico.validar({ formato: Historico.FORMATO, versao: 1, dias: { "2026-12-11": { geradoEm: gerado, segmentos: {} } } });
    igual(Object.keys(h.dias), ["2026-11-12"]);
  });

  // ---------- Reincidentes ----------
  const baseReinc = (atvs) => BaseReincidentes.indexar(BaseReincidentes.montar(BaseReincidentes.eventosDe(expandir(atvs))));
  const quebraAntiga = { stos: "Não Executada", cb: "106 - CLIENTE AUSENTE", data: "01/11/26" };
  const hojeAberta = { st: "pendente", stos: "", cb: "", ini: "", data: "12/11/26" };
  teste("Reincidente: mesmo CONTRATO já teve quebra em outro dia", () => {
    const ind = baseReinc([atv({ ...quebraAntiga, id: "a", ctr: "500" })]);
    const [a] = BaseReincidentes.marcar(expandir([atv({ ...hojeAberta, id: "b", ctr: "500" })]), ind);
    igual([!!a.reinc, a.reinc.ctr.length, a.reinc.ultima.dia], [true, 1, "2026-11-01"]);
  });
  teste("Reincidente: contrato NOVO no mesmo endereço + complemento (acento e vírgula não importam)", () => {
    const ind = baseReinc([atv({ ...quebraAntiga, id: "a", ctr: "500", end: "R SÃO JOÃO, 10 - CENTRO", compl: ",SALA 2" })]);
    const [a] = BaseReincidentes.marcar(expandir([atv({ ...hojeAberta, id: "b", ctr: "900", end: "R SAO JOAO, 10 - CENTRO", compl: "SALA 2" })]), ind);
    igual([a.reinc.ctr.length, a.reinc.end.length, a.reinc.endContratos], [0, 1, 1]);
  });
  teste("Reincidente: mesmo prédio com OUTRO complemento (outra sala) NÃO é reincidente", () => {
    const predio = (id, ctr, sala) => atv({ ...quebraAntiga, id, ctr, end: "AV TANCREDO NEVES, 1632 - CAMINHO DAS ARVORES", compl: sala });
    const ind = baseReinc([predio("a", "1", "SALA 1"), predio("b", "2", "SALA 2"), predio("c", "3", "SALA 3"), predio("d", "4", "SALA 4")]);
    const [a] = BaseReincidentes.marcar(expandir([atv({ ...hojeAberta, id: "z", ctr: "99", end: "AV TANCREDO NEVES, 1632 - CAMINHO DAS ARVORES", compl: "SALA 9" })]), ind);
    igual(!!a.reinc, false);
  });
  teste("Reincidente: quebra do MESMO dia não conta (só dias anteriores)", () => {
    const ind = baseReinc([atv({ ...quebraAntiga, id: "a", ctr: "500", data: "12/11/26" })]);
    const [a] = BaseReincidentes.marcar(expandir([atv({ ...hojeAberta, id: "b", ctr: "500" })]), ind);
    igual(!!a.reinc, false);
  });
  teste("Arquivo com várias datas é histórico (vai para a base de reincidentes)", () => {
    const um = retratoDe([atv({ id: "1" }), atv({ id: "2" })]);
    const varios = retratoDe([atv({ id: "1", data: "01/11/26" }), atv({ id: "2", data: "02/11/26" }), atv({ id: "3", data: "03/11/26" })]);
    igual([BaseReincidentes.ehHistorico(um), BaseReincidentes.ehHistorico(varios)], [false, true]);
  });
  teste("Crônicos: ranking por contrato soma as quebras e traz cidade e canal quando disponíveis", () => {
    const base = BaseReincidentes.montar(
      BaseReincidentes.eventosDe(
        expandir([
           atv({ id: "a1", ctr: "500", cid: "SALVADOR", un: "SAL-ESTRATEGIC", data: "01/11/26", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
           atv({ id: "a2", ctr: "500", cid: "SALVADOR", un: "SAL-ESTRATEGIC", data: "03/11/26", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
           atv({ id: "a3", ctr: "500", cid: "SALVADOR", un: "SAL-ESTRATEGIC", data: "05/11/26", stos: "Não Executada", cb: "301 - TIPO DE OS" }),
           atv({ id: "b1", ctr: "900", cid: "ARACAJU", data: "02/11/26", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
        ]),
      ),
    );
    const parceiros = BaseParceiros.montar({ "500": ["ESTRATEGIC", "Porta Porta", 1, "Ativo", "", "PORTA PORTA INDIRETO"] });
    const r = BaseReincidentes.ranking(base, "contrato", 0, { parceiros });
    igual([r.length, r[0].chave, r[0].quebras, r[1].quebras], [2, "500", 3, 1]);
    igual([r[0].primeiro, r[0].ultimo, r[0].codigos[0][0], r[0].codigos[0][1]], ["2026-11-01", "2026-11-05", "106 - CLIENTE AUSENTE", 2]);
    igual([r[0].cidades, r[0].canais, r[1].cidades, r[1].canais], [["SALVADOR"], ["PORTA PORTA INDIRETO"], ["ARACAJU"], []]);
  });
  teste("Crônicos: evento histórico preserva cidade e o canal encontrado pela base de parceiros", () => {
    const parceiros = BaseParceiros.montar({ "500": ["ESTRATEGIC", "Porta Porta", 1, "Ativo", "", "PORTA PORTA INDIRETO"] });
    const [a] = QuebraService.expandir(
      retratoDe([atv({ id: "meta", ctr: "500", cid: "SALVADOR", un: "SAL-ESTRATEGIC", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" })]),
      CONFIG,
      parceiros,
    );
    const [e] = Object.values(BaseReincidentes.eventosDe([a]));
    igual([e[8], e[9]], ["PORTA PORTA INDIRETO", "SALVADOR"]);
  });
  teste("Crônicos: base antiga continua válida e canal sem correspondência não é inventado", () => {
    const antiga = BaseReincidentes.validar({
      formato: BaseReincidentes.FORMATO,
      versao: 1,
      eventos: { "2026-11-01|500|1": ["2026-11-01", "500", "R A 1|", "R A 1", "106 - CLIENTE AUSENTE", "R A, 1", "BA"] },
    });
    const r = BaseReincidentes.ranking(antiga, "contrato", 0);
    igual([!!antiga, r[0].cidades, r[0].canais], [true, [], []]);
  });
  teste("Crônicos: base v6.34 com U.N. não confunde U.N. com cidade", () => {
    const antiga = BaseReincidentes.validar({
      formato: BaseReincidentes.FORMATO,
      versao: 2,
      eventos: { "2026-11-01|500|1": ["2026-11-01", "500", "R A 1|", "R A 1", "106 - CLIENTE AUSENTE", "R A, 1", "BA", "SAL-ESTRATEGIC", "PORTA PORTA INDIRETO"] },
    });
    const r = BaseReincidentes.ranking(antiga, "contrato", 0);
    igual([r[0].cidades, r[0].canais], [[], ["PORTA PORTA INDIRETO"]]);
  });
  teste("Crônicos: ranking conta só a regional deste painel (UF); outras regionais e sem UF ficam de fora", () => {
    const q = { stos: "Não Executada", cb: "106 - CLIENTE AUSENTE", data: "01/11/26" };
    const base = BaseReincidentes.montar(
      BaseReincidentes.eventosDe(
        expandir([
          atv({ ...q, id: "ba", ctr: "500", uf: "BA" }), // RBS
          atv({ ...q, id: "se", ctr: "600", uf: "SE" }), // RBS
          atv({ ...q, id: "mg", ctr: "700", uf: "MG" }), // outra regional (RMG)
        ]),
      ),
    );
    const r = BaseReincidentes.ranking(base, "contrato", 0, { regional: "RBS" });
    igual([r.length, r.deOutrasRegionais, r.semRegional], [2, 1, 0]);
    const todas = BaseReincidentes.ranking(base, "contrato", 0, { regional: null });
    igual(todas.length, 3);
  });
  teste("Crônicos: ranking por endereço conta os contratos distintos", () => {
    const end = { end: "R SAO JOAO, 10 - CENTRO", compl: "SALA 2", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" };
    const base = BaseReincidentes.montar(
      BaseReincidentes.eventosDe(
        expandir([atv({ ...end, id: "1", ctr: "500", data: "01/11/26" }), atv({ ...end, id: "2", ctr: "900", data: "02/11/26" }), atv({ ...end, id: "3", ctr: "900", data: "03/11/26" })]),
      ),
    );
    const r = BaseReincidentes.ranking(base, "endereco", 0);
    igual([r.length, r[0].quebras, r[0].contratos], [1, 3, 2]);
  });

  // ---------- Backlog (quebras técnicas) ----------
  const tabTec = BacklogService.tabela({ "203": ["redes"], "305": ["REDES", "Implantação"] });
  const regB = (base, atvs) => BacklogService.registrar(base, expandir(atvs), { tabela: tabTec, agora: 1000 });
  const qTec = { stos: "Não Executada", cb: "203 - REDE EXTERNA COM PROBLEMA" };
  teste("Backlog: só entram quebras com código técnico; equipe vem do código", () => {
    const { base, novos } = regB(null, [atv({ ...qTec, id: "1", os: "1" }), atv({ id: "2", os: "2", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }), atv({ id: "3", os: "3" })]);
    const it = Object.values(base.itens)[0];
    igual([novos, it.status, BacklogService.equipesDe(it, tabTec), BacklogService.automatica(it)], [1, "pendente", ["REDES"], true]);
  });
  teste("Backlog: a mesma quebra não entra duas vezes (arquivo mais novo do dia)", () => {
    const a = regB(null, [atv({ ...qTec, id: "1", os: "1" })]).base;
    const b = regB(a, [atv({ ...qTec, id: "1", os: "1" }), atv({ ...qTec, id: "9", os: "9", ctr: "200" })]);
    igual([b.novos, BacklogService.tamanho(b.base)], [1, 2]);
  });
  teste("Backlog: concluída e editada continua assim depois de novo arquivo", () => {
    let base = regB(null, [atv({ ...qTec, id: "1", os: "1" })]).base;
    const k = Object.keys(base.itens)[0];
    base = BacklogService.editar(base, k, { status: "concluido", equipes: ["MDU", "redes"], obs: "ok" }, { por: "Ana", agora: 5000 });
    const depois = regB(base, [atv({ ...qTec, id: "1", os: "1" })]);
    const it = depois.base.itens[k];
    igual([depois.novos, it.status, it.equipes, it.obs, it.concluidoEm, it.editadoPor], [0, "concluido", ["MDU", "REDES"], "ok", 5000, "Ana"]);
  });
  teste("Backlog: na pasta vale a linha editada por último", () => {
    const base = regB(null, [atv({ ...qTec, id: "1", os: "1" })]).base;
    const k = Object.keys(base.itens)[0];
    const ana = BacklogService.editar(base, k, { status: "iniciado" }, { por: "Ana", agora: 2000 });
    const bia = BacklogService.editar(base, k, { obs: "ligar cliente" }, { por: "Bia", agora: 3000 });
    const j = BacklogService.mesclar(ana, bia).itens[k];
    igual([j.editadoPor, j.obs], ["Bia", "ligar cliente"]);
  });
  teste("Backlog: há X dias conta da data da quebra até hoje (ou até concluir)", () => {
    const it = { dia: "2026-11-09", status: "pendente" };
    const c = { dia: "2026-11-09", status: "concluido", concluidoEm: new Date(2026, 10, 12, 15).getTime() };
    igual([BacklogService.dias(it, new Date(2026, 10, 16, 10).getTime()), BacklogService.dias(c, new Date(2026, 10, 20).getTime())], [7, 3]);
  });

  teste("Backlog: quebra que voltou p/ agenda (aberta) ganha o selo, status não muda", () => {
    const manha = { ...qTec, id: "1", os: "1", ini: "08:10" };
    const b1 = regB(null, [atv(manha)]).base;
    const k = Object.keys(b1.itens)[0];
    const b2 = regB(b1, [atv(manha), atv({ id: "2", os: "1", st: "pendente", cb: "", stos: "", ini: "", janela: "15 - 18", janelaHora: "15:00 - 16:00" })]);
    const it = b2.base.itens[k];
    igual([it.status, it.voltou.st, it.voltou.conectado, b2.revertidos], ["pendente", "pendente", false, 0]);
  });
  teste("Backlog: quebra que voltou e foi CONECTADA (409) conclui sozinha, uma vez só", () => {
    const manha = { ...qTec, id: "1", os: "1", ini: "08:10" };
    const volta = { id: "2", os: "1", ini: "14:30", janela: "15 - 18" }; // concluída 409 (padrão do teste)
    const b1 = regB(null, [atv(manha)]).base;
    const k = Object.keys(b1.itens)[0];
    const b2 = regB(b1, [atv(manha), atv(volta)]);
    const it = b2.base.itens[k];
    const reaberta = BacklogService.editar(b2.base, k, { status: "iniciado" }, { por: "Ana", agora: 9000 });
    const b3 = regB(reaberta, [atv(manha), atv(volta)]);
    igual(
      [b2.revertidos, it.status, it.revertidaAuto, it.voltou.conectado, /Revertida automaticamente/.test(it.obs), b3.revertidos, b3.base.itens[k].status],
      [1, "concluido", true, true, true, 0, "iniciado"],
    );
  });

  // ---------- Dashboard (produtividade) ----------
  teste("Dashboard: classe da capacidade e turno pelo horário (não pela janela)", () => {
    const c = { ...Dashboard.conf(), turnoPor: "intervalo" };
    igual(
      [Dashboard.classeDe("Classe 1, Classe 1 (PME)"), Dashboard.classeDe("Classe 15"), Dashboard.classeDe(""),
       Dashboard.turnoDe({ janela: "08 - 12", janelaHora: "11:00 - 12:00" }, c), Dashboard.turnoDe({ janela: "08 - 12", janelaHora: "12:00 - 13:00" }, c),
       Dashboard.turnoDe({ janelaHora: "15:45 - 17:00" }, c), Dashboard.turnoDe({}, c)],
      ["1", "15", "", 0, 1, 2, -1],
    );
  });
  teste("Dashboard: produtivo = 409, improdutivo = outro código, sem código não entra, cancelada fora", () => {
    const l = expandir([
      atv({ id: "1", os: "1", login: "Z1" }), // 409
      atv({ id: "2", os: "2", login: "Z1", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
      atv({ id: "3", os: "3", login: "Z2", st: "pendente", cb: "", stos: "" }),
      atv({ id: "4", os: "4", login: "Z3", st: "cancelado", cb: "", stos: "" }),
    ]);
    const r = Dashboard.resumir(retratoDe([]), l);
    const n = Dashboard.numerosDoDia(r, "TODOS", {});
    igual([n.total, n.prod, n.improd, n.tecnicos, n.codigos["106 - CLIENTE AUSENTE"], Math.round(n.pctProdutivo), n.producaoTecnico], [3, 1, 1, 2, 1, 50, 0.5]);
  });
  teste("Dashboard: filtros de U.N e login e o segmento", () => {
    const l = expandir([atv({ id: "1", os: "1", login: "Z1", un: "SAL-A" }), atv({ id: "2", os: "2", login: "Z2", un: "SAL-B", seg: "PURPLE" })]);
    const r = Dashboard.resumir(retratoDe([]), l);
    igual(
      [Dashboard.numerosDoDia(r, "PME", {}).total, Dashboard.numerosDoDia(r, "TODOS", { uns: new Set(["SAL-B"]) }).total, Dashboard.numerosDoDia(r, "TODOS", { logins: new Set(["Z1"]) }).total],
      [1, 1, 1],
    );
  });

  teste("Segmento PME aceita a capacidade de todas as regionais (Classe 1, Classe 1 (PME), ...)", () => {
    const l = expandir([
      atv({ id: "1", os: "1", cap: "Classe 1" }),
      atv({ id: "2", os: "2", cap: "Classe 1 (PME)" }),
      atv({ id: "3", os: "3", cap: "Classe 1, Classe 1 (PME)" }),
      atv({ id: "4", os: "4", cap: "Classe 1 (PME), Classe 1" }),
      atv({ id: "5", os: "5", cap: "Classe 5 (PME)" }),
      atv({ id: "6", os: "6", cap: "Classe 10" }),
    ]);
    igual(QuebraService.aplicarSegmento(l, QuebraService.segmento("PME")).map((a) => a.id), ["1", "2", "3", "4"]);
  });

  teste("Endereço de alarme: compara rua + número (bairro, acento e complemento não importam)", () => {
    const lista = [["SALVADOR SHOPPING", "AV TANCREDO NEVES, 2915 - CAM ARVORES"], ["CENTRO EMPRESARIAL GARCIA D'ÁVILA", "AV TANCREDO NEVES, 1543 - CAMINHO ARVORES"]];
    igual(
      [Alarme.nomeDe("AV TANCREDO NEVES, 2915 - CAMINHO ARVORES,LJ 12", lista), Alarme.nomeDe("Av. Tancredo Neves, 1543 - Cam Árvores", lista), Alarme.nomeDe("AV TANCREDO NEVES, 29 - CAM ARVORES", lista)],
      ["SALVADOR SHOPPING", "CENTRO EMPRESARIAL GARCIA D'ÁVILA", ""],
    );
  });

  teste("Regra de acesso do alarme: dia e horário fora da regra (Guia de Instalação)", () => {
    const regras = {
      WALL: { texto: "Seg a sáb · após 17h", acesso: [{ dias: "seg-sab", horas: "17-24" }], os: false },
      STC: { texto: "Ter e qui · 9h às 17h", acesso: [{ dias: "ter,qui", horas: "9-17" }], os: false },
      MP: { texto: "Comercial", acesso: [{ dias: "seg,qua,sex", horas: "8-18" }], variantes: [{ complemento: "LJ|LOJA", texto: "22h às 5h", acesso: [{ dias: "seg-sab", horas: "22-5" }] }] },
    };
    const f = (n, a, compl = "") => !!Alarme.foraDaRegra(a, Alarme.regraDe(n, compl, regras));
    igual(
      [
        f("WALL", { data: "16/11/26", janelaHora: "15:45 - 16:45" }), // segunda, antes das 17h
        f("WALL", { data: "16/11/26", janela: "18 - 21" }),
        f("STC", { data: "16/11/26", janela: "09 - 12" }), // segunda: só ter e qui
        f("STC", { data: "17/11/26", janela: "09 - 12" }),
        f("MP", { data: "16/11/26", janela: "08 - 11" }, ",SALA 816"),
        f("MP", { data: "16/11/26", janela: "08 - 11" }, ",LJ 3"), // loja: só 22h às 5h
        f("MP", { data: "16/11/26", janelaHora: "23:00 - 01:00" }, ",LJ 3"),
      ],
      [true, false, true, false, false, true, false],
    );
  });

  teste("Dashboard: endereços de alarme no resumo do dia; o mesmo arquivo refaz o dia antigo (sem alarme)", () => {
    const linha = (un, al) => [1, "1", un, "Z1", 0, 0, 3, 1, 1, { "300 - X": 1 }, al];
    const r = { dia: "2026-11-16", v: 2, geradoEm: 10, segmentos: ["PME"], linhas: [linha("A", { WALL: [2, 1, 1, 0] }), linha("B", { WALL: [1, 1, 0, 1], HANGAR: [1, 0, 0, 0] })] };
    const a = Dashboard.alarmesDoDia(Dashboard.validar({ formato: Dashboard.FORMATO, dias: { [r.dia]: r } }).dias[r.dia], "TODOS", {});
    const antigo = { dias: { "2026-11-16": { dia: "2026-11-16", geradoEm: 10, linhas: [] } } };
    const junto = Dashboard.mesclar(antigo, { dias: { "2026-11-16": r } });
    igual([a.temDado, a.total, a.fora, a.improd, a.locais.WALL.fora, junto.dias["2026-11-16"].v], [true, 4, 2, 1, 2, 2]);
  });

  teste("Backlog: IMPROCEDENTE fecha a linha (sai do em aberto, para de contar dias) e pode reabrir", () => {
    let base = BacklogService.vazio();
    base.itens.x = { k: "x", dia: "2026-11-10", status: "pendente", editadoEm: 1 };
    base = BacklogService.editar(base, "x", { status: "improcedente" }, { por: "Ana", agora: new Date(2026, 10, 12, 10).getTime() });
    const fechada = base.itens.x;
    const valida = BacklogService.validar({ formato: BacklogService.FORMATO, itens: { x: { ...fechada, dia: "2026-11-10" } } }).itens.x;
    const reaberta = BacklogService.editar(base, "x", { status: "pendente" }, { agora: 9e12 }).itens.x;
    igual(
      [BacklogService.fechado(fechada.status), BacklogService.dias(fechada, new Date(2026, 10, 30).getTime()), valida.status, valida.concluidoEm > 0, reaberta.concluidoEm],
      [true, 2, "improcedente", true, 0],
    );
  });

  teste("Backlog: troca de equipe pedida (editor) e aprovada / recusada (ADM), com nota na observação", () => {
    let base = BacklogService.vazio();
    base.itens.x = { k: "x", dia: "2026-11-10", status: "pendente", equipes: ["REDES"], obs: "", editadoEm: 1 };
    const semMotivo = BacklogService.pedirEquipe(base, "x", { equipes: ["MDU"], motivo: " " });
    base = BacklogService.pedirEquipe(base, "x", { equipes: ["mdu"], motivo: "é prédio" }, { por: "Ana", agora: new Date(2026, 10, 18).getTime() });
    const pedido = base.itens.x.pedidoEquipe;
    const lido = BacklogService.validar({ formato: BacklogService.FORMATO, itens: { x: base.itens.x } }).itens.x.pedidoEquipe;
    const comStatus = BacklogService.editar(base, "x", { status: "iniciado" }).itens.x; // o pedido não trava o status
    const aprovado = BacklogService.decidirPedido(base, "x", "aprovar", { por: "Gabriel", agora: new Date(2026, 10, 19).getTime() }).itens.x;
    const recusado = BacklogService.decidirPedido(base, "x", "recusar", { por: "Gabriel" }).itens.x;
    const cancelado = BacklogService.decidirPedido(base, "x", "cancelar").itens.x;
    igual(
      [
        semMotivo.itens.x.pedidoEquipe || null,
        pedido.equipes,
        pedido.por,
        lido.motivo,
        comStatus.status,
        !!comStatus.pedidoEquipe,
        BacklogService.pedidos(base).length,
        aprovado.equipes,
        aprovado.pedidoEquipe,
        /aprovada por Gabriel em 19\/11/.test(aprovado.obs),
        recusado.equipes,
        /recusada/.test(recusado.obs),
        cancelado.obs,
      ],
      [null, ["MDU"], "Ana", "é prédio", "iniciado", true, 1, ["MDU"], null, true, ["REDES"], true, ""],
    );
  });

  teste("Backlog: arquivo do TOA mais novo substitui os dados da linha (equipes, status e observação ficam); arquivo mais velho não", () => {
    const tab = tabTec;
    const q = (cb, login) => atv({ id: "1", os: "9", ctr: "555", st: "concluído", stos: "Não Executada", cb, login, tos: "1 - ADESAO" });
    let r = BacklogService.registrar(BacklogService.vazio(), expandir([q("203 - REDE", "Z1")]), { tabela: tab, agora: 1, geradoEm: 100 });
    const k = Object.keys(r.base.itens)[0];
    let base = BacklogService.editar(r.base, k, { status: "iniciado", obs: "ok" }, { agora: 2 });
    const novo = BacklogService.registrar(base, expandir([q("203 - REDE EXTERNA", "Z2")]), { tabela: tab, agora: 3, geradoEm: 200 });
    const velho = BacklogService.registrar(novo.base, expandir([q("203 - REDE", "Z1")]), { tabela: tab, agora: 4, geradoEm: 150 });
    const it = velho.base.itens[k];
    igual(
      [novo.novos, novo.atualizados, velho.atualizados, it.login, it.cb, it.status, it.obs, it.toaEm, Object.keys(velho.base.itens).length],
      [0, 1, 0, "Z2", "203 - REDE EXTERNA", "iniciado", "ok", 200, 1],
    );
  });

  teste("Dashboard: abas incluem BL entre VT e Todas (combinada soma PME e Consumo)", () => {
    const linha = (mascara, total) => [mascara, "1", "U", "Z1", 0, 0, total, 0, 0, {}, {}];
    const r = { dia: "2026-11-20", v: 2, geradoEm: 1, segmentos: ["PME", "CONSUMO", "MIGRACAO"], linhas: [linha(1, 3), linha(2, 5), linha(4, 7)] };
    const tot = (id) => Dashboard.numerosDoDia(r, id, {}).total;
    igual(
      [Dashboard.abas().map((a) => a.id).join(","), Dashboard.abas().some((a) => a.id === "PME"), tot("PME+CONSUMO"), tot("PME"), tot("MIGRACAO"), tot("TODOS"), Dashboard.aba("CONSUMO").id],
      ["PME+CONSUMO,PME,CONSUMO,MIGRACAO,VT,BL,TODOS", true, 8, 3, 7, 15, "CONSUMO"],
    );
  });

  teste("Dashboard: produtivas e improdutivas por janela no resumo do dia (dia v3 ou mais novo)", () => {
    const r = Dashboard.resumir(retratoDe([
      atv({ id: "1", os: "1", janela: "08 - 12", cb: "409 - SERVICO CONCLUIDO" }),
      atv({ id: "2", os: "2", janela: "08 - 12", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
      atv({ id: "3", os: "3", janela: "12 - 15", cb: "409 - SERVICO CONCLUIDO" }),
    ]), expandir([
      atv({ id: "1", os: "1", janela: "08 - 12", cb: "409 - SERVICO CONCLUIDO" }),
      atv({ id: "2", os: "2", janela: "08 - 12", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
      atv({ id: "3", os: "3", janela: "12 - 15", cb: "409 - SERVICO CONCLUIDO" }),
    ]));
    const lido = Dashboard.validar({ formato: Dashboard.FORMATO, dias: { [r.dia]: r } }).dias[r.dia];
    const j = Dashboard.janelasDoDia(lido, "TODOS", {});
    igual([lido.v >= 3, j.temDado, j.janelas["08 - 12"], j.janelas["12 - 15"]], [true, true, { total: 2, prod: 1, improd: 1 }, { total: 1, prod: 1, improd: 0 }]);
  });

  teste("Dashboard v6.9: QB%, tempo por atividade, jornada, pontualidade e status no resumo do dia", () => {
    const lista = [
      atv({ id: "1", os: "1", login: "Z1", janela: "08 - 12", ini: "08:10", fim: "08:50", cb: "409 - SERVICO CONCLUIDO" }),
      atv({ id: "2", os: "2", login: "Z1", janela: "08 - 12", ini: "13:00", fim: "13:20", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
      atv({ id: "3", os: "3", login: "Z2", janela: "12 - 15", st: "pendente", ini: "", fim: "", cb: "" }),
    ];
    const r = Dashboard.resumir(retratoDe(lista), expandir(lista));
    const lido = Dashboard.validar({ formato: Dashboard.FORMATO, dias: { [r.dia]: r } });
    const e = Dashboard.extrasDoDia(lido.dias[r.dia], "TODOS", {});
    const z1 = Dashboard.porTecnico(lido, [r.dia], "TODOS", {}).find((t) => t.login === "Z1");
    igual(
      [lido.dias[r.dia].v >= 4, e.concl, e.quebras, Math.round(e.qb), e.durN, e.durSoma, e.noHorario, e.comInicio, e.status["concluído"], e.status["pendente"], z1.qb, z1.tempoMedio, z1.jornadaMedia, z1.inicioMedio, z1.pctNoHorario, Dashboard.responsavel("106 - CLIENTE AUSENTE")],
      [true, 2, 1, 50, 2, 60, 1, 2, 2, 1, 50, 30, 310, 490, 50, "AGENDAMENTO"],
    );
  });

  teste("Dashboard v6.22: lista de contratos por técnico (detalhe); filtra por login; sem login não entra; validar preserva", () => {
    const lista = [
      atv({ id: "1", os: "1", login: "Z1", ctr: "111", cid: "SALVADOR", cb: "409 - SERVICO CONCLUIDO" }),
      atv({ id: "2", os: "2", login: "Z1", ctr: "222", cid: "LAURO", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
      atv({ id: "3", os: "3", login: "Z2", ctr: "333", cb: "409 - SERVICO CONCLUIDO" }),
      atv({ id: "4", os: "4", login: "", ctr: "444", cb: "" }), // sem login: fora da lista
    ];
    const r = Dashboard.resumir(retratoDe(lista), expandir(lista));
    const h = Dashboard.validar({ formato: Dashboard.FORMATO, dias: { [r.dia]: r } }); // como volta do navegador/nuvem
    const z1 = Dashboard.contratosDoTecnico(h, [r.dia], "TODOS", "Z1");
    const z2 = Dashboard.contratosDoTecnico(h, [r.dia], "TODOS", "Z2");
    const umZ1 = z1.find((c) => c.ctr === "111");
    igual(
      [
        Array.isArray(h.dias[r.dia].contratos),
        Dashboard.temContratos(h, [r.dia]),
        z1.map((c) => c.ctr).sort().join(","),
        umZ1.cid,
        umZ1.end,
        z1.find((c) => c.ctr === "222").cb,
        z2.map((c) => c.ctr).join(","),
        Dashboard.contratosDoTecnico(h, [r.dia], "TODOS", "Z9").length, // ninguém
      ],
      [true, true, "111,222", "SALVADOR", "R A, 1 - CENTRO", "106 - CLIENTE AUSENTE", "333", 0],
    );
  });

  teste("Painel v6.25: aba combinada PME + Consumo (uniao das regras; abas exibidas; Historico.somar)", () => {
    const at = (s) => ({ seg: s, codTos: 1, cap: "Classe 1", ativ: "Instalacao" });
    const lista = [at("PME"), at("PURPLE PME PF"), at(""), at("PURPLE"), at("OUTRO")]; // 2 PME, 2 Consumo, 1 de fora
    const comb = QuebraService.segmento("PME+CONSUMO");
    const soPme = QuebraService.aplicarSegmento(lista, QuebraService.segmento("PME")).length;
    const soCons = QuebraService.aplicarSegmento(lista, QuebraService.segmento("CONSUMO")).length;
    const combN = QuebraService.aplicarSegmento(lista, comb).length;
    const abas = QuebraService.segmentosExibidos().map((s) => s.id);
    const h = { dias: { "2026-11-20": { segmentos: { PME: { login: { Z1: [10, 8, 2, 0] } }, CONSUMO: { login: { Z1: [6, 5, 1, 0] } } } } } };
    igual(
      [
        comb.id,
        comb.rotulo,
        soPme,
        soCons,
        combN, // = PME + Consumo
        abas.indexOf("PME+CONSUMO") === abas.indexOf("PME") - 1, // entra logo antes do PME
        QuebraService.segmentoValido("PME+CONSUMO"),
        Historico.somar(h, ["2026-11-20"], "PME+CONSUMO", "login", "Z1").join(","), // soma PME + Consumo
      ],
      ["PME+CONSUMO", "PME + Consumo", 2, 2, 4, true, true, "16,13,3,0"],
    );
  });

  teste("Segmentos v6.26: aba VT (Visita Tecnica) filtra pelos tipos de atividade e entra nas abas (Painel e Dashboard)", () => {
    const at = (ativ) => ({ seg: "PME", codTos: 999, cap: "", ativ }); // codTos/cap fora das regras de PME, pra provar que VT filtra SO por atividade
    const lista = [at("Visita Tecnica"), at("Visita Tecnica"), at("VT Cump Especial"), at("Instalacao"), at("Reparo")];
    const vt = QuebraService.segmento("VT");
    const n = QuebraService.aplicarSegmento(lista, vt).length;
    const idsPainel = QuebraService.segmentosExibidos().map((s) => s.id);
    const idsDash = Dashboard.abas().map((a) => a.id);
    igual([vt.id, vt.rotulo, n, idsPainel.includes("VT"), idsDash.includes("VT")], ["VT", "VT", 3, true, true]);
  });

  teste("Ranking v6.27: maior ofensor = código de baixa mais frequente (por total), não o de mais quebras", () => {
    const a = (cb) => ({ cb });
    // 409 aparece 4x (produtivo); 106 aparece 2x. Por total, o maior ofensor é 409 (não o código de quebra).
    const lista = [a("409"), a("409"), a("409"), a("409"), a("106"), a("106"), { cb: "" }];
    const cods = QuebraService.agrupar(lista.filter((x) => x.cb), "cb", "total", "(sem código)");
    igual([cods[0].chave, cods[0].total, cods[1].chave], ["409", 4, "106"]);
  });

  teste("Dashboard: filtro por cidade / parceiro / canal (v8) recorta os números; combina com os outros", () => {
    // linha do resumo com cidade (18), parceiro (19) e canal (20)
    const L = (total, cid, parc, canal) => [1, "1", "U", "Z1", 0, 0, total, total, 0, {}, {}, {}, [0, 0, 0, 0, -1, -1, 0, 0, 0, 0], {}, {}, {}, {}, {}, cid, parc, canal];
    const r = Dashboard.validar({
      formato: Dashboard.FORMATO,
      dias: { "2026-11-20": { dia: "2026-11-20", v: 8, geradoEm: 1, segmentos: ["PME"], linhas: [L(2, "SALVADOR", "ACME", "D2D"), L(1, "ARACAJU", "ACME", "D2D"), L(3, "SALVADOR", "BETA", "LOJA")] } },
    }).dias["2026-11-20"];
    const totais = (f) => Dashboard.numerosDoDia(r, "TODOS", f).total;
    const ops = Dashboard.opcoes({ dias: { "2026-11-20": r } }, ["2026-11-20"]);
    igual(
      [
        totais({}),
        totais({ cidades: new Set(["SALVADOR"]) }),
        totais({ canais: new Set(["D2D"]) }),
        totais({ cidades: new Set(["SALVADOR"]), parceiros: new Set(["ACME"]) }),
        ops.cidades.join(","),
        ops.canais.join(","),
        Dashboard.numerosDoDia({ ...r, v: 7 }, "TODOS", { cidades: new Set(["SALVADOR"]) }).total, // dia antigo não entra
      ],
      [6, 5, 3, 2, "ARACAJU,SALVADOR", "D2D,LOJA", 0],
    );
  });

  teste("Dashboard v6.10: produtivas, improdutivas, concluídas e quebras por cidade", () => {
    const lista = [
      atv({ id: "1", os: "1", cid: "SALVADOR", cb: "409 - SERVICO CONCLUIDO" }),
      atv({ id: "2", os: "2", cid: "SALVADOR", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
      atv({ id: "3", os: "3", cid: "ARACAJU", cb: "409 - SERVICO CONCLUIDO" }),
    ];
    const r = Dashboard.resumir(retratoDe(lista), expandir(lista));
    const lido = Dashboard.validar({ formato: Dashboard.FORMATO, dias: { [r.dia]: r } }).dias[r.dia];
    const c = Dashboard.cidadesDoDia(lido, "TODOS", {});
    igual([lido.v >= 5, c.temDado, c.cidades.SALVADOR, c.cidades.ARACAJU], [true, true, { total: 2, prod: 1, improd: 1, concl: 2, quebras: 1 }, { total: 1, prod: 1, improd: 0, concl: 1, quebras: 0 }]);
  });

  teste("IP FIXO: lê só os produtos com IP FIXO da coluna Produto (com o status)", () => {
    igual(
      [
        ToaLeitor.ipFixo("33687753|ACESSO VIRTUA|pendente33687754|BL 600M IP FIXO EMP PME PON FID|pendente33687754|COMODATO|pendente"),
        ToaLeitor.ipFixo("1|BL 600M PME IP FIXO MIG ADQ 13|instalado2|COMODATO|instalado3|BL 300M PME IP FIXO MIG ADQ 1|"),
        ToaLeitor.ipFixo("33523632|ACESSO VIRTUA|instalado"),
        ToaLeitor.ipFixo(null),
      ],
      ["BL 600M IP FIXO EMP PME PON FID (pendente)", "BL 600M PME IP FIXO MIG ADQ 13 (instalado) + BL 300M PME IP FIXO MIG ADQ 1", "", ""],
    );
  });

  teste("Reincidente: lista TODAS as quebras anteriores (contrato, endereço e local), da mais nova para a mais antiga", () => {
    const r = {
      ctr: [["2026-11-01", "100", "k", "l", "106 - CLIENTE AUSENTE"], ["2026-11-10", "100", "k", "l", "125 - CLIENTE DESISTE DA AGENDA"]],
      end: [["2026-11-05", "200", "k", "l", "402 - DIVERGENCIA DE DADOS CADASTRAIS"]],
      endContratos: 1,
      local: [],
      localContratos: 0,
      ultima: { dia: "2026-11-10", cod: "125 - CLIENTE DESISTE DA AGENDA", ctr: "100" },
    };
    const q = BaseReincidentes.quebrasAnteriores(r);
    igual(
      [q.map((x) => `${x.dia}|${x.origem}`), /quebras: 10\/11 125 - CLIENTE DESISTE DA AGENDA; 05\/11 402 - DIVERGENCIA DE DADOS CADASTRAIS \(endereço · contrato 200\); 01\/11 106/.test(BaseReincidentes.resumoCompleto(r))],
      [["2026-11-10|contrato", "2026-11-05|endereço", "2026-11-01|contrato"], true],
    );
  });

  teste("Parceiros: nome (NM_PARCEIRO) + subgrupo + canal; a planilha sem o nome não apaga o nome da agenda; base v2 (canal no lugar do nome) não vale", () => {
    const agenda = BaseParceiros.novoProcessador(100);
    agenda.linha(["NR_CONTRATO", "NM_PARCEIRO", "NM_CANAL_VENDA_GRUPO", "NM_CANAL_VENDA_SUBGRUPO"]);
    agenda.linha(["0170724793", "BRASILCENTER LTDA", "Porta Porta Exclusivo", "Porta Porta BCC"]);
    const backlog = BaseParceiros.novoProcessador(200);
    backlog.linha(["SK_DATA", "NR_CONTRATO", "NM_CANAL_VENDA_GRUPO", "NM_CANAL_VENDA_SUBGRUPO"]);
    backlog.linha([20261125, "170724793", "Porta Porta Exclusivo", "Porta Porta BCC 2"]);
    backlog.linha([20261125, "555", "Não Informado", "Lojas Proprias"]);
    const junto = BaseParceiros.mesclar({ contratos: agenda.finalizar().contratos }, { contratos: backlog.finalizar().contratos });
    const v2 = BaseParceiros.validar({ formato: BaseParceiros.FORMATO, versao: 2, contratos: { 1: ["Ativo", "Sub", 1] } });
    const v1 = BaseParceiros.validar({ formato: BaseParceiros.FORMATO, versao: 1, contratos: { 1: ["EMPRESA", "Sub", 1] } });
    igual(
      [junto["170724793"], junto["555"], v2, v1 && v1.contratos["1"][0], BaseParceiros.ehCabecalhoCanal(["NR_CONTRATO", "NM_CANAL_VENDA_GRUPO"])],
      [["BRASILCENTER LTDA", "Porta Porta BCC 2", 200, "Porta Porta Exclusivo", "", ""], ["", "Lojas Proprias", 200, "", "", ""], null, "EMPRESA", true],
    );
  });

  teste("Parceiros: nome aprendido pelo CNPJ (agenda + planilha geral); sem nome conhecido NÃO mostra o CNPJ (fica vazio); CNPJ/CPF colado no nome é retirado (LGPD)", () => {
    const agenda = BaseParceiros.novoProcessador(100);
    agenda.linha(["NR_CONTRATO", "NM_PARCEIRO", "NM_CANAL_VENDA_GRUPO", "NM_CANAL_VENDA_SUBGRUPO"]);
    agenda.linha(["1", "BRASILCENTER LTDA", "Porta Porta Exclusivo", "Porta Porta BCC"]);
    agenda.linha(["5", "BRASILCENTER COMUNICACOES 02917443001220", "Porta Porta Exclusivo", "Porta Porta BCC"]); // CNPJ cru colado
    agenda.linha(["6", "AGENCIA X 02.917.443/0012-20", "Porta Porta Exclusivo", "Porta Porta BCC"]); // CNPJ formatado
    agenda.linha(["7", "FULANO 123.456.789-00", "Porta Porta Exclusivo", "Porta Porta BCC"]); // CPF formatado
    const geral = BaseParceiros.novoProcessador(200);
    geral.linha(["NR_CONTRATO", "NR_CNPJ_PARCEIRO", "NM_CANAL_VENDA_GRUPO", "NM_CANAL_VENDA_SUBGRUPO"]);
    geral.linha(["1", "2917443001300", "Porta Porta Exclusivo", "Porta Porta BCC"]); // PME: liga o CNPJ ao nome
    geral.linha(["2", "2917443001300", "Porta Porta Exclusivo", "Porta Porta BCC"]); // consumo, mesmo parceiro
    geral.linha(["3", "38015664000105", "Agente Autorizado", "Agente Autorizado"]); // consumo, CNPJ sem nome
    geral.linha(["4", "-1", "Lojas Proprias", "Lojas Proprias"]); // canal próprio
    const base = BaseParceiros.montar(BaseParceiros.mesclar({ contratos: agenda.finalizar().contratos }, { contratos: geral.finalizar().contratos }));
    const lido = BaseParceiros.validar(JSON.parse(JSON.stringify(base))); // como volta do navegador / da pasta
    igual(
      ["1", "2", "3", "4", "5", "6", "7"].map((c) => BaseParceiros.dados(lido, c).parceiro),
      ["BRASILCENTER LTDA", "BRASILCENTER LTDA", "", "", "BRASILCENTER COMUNICACOES", "AGENCIA X", "FULANO"],
    );
  });

  teste("Parceiros: o Canal vem de NM_CANAL_VENDA (planilha geral); sem ela, do NM_CANAL_VENDA_GRUPO; Subgrupo = NM_CANAL_VENDA_SUBGRUPO", () => {
    const agenda = BaseParceiros.novoProcessador(100);
    agenda.linha(["NR_CONTRATO", "NM_PARCEIRO", "NM_CANAL_VENDA_GRUPO", "NM_CANAL_VENDA_SUBGRUPO"]);
    agenda.linha(["1", "CALLINK", "Receptivo", "Receptivo"]);
    agenda.linha(["9", "OUTRO", "Ativo", "Ativo Aquisição Indireto"]);
    const geral = BaseParceiros.novoProcessador(200);
    geral.linha(["NR_CONTRATO", "NM_CANAL_VENDA", "NM_CANAL_VENDA_GRUPO", "NM_CANAL_VENDA_SUBGRUPO"]);
    geral.linha(["1", "TLV NACIONAL - RECEPTIVO", "Receptivo", "Receptivo"]);
    const base = BaseParceiros.montar(BaseParceiros.mesclar({ contratos: agenda.finalizar().contratos }, { contratos: geral.finalizar().contratos }));
    const d1 = BaseParceiros.dados(base, "1");
    const d9 = BaseParceiros.dados(base, "9");
    igual([d1.parceiro, d1.canal, d1.subgrupo, d9.canal, d9.subgrupo], ["CALLINK", "TLV NACIONAL - RECEPTIVO", "Receptivo", "Ativo", "Ativo Aquisição Indireto"]);
  });

  teste("Backlog: conclui sozinho quando o contrato ou o endereço+complemento é conectado num arquivo novo", () => {
    const tab = tabTec;
    const quebra = atv({ ...qTec, id: "1", os: "1", ctr: "100", end: "R A, 1 - CENTRO", compl: "APT 10" });
    const r = BacklogService.registrar(BacklogService.vazio(), expandir([quebra]), { tabela: tab, agora: 1 });
    const k = Object.keys(r.base.itens)[0];
    // mesmo contrato, conectado (409) em outra O.S
    const porCtr = BacklogService.registrar(r.base, expandir([atv({ id: "2", os: "9", ctr: "100", stos: "Executada", cb: "409 - SERVICO CONCLUIDO" })]), { tabela: tab, agora: 2000 });
    // mesmo endereço+complemento, outro contrato, conectado
    const porEnd = BacklogService.registrar(r.base, expandir([atv({ id: "3", os: "8", ctr: "999", end: "R A, 1 - CENTRO", compl: "APT 10", stos: "Executada", cb: "409 - SERVICO CONCLUIDO" })]), { tabela: tab, agora: 3000 });
    // endereço diferente / contrato diferente: não conclui
    const nada = BacklogService.registrar(r.base, expandir([atv({ id: "4", os: "7", ctr: "777", end: "R Z, 9 - OUTRO", compl: "", stos: "Executada", cb: "409 - SERVICO CONCLUIDO" })]), { tabela: tab, agora: 4000 });
    // conexão de um dia ANTERIOR à quebra (09/11 < 09/11 do atv? a quebra é 09/11): usa um dia anterior real
    const antes = BacklogService.registrar(r.base, expandir([atv({ id: "5", os: "6", ctr: "100", data: "01/11/26", stos: "Executada", cb: "409 - SERVICO CONCLUIDO" })]), { tabela: tab, agora: 5000 });
    igual(
      [porCtr.conectados, porCtr.base.itens[k].status, /contrato conectado/.test(porCtr.base.itens[k].obs), porEnd.conectados, /endereço conectado/.test(porEnd.base.itens[k].obs), nada.conectados, nada.base.itens[k].status, antes.conectados, antes.base.itens[k].status],
      [1, "concluido", true, 1, true, 0, "pendente", 0, "pendente"],
    );
  });

  teste("Dashboard: quebras por node (v6.13) — só os nodes com quebra, com concluídas e os códigos", () => {
    const lista = [
      atv({ id: "1", os: "1", node: "N1", cb: "409 - SERVICO CONCLUIDO" }),
      atv({ id: "2", os: "2", node: "N1", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
      atv({ id: "3", os: "3", node: "N2", cb: "409 - SERVICO CONCLUIDO" }),
    ];
    const r = Dashboard.resumir(retratoDe(lista), expandir(lista));
    const lido = Dashboard.validar({ formato: Dashboard.FORMATO, dias: { [r.dia]: r } }).dias[r.dia];
    const nd = Dashboard.nodesDoDia(lido, "TODOS", {});
    igual([lido.v >= 6, nd.temDado, nd.nodes.N1, nd.nodes.N2], [true, true, { total: 2, concl: 2, quebras: 1, codigos: { "106 - CLIENTE AUSENTE": 1 }, cidade: "SALVADOR" }, undefined]);
  });

  teste("Dashboard v6.14: tempo de deslocamento por técnico e dados por janela (atividades/técnico e 1º início)", () => {
    const lista = [
      atv({ id: "1", os: "1", login: "Z1", janela: "08 - 12", ini: "08:10", desloc: "00:10" }),
      atv({ id: "2", os: "2", login: "Z1", janela: "08 - 12", ini: "09:00", desloc: "00:20" }),
      atv({ id: "3", os: "3", login: "Z2", janela: "08 - 12", ini: "08:40", desloc: "00:06" }),
      atv({ id: "4", os: "4", login: "Z1", janela: "12 - 15", ini: "13:00", desloc: "00:30" }),
    ];
    const r = Dashboard.resumir(retratoDe(lista), expandir(lista));
    const lido = Dashboard.validar({ formato: Dashboard.FORMATO, dias: { [r.dia]: r } });
    const tec = Dashboard.porTecnico(lido, [r.dia], "TODOS", {}).find((t) => t.login === "Z1");
    const j = Dashboard.janelasTecnico(lido, [r.dia], "TODOS", {}).linhas.find((x) => x.janela === "08 - 12");
    igual([lido.dias[r.dia].v, Math.round(tec.tempoDeslocamento), j.ativ, Math.round(j.ativPorTecnico * 10) / 10, Math.round(j.inicioMedio)], [9, 20, 3, 1.5, 505]);
  });

  teste("Dashboard: área do código (técnica REDES/MDU/IMPLANTAÇÃO/INSTALAÇÃO · comercial · cliente/agenda)", () => {
    const tab = BacklogService.tabela({ "203": ["REDES"], "500": ["COMERCIAL"], "402": ["CANCELAMENTO"] });
    igual(
      ["203 - REDE EXTERNA", "500 - COMERCIAL X", "402 - DIVERGENCIA", "106 - CLIENTE AUSENTE"].map((c) => Dashboard.areaDoCodigo(c, tab)),
      ["tecnica", "comercial", "cliente", "cliente"],
    );
  });

  teste("Backlog: fechar em lote (ADM) fecha só as abertas, com nota de aging; não mexe nas já fechadas", () => {
    let base = BacklogService.vazio();
    base.itens.a = { k: "a", dia: "2026-11-01", status: "pendente", obs: "", editadoEm: 1 };
    base.itens.b = { k: "b", dia: "2026-11-01", status: "iniciado", obs: "x", editadoEm: 1 };
    base.itens.c = { k: "c", dia: "2026-11-01", status: "concluido", concluidoEm: 5, obs: "", editadoEm: 1 };
    const r = BacklogService.fecharEmLote(base, ["a", "b", "c"], "improcedente", { por: "Ana", agora: new Date(2026, 10, 20).getTime() });
    igual(
      [r.fechados, r.base.itens.a.status, /Fechada em lote .* por Ana como improcedente/.test(r.base.itens.a.obs), r.base.itens.b.obs.startsWith("x | "), r.base.itens.c.status, r.base.itens.c.concluidoEm],
      [2, "improcedente", true, true, "concluido", 5],
    );
  });

  teste("Atividade sem janela sai da conta (quebra OU sucesso): não conta como conectada nem como quebra", () => {
    const comJanela = atv({ id: "1", os: "1", janela: "08 - 12", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" });
    const quebraSemJanela = atv({ id: "2", os: "2", janela: "", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" });
    const sucessoSemJanela = atv({ id: "3", os: "3", janela: "", stos: "Executada", cb: "409 - SERVICO CONCLUIDO" });
    const sucessoComJanela = atv({ id: "4", os: "4", janela: "08 - 12", stos: "Executada", cb: "409 - SERVICO CONCLUIDO" });
    const l = expandir([comJanela, quebraSemJanela, sucessoSemJanela, sucessoComJanela]);
    const g = (id) => l.find((a) => a.id === id);
    const m = QuebraService.metricas(l);
    igual(
      [g("2").foraDaConta, g("2").concl, g("3").foraDaConta, g("3").concl, g("1").quebra, g("4").concl, m.quebras, m.concl],
      [true, false, true, false, true, true, 1, 2],
    );
  });

  // ---------- Produção RBS ----------
  teste("Produção RBS: Rota, Previsão, % Produtividade e QB% fecham com a imagem de referência", () => {
    const lista = [];
    for (let i = 0; i < 369; i++) lista.push({ concl: true, quebra: false, st: "concluído" });
    for (let i = 0; i < 101; i++) lista.push({ concl: true, quebra: true, st: "concluído" });
    for (let i = 0; i < 5; i++) lista.push({ concl: false, quebra: false, st: "cancelado" });
    for (let i = 0; i < 12; i++) lista.push({ concl: false, quebra: false, st: i % 2 ? "iniciado" : "em rota" });
    for (let i = 0; i < 3; i++) lista.push({ concl: false, quebra: false, st: "pendente" });
    const n = ProducaoService.metricas(lista);
    igual(
      [n.rota, n.previsao, Math.round(n.produtividade * 10) / 10, Math.round(n.qb * 10) / 10],
      [490, 384, 78.4, 21.5],
    );
  });

  teste("Produção RBS: Finalizada é concluída sem quebra; Liberada é a quebra já tratada pelo QuebraService", () => {
    const lista = expandir([
      atv({ id: "p1", os: "p1", un: "SAL" }),
      atv({ id: "p2", os: "p2", un: "SAL", stos: "Não Executada", cb: "106 - CLIENTE AUSENTE" }),
      atv({ id: "p3", os: "p3", un: "SAL", st: "pendente", cb: "", stos: "" }),
    ]);
    const n = ProducaoService.metricas(lista);
    igual([n.finalizadas, n.liberadas, n.pendentes, n.rota, Math.round(n.qb * 10) / 10], [1, 1, 1, 3, 50]);
  });

  teste("Produção RBS: colunas repetem SAL/BA CAP e AJU/SE, com cidades do interior no meio", () => {
    const cfg = { ...CONFIG, producao: { ...CONFIG.producao, cidadesInteriorOrdem: ["ALH"] } };
    const lista = [
      { regional: "RBS", uf: "SE", cid: "ARACAJU", un: "SAL-ESTRATEGIC" },
      { regional: "RBS", uf: "BA", cid: "SALVADOR", un: "ALH-TELEMONT" },
      { regional: "RBS", uf: "BA", cid: "SALVADOR", un: "AJU-SERGIPE" },
    ];
    const c = ProducaoService.colunas(lista, cfg);
    igual(c.map((x) => x.rotulo), ["RBS", "SAL", "BA CAP", "ALH", "BA INT", "AJU", "SE"]);
    igual(c.map((x) => lista.filter(x.filtrar).length), [3, 1, 1, 1, 1, 1, 1]);
  });

  teste("Produção RBS: cidade vem do prefixo do Recurso Pai, aceita espaços e não usa parceiro/cidade como atalho", () => {
    const cfg = { ...CONFIG, producao: { ...CONFIG.producao, cidadesInteriorOrdem: ["ALH", "BES", "MJO"] } };
    const lista = [
      { un: "sal - Estrategic", parceiro: "AJU-ERRADO", uf: "SE", cid: "ARACAJU" },
      { un: "SAL-OUTRA PARCEIRA", parceiro: "BES-ERRADO", uf: "BA", cid: "FEIRA DE SANTANA" },
      { un: "ALH- Parceira A", parceiro: "SAL-ERRADO", uf: "BA", cid: "SALVADOR" },
      { un: "BES-PARCEIRA B", parceiro: "SAL-ERRADO", uf: "BA", cid: "SALVADOR" },
      { un: "SEM PREFIXO", parceiro: "MJO-ERRADO", uf: "BA", cid: "SALVADOR" },
    ];
    const c = ProducaoService.colunas(lista, cfg);
    const qtd = (rotulo) => lista.filter(c.find((x) => x.rotulo === rotulo).filtrar).length;
    igual(
      [lista.map((a) => ProducaoService.prefixoCidade(a, ProducaoService.conf(cfg))), qtd("SAL"), qtd("ALH"), qtd("BES"), qtd("BA INT"), c.map((x) => x.rotulo)],
      [["SAL", "SAL", "ALH", "BES", ""], 2, 1, 1, 2, ["RBS", "SAL", "BA CAP", "ALH", "BES", "BA INT", "SE"]],
    );
  });

  teste("Produção RBS: cidade configurada sem atividade não cria coluna zerada", () => {
    const cfg = { ...CONFIG, producao: { ...CONFIG.producao, cidadesInteriorOrdem: ["ALH", "MJO"] } };
    const lista = [
      { regional: "RBS", un: "SAL-ESTRATEGIC" },
      { regional: "RBS", un: "ALH-INOVAR" },
    ];
    const c = ProducaoService.colunas(lista, cfg);
    igual(c.map((x) => x.rotulo), ["RBS", "SAL", "BA CAP", "ALH", "BA INT", "SE"]);
  });

  teste("Produção RBS: prefixo RBS sem grupo ganha coluna e aviso, sem entrar em BA INT", () => {
    const cfg = { ...CONFIG, producao: { ...CONFIG.producao, cidadesInteriorOrdem: ["ALH"] } };
    const lista = [
      { regional: "RBS", un: "ALH-INOVAR", st: "pendente" },
      { regional: "RBS", un: "XYZ-PARCEIRO", st: "pendente" },
    ];
    const q = ProducaoService.montar(lista, "TODOS", cfg);
    const qtd = (rotulo) => q.colunas.find((x) => x.rotulo === rotulo).itens.length;
    igual([q.colunas.map((x) => x.rotulo), qtd("RBS"), qtd("BA INT"), qtd("XYZ"), q.prefixosSemGrupo], [["RBS", "BA CAP", "ALH", "BA INT", "SE", "XYZ"], 2, 1, 1, ["XYZ"]]);
  });

  teste("Produção RBS: arquivo nacional continua limitado ao escopo regional RBS", () => {
    const cfg = { ...CONFIG, producao: { ...CONFIG.producao, cidadesInteriorOrdem: ["ALH"] } };
    const lista = [
      { regional: "RBS", un: "ALH-INOVAR", st: "pendente" },
      { regional: "RSC", un: "RJO-PARCEIRO", st: "pendente" },
      { regional: "RMG", un: "BHZ-PARCEIRO", st: "pendente" },
    ];
    const q = ProducaoService.montar(lista, "TODOS", cfg);
    igual([q.atividades.length, q.colunas.map((x) => x.rotulo), q.prefixosSemGrupo], [1, ["RBS", "BA CAP", "ALH", "BA INT", "SE"], []]);
  });

  teste("Produção RBS: responsabilidade reutiliza códigos/equipes, mantém 106 Comercial e desconhecido em Outros", () => {
    igual(
      [
        ProducaoService.responsabilidade("106 - CLIENTE AUSENTE", CONFIG),
        ProducaoService.responsabilidade("302 - DESISTENCIA", CONFIG),
        ProducaoService.responsabilidade("305 - RUA NAO CABEADA", CONFIG),
        ProducaoService.responsabilidade("135 - FALTA EQUIPE MDU", CONFIG),
        ProducaoService.responsabilidade("134 - ADEQUACAO MDU", CONFIG),
        ProducaoService.responsabilidade("203 - REDE EXTERNA", CONFIG),
        ProducaoService.responsabilidade("126 - SITUACAO PONTUAL DE RISCO", CONFIG),
        ProducaoService.responsabilidade("999 - NAO MAPEADO", CONFIG),
        ProducaoService.responsabilidade("DES", CONFIG),
      ],
      ["comercial", "comercial", "comercial", "tecnica", "tecnica", "tecnica", "tecnica", "outros", "outros"],
    );
  });

  // ---------- Pasta compartilhada ----------
  testeAsync("Pasta: erro passageiro do OneDrive (InvalidStateError) não desconecta e a gravação tenta de novo", async () => {
    const pasta = new PastaToaClass();
    let falhas = 2;
    let gravado = "";
    const erroOneDrive = () => Object.assign(new Error("An operation that depends on state cached in an interface object was made but the state had changed since it was read from disk."), { name: "InvalidStateError" });
    pasta.dir = {
      name: "teste",
      getFileHandle: async () => ({
        createWritable: async () => ({
          write: async (c) => { gravado = c; },
          close: async () => { if (falhas-- > 0) throw erroOneDrive(); },
        }),
      }),
    };
    pasta.estado = "conectado";
    await pasta._gravar("x.json", "{}");
    pasta._tratarErro(erroOneDrive());
    const passageiro = pasta.estado;
    pasta._tratarErro(Object.assign(new Error("sumiu"), { name: "NotFoundError" }));
    igual([gravado, falhas, passageiro, pasta.estado], ["{}", -1, "conectado", "erro"]);
  });
  teste("Versões: 1.9 < 2.0 e 1.10 > 1.9 (comparação por número)", () => {
    igual([PastaToaClass.versaoMenor("1.9", "2.0"), PastaToaClass.versaoMenor("1.10", "1.9"), PastaToaClass.versaoMenor("", "2.0")], [true, false, true]);
  });

  // ---------- Mostra o resultado ----------
  window.resultadoTestes = resultados;
  window.testesProntos = Promise.all(pendentes).then(mostrar);
  function mostrar() {
  const alvo = typeof document !== "undefined" && document.getElementById("resultado");
  if (alvo) {
    const ok = resultados.filter((r) => r.ok).length;
    alvo.innerHTML =
      `<p class="resumo ${ok === resultados.length ? "tudo-ok" : "falhou"}">${ok} de ${resultados.length} testes passaram</p>` +
      `<ul>${resultados
        .map((r) => `<li class="${r.ok ? "ok" : "erro"}">${r.ok ? "✔" : "✖"} ${escapeHtml(r.nome)}${r.ok ? "" : `<br><small>${escapeHtml(r.erro)}</small>`}</li>`)
        .join("")}</ul>`;
  }
  }
})();
