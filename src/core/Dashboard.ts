// CONVERTIDO para TypeScript a partir do Farol v7.03 (js/services/Dashboard.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { BacklogService } from "./BacklogService";
import { BaseParceiros } from "./BaseParceiros";
import { CONFIG } from "./config";
import { Historico } from "./Historico";
import { PastaToa } from "./PastaToa";
import { QuebraService } from "./QuebraService";
import { ToaStorage } from "./ToaStorage";
/**
 * Dashboard — resumo diário para a página DASHBOARD (produtividade dia a dia).
 *
 * A cada arquivo do TOA importado, guarda um resumo do DIA (vale o arquivo gerado
 * mais tarde no dia), só da regional principal, agrupado por:
 *   segmentos (máscara), classe, U.N, login, credenciada (sim/não) e turno.
 * Com isso a página monta o mês inteiro e aplica os filtros (classe, U.N, login)
 * sem precisar dos arquivos do TOA de cada dia.
 *
 * Regras (iguais à planilha da equipe):
 *  - PRODUTIVO = atividade com código de baixa 409 (dashboard.codigosProdutivos);
 *  - IMPRODUTIVO = qualquer outro código de baixa; sem código não entra;
 *  - atividades canceladas não contam;
 *  - credenciada = Tipo de Atividade "Retorno Credenciada" (dashboard.atividadesCredenciada);
 *  - turno pelo HORÁRIO (não pela janela): manhã < 12h, tarde 1 de 12h a 15h, tarde 2 >= 15h.
 *
 * Formato: { formato, versao, dias: { "AAAA-MM-DD": { dia, geradoEm, linhas: [...] } } }
 *   linha = [máscara, classe, U.N, login, cred, turno, total, produtivas, improdutivas, { código: qtd },
 *            { endereço de alarme: [atividades, fora da regra de acesso, produtivas, improdutivas] }]
 *            { janela: [atividades, produtivas, improdutivas] },
 *            [concluídas, quebras, soma dos minutos (início→fim), atividades com início e fim,
 *             1º início do dia (min), último fim do dia (min), iniciadas dentro da janela, iniciadas],
 *            { status no fim do dia: qtd },
 *            { parceiro: [atividades, produtivas, improdutivas] },
 *            { cidade: [atividades, produtivas, improdutivas, concluídas, quebras] }, ...,
 *            [21] { código do vendedor: [concluídas, quebras, { código de baixa da quebra: qtd }] }]
 *   O vendedor (v7.03, dia.v = 10) é só o CÓDIGO (BaseParceiros.codigoVendedor); o nome fica na
 *   base só-Adm do Farol (a v2 nunca mostra). Não entra na chave da linha (cada venda tem um
 *   vendedor: viraria uma linha por atividade); fica contado dentro da linha, como a cidade.
 *   dia.v = 2: o dia já tem os endereços de alarme (v6.1); v = 3: também as janelas (v6.8);
 *   v = 4: também QB%, tempos, pontualidade, status e parceiro (v6.9); v = 5: também a cidade (v6.10).
 *   Dias antigos não têm; importando de novo o mesmo arquivo do TOA, o dia é refeito com eles.
 */
class Dashboard {
  static _publicado: string;
  static get FORMATO() {
    return "quebra-agenda-dashboard";
  }
  static get VERSAO() {
    return 1;
  }
  static get TURNOS() {
    return [
      { id: 0, rotulo: "Manhã" },
      { id: 1, rotulo: "Tarde 1" },
      { id: 2, rotulo: "Tarde 2" },
    ];
  }

  /** Regras (js/config.js -> dashboard); sem a linha no config.js valem estes padrões. */
  static conf(cfg: Dicionario = typeof CONFIG !== "undefined" ? CONFIG : {}) {
    return {
      dias: 365, // dias guardados (um arquivo mais novo do mesmo dia substitui o dia)
      contratosDias: 30, // dias que guardam a LISTA de contratos por técnico (detalhe pesa; o agregado fica os "dias" todos)
      maxContratosDia: 25000, // teto de contratos guardados por dia (segurança de tamanho)
      codigosProdutivos: ["409"],
      atividadesCredenciada: ["Retorno Credenciada"],
      metaProdutivoPct: 80, // META TOTAL ORÇADO (%) — linha do gráfico de produtividade
      metaProducaoTecnico: 3, // META PRODUÇÃO / TÉCNICO
      turnoPor: "intervalo", // "intervalo" (Intervalo de Tempo agendado) ou "inicio" (hora em que começou)
      turnoTarde1: 12, // a partir de 12h = tarde 1
      turnoTarde2: 15, // a partir de 15h = tarde 2
      maxCodigos: 10, // códigos de improdutivo mostrados (o resto vira "Outros")
      gruposClasse: [
        { rotulo: "Classe 1 e 3", classes: ["1", "3"] },
        { rotulo: "Classe 15", classes: ["15"] },
      ],
      ...((cfg && cfg.dashboard) || {}),
    };
  }

  static vazio() {
    return { formato: this.FORMATO, versao: this.VERSAO, dias: {} };
  }

  /** "Classe 1, Classe 1 (PME)" -> "1"; "Classe 5 (PME)" -> "5"; vazio -> "" */
  static classeDe(cap: any) {
    const m = /classe\s*(\d+)/i.exec(String(cap || ""));
    return m ? m[1] : "";
  }

  /** 0 manhã, 1 tarde 1, 2 tarde 2, -1 sem horário */
  static turnoDe(a: Dicionario, conf = this.conf()) {
    const hora = (t: any) => {
      const m = /^(\d{1,2}):\d{2}/.exec(String(t || ""));
      return m ? Number(m[1]) : null;
    };
    const h = conf.turnoPor === "inicio" ? hora(a.ini) ?? hora(a.janelaHora) : hora(a.janelaHora) ?? hora(a.ini);
    if (h === null) return -1;
    return h >= conf.turnoTarde2 ? 2 : h >= conf.turnoTarde1 ? 1 : 0;
  }

  /** "08:10" -> 490 (minutos do dia), ou null */
  static minutos(t: any) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  /**
   * Quem responde pela improdutiva, pelo código de baixa: a equipe da tabela de quebras
   * técnicas (js/codigos-tecnicos.js: REDES, MDU, COMERCIAL...) ou "AGENDAMENTO" (cliente / agenda)".
   */
  static responsavel(cb: string, tabela: Dicionario = typeof BacklogService !== "undefined" ? BacklogService.tabela() : {}) {
    const cod = typeof BacklogService !== "undefined" ? BacklogService.codigoDe(cb) : "";
    const eqs = cod && tabela[cod];
    if (!eqs || !eqs.length) return "AGENDAMENTO";
    const e = (BacklogService.EQUIPES || []).find((x) => x.id === eqs[0]);
    return e ? e.rotulo : eqs[0];
  }

  /** Improdutivas por responsável: { "REDES": 12, "AGENDAMENTO": 30, ... } */
  static porResponsavel(codigos: any) {
    const tabela = typeof BacklogService !== "undefined" ? BacklogService.tabela() : {};
    const out: Dicionario = {};
    for (const [c, q] of Object.entries<any>(codigos || {})) {
      const r = this.responsavel(c, tabela);
      out[r] = (out[r] || 0) + q;
    }
    return out;
  }

  // Área responsável pela improdutiva, pela equipe do código (js/codigos-tecnicos.js):
  // "tecnica" = REDES/MDU/IMPLANTACAO/INSTALACAO · "comercial" = COMERCIAL · "cliente" = resto + CANCELAMENTO
  static get AREA_TECNICA() {
    return new Set(["REDES", "MDU", "IMPLANTACAO", "INSTALACAO"]);
  }
  static areaDoCodigo(cb: string, tabela: Dicionario = typeof BacklogService !== "undefined" ? BacklogService.tabela() : {}) {
    const cod = typeof BacklogService !== "undefined" ? BacklogService.codigoDe(cb) : "";
    const eqs = (cod && tabela[cod]) || [];
    if (eqs.some((e: string) => this.AREA_TECNICA.has(e))) return "tecnica";
    if (eqs.includes("COMERCIAL")) return "comercial";
    return "cliente";
  }

  static ehProdutivo(cb: string, conf = this.conf()) {
    const cod = BacklogService.codigoDe(cb);
    return conf.codigosProdutivos.map(String).includes(cod);
  }

  /** Resumo do dia a partir das atividades já tratadas (sem as repetidas). */
  static resumir(retrato: Dicionario, atividades: any, cfg: Dicionario = CONFIG, opcoes: Dicionario = {}) {
    const conf = this.conf(cfg);
    const dia = Historico.diaIso(retrato.dataRef, retrato.arquivo && retrato.arquivo.modificadoEm);
    if (!dia) return null;
    const segs = cfg.segmentos.filter((s: any) => s.segmentacao || s.tiposOS || s.tiposAtividade || s.capacidade);
    const cred = new Set(conf.atividadesCredenciada.map((x: any) => String(x).toUpperCase()));
    const grupos = new Map<any, any>();
    // Lista de contratos por técnico (v6.22): para o detalhe "Contratos atendidos".
    // Compacta: [segMascara, login, contrato, cidade, endereço, atividade, status, código].
    const contratos = [];
    const maxContratos = conf.maxContratosDia || 25000;
    for (const a of atividades) {
      if (a.regional !== cfg.regiao || a.st === "cancelado") continue;
      let mascara = 0;
      segs.forEach((s: any, i: any) => {
        if (QuebraService.aplicarSegmento([a], s, { porOS: false }).length) mascara |= 1 << i;
      });
      const linhaCred = cred.has(String(a.ativ || "").toUpperCase()) ? 1 : 0;
      const turno = this.turnoDe(a, conf);
      // dimensões que viram filtro no Dashboard (v8): cidade, parceiro e canal entram na chave da linha
      const cidCh = String(a.cid || "").trim().toUpperCase().slice(0, 60) || "(sem cidade)";
      const parcCh = String(a.parceiro || "").slice(0, 80) || "(sem parceiro)";
      // v7.06: o "canal" do Dashboard passa a ser o GRUPO (coluna AJ): cada grupo local, e os
      // remotos (Receptivo, Ativo, DAC, Canais Eletrônicos...) juntos em "REMOTOS"
      const canalCh = String(a.grupo || a.canal || "").slice(0, 40) || "(sem canal)";
      const k = `${mascara}|${this.classeDe(a.cap)}|${a.un || ""}|${a.login || ""}|${linhaCred}|${turno}|${cidCh}|${parcCh}|${canalCh}`;
      let g = grupos.get(k);
      if (!g) {
        g = [mascara, this.classeDe(a.cap), a.un || "", a.login || "", linhaCred, turno, 0, 0, 0, {}, {}, {}, [0, 0, 0, 0, -1, -1, 0, 0, 0, 0], {}, {}, {}, {}, {}, cidCh, parcCh, canalCh, {}];
        grupos.set(k, g);
      }
      g[6]++;
      // guarda o contrato do técnico (quem tem login e contrato) para o detalhe "Contratos atendidos"
      if (a.login && a.ctr && contratos.length < maxContratos) {
        contratos.push([
          mascara,
          String(a.login).slice(0, 30),
          String(a.ctr).slice(0, 40),
          String(a.cid || "").slice(0, 60),
          String(a.endCompleto || "").slice(0, 120),
          String(a.ativ || "").slice(0, 60),
          String(a.st || "").slice(0, 20),
          String(a.cb || "").slice(0, 80),
        ]);
      }
      const prod = a.cb ? this.ehProdutivo(a.cb, conf) : false;
      if (a.cb) {
        if (prod) g[7]++;
        else {
          g[8]++;
          const cod = String(a.cb).slice(0, 80);
          g[9][cod] = (g[9][cod] || 0) + 1;
        }
      }
      // QB%, tempos e pontualidade (v6.9)
      const x = g[12];
      if (a.concl) x[0]++;
      if (a.quebra) x[1]++;
      // horários REAIS: para pendente/em rota o TOA traz o início PREVISTO, que não conta
      const comecou = a.concl || a.st === "iniciado" || a.st === "não concluído";
      const ini = comecou ? this.minutos(a.ini) : null;
      const fim = a.concl ? this.minutos(a.fim) : null; // fim só de quem terminou
      if (ini !== null && fim !== null && fim > ini && fim - ini <= 720) {
        x[2] += fim - ini;
        x[3]++;
      }
      if (ini !== null) {
        if (x[4] < 0 || ini < x[4]) x[4] = ini;
        const jm = /^\s*(\d{1,2})\s*-\s*(\d{1,2})/.exec(a.janela || "");
        if (jm) {
          x[7]++;
          if (ini >= Number(jm[1]) * 60 && ini <= Number(jm[2]) * 60) x[6]++;
        }
      }
      if (fim !== null && fim > x[5]) x[5] = fim;
      // tempo de deslocamento (em rota): soma e contagem por linha (v6.14)
      const dz = this.minutos(a.desloc);
      if (dz !== null && dz > 0 && dz <= 600) {
        x[8] += dz;
        x[9]++;
      }
      // por janela (do técnico/linha): atividades e início da 1ª atividade real (v6.14)
      const janTec = String(a.janela || "").replace(/\s+/g, " ").trim().slice(0, 20) || "(sem janela)";
      const jt = (g[17][janTec] = g[17][janTec] || [0, -1]);
      jt[0]++;
      if (ini !== null && (jt[1] < 0 || ini < jt[1])) jt[1] = ini;
      const st = String(a.st || "").slice(0, 20);
      if (st) g[13][st] = (g[13][st] || 0) + 1;
      if (a.parceiro) {
        const pa = (g[14][String(a.parceiro).slice(0, 80)] = g[14][String(a.parceiro).slice(0, 80)] || [0, 0, 0]);
        pa[0]++;
        if (a.cb) pa[prod ? 1 : 2]++;
      }
      // por vendedor (v7.03): concluídas, quebras e os códigos das quebras (para o "ofensor")
      if (a.vendedor && (a.concl || a.quebra)) {
        const pv = (g[21][a.vendedor] = g[21][a.vendedor] || [0, 0, {}]);
        if (a.concl) pv[0]++;
        if (a.quebra) {
          pv[1]++;
          const c = String(a.cb || "").slice(0, 80) || (a.saiuDaAgenda ? "(saiu da agenda)" : a.st === "cancelado" ? "(cancelada)" : "(sem código)");
          pv[2][c] = (pv[2][c] || 0) + 1;
        }
      }
      // por cidade: atividades, produtivas, improdutivas, concluídas e quebras (v6.10)
      const cid = cidCh;
      const pc = (g[15][cid] = g[15][cid] || [0, 0, 0, 0, 0]);
      pc[0]++;
      if (a.cb) pc[prod ? 1 : 2]++;
      if (a.concl) pc[3]++;
      if (a.quebra) pc[4]++;
      // por node: atividades, concluídas, quebras e os códigos das quebras (v6.13)
      const node = String(a.node || "").trim().slice(0, 40) || "(sem node)";
      const pn = (g[16][node] = g[16][node] || [0, 0, 0, {}, cid]); // [total, concl, quebras, {cod}, cidade]
      pn[0]++;
      if (a.concl) pn[1]++;
      if (a.quebra) {
        pn[2]++;
        const c = a.cb || "(sem código)";
        pn[3][c] = (pn[3][c] || 0) + 1;
      }
      const jan = String(a.janela || "").replace(/\s+/g, " ").trim().slice(0, 20) || "(sem janela)";
      const pj = (g[11][jan] = g[11][jan] || [0, 0, 0]);
      pj[0]++;
      if (a.cb) pj[prod ? 1 : 2]++;
      if (a.alarme) {
        const al = (g[10][a.alarme] = g[10][a.alarme] || [0, 0, 0, 0]);
        al[0]++;
        if (a.alarmeFora) al[1]++;
        if (a.cb) al[prod ? 2 : 3]++;
      }
    }
    // guarda só os nodes que tiveram quebra no dia (o resto sairia enorme e sem uso aqui)
    const nodesComQuebra = new Set<any>();
    for (const g of grupos.values()) for (const [nd, v] of Object.entries<any>(g[16])) if (v[2] > 0) nodesComQuebra.add(nd);
    for (const g of grupos.values()) for (const nd of Object.keys(g[16])) if (!nodesComQuebra.has(nd)) delete g[16][nd];
    return {
      dia,
      v: 10, // v9 (v6.23): "contratos" (lista por técnico); v10 (v7.03): vendedor. Força regravar ao reanexar
      geradoEm: (retrato.arquivo && retrato.arquivo.modificadoEm) || Date.now(),
      // v7.03: data da base de parceiros usada (canal/parceiro/vendedor). Importar a base de
      // novo refaz o dia com o MESMO arquivo do TOA (desempate em mesclar)
      baseEm: Number(opcoes.baseEm) || 0,
      segmentos: segs.map((s: any) => s.id),
      linhas: [...grupos.values()],
      contratos,
    };
  }

  /** Junta dois históricos: em cada dia vale o arquivo gerado mais tarde. */
  static mesclar(a: Dicionario | null, b: Dicionario | null) {
    const dias: Dicionario = {};
    for (const h of [a, b]) {
      if (!h || !h.dias) continue;
      for (const [dia, r] of Object.entries<any>(h.dias)) {
        const atual = dias[dia];
        const g = (x: any) => x.geradoEm || 0;
        // vale o arquivo mais novo; no mesmo arquivo, o resumo mais completo (v2 tem os alarmes)
        const v = (x: any) => x.v || 1;
        if (!atual || g(r) > g(atual) || (g(r) === g(atual) && (v(r) > v(atual) || (v(r) === v(atual) && (r.baseEm || 0) > (atual.baseEm || 0))))) dias[dia] = r;
      }
    }
    return { formato: this.FORMATO, versao: this.VERSAO, dias };
  }

  static adicionar(h: any, resumo: Dicionario) {
    return resumo ? this.mesclar(h || this.vazio(), { dias: { [resumo.dia]: resumo } }) : h || this.vazio();
  }

  static podar(h: Dicionario, dias = this.conf().dias, hoje = new Date()) {
    const limite = new Date(hoje.getTime() - dias * 86400000).toISOString().slice(0, 10);
    // a lista de contratos (pesada) só fica nos últimos "contratosDias"; o agregado fica os "dias" todos
    const diasCtr = this.conf().contratosDias || 30;
    const limiteCtr = new Date(hoje.getTime() - diasCtr * 86400000).toISOString().slice(0, 10);
    const out: Dicionario = {};
    for (const [d, r] of Object.entries<any>(h.dias)) {
      if (d < limite) continue;
      if (r && r.contratos && d < limiteCtr) {
        const { contratos, ...semContratos } = r; // tira a lista pesada dos dias antigos
        out[d] = semContratos;
      } else out[d] = r;
    }
    return { ...h, dias: out };
  }

  /** Confere um histórico lido da pasta ou do navegador. Devolve o histórico limpo ou null. */
  static validar(h: Dicionario) {
    // v7.14: nome do parceiro limpo como no Painel ("(sem parceiro)" fica como está)
    const nomeParc = (n: any): string => {
      const t = String(n ?? "");
      return !t || t.startsWith("(") ? t : BaseParceiros.nomeParceiroLimpo(t) || t;
    };
    // v7.14: o "canal" dos dias antigos (antes da v7.06) vira o grupo, como nos dias novos
    const grupoCh = (c: any): string => BaseParceiros.grupoDoCanalGuardado(c);
    if (!h || typeof h !== "object" || h.formato !== this.FORMATO || !h.dias || typeof h.dias !== "object") return null;
    const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const num = (v: any) => Math.max(0, Math.floor(Number(v) || 0));
    const txt = (v: string, n: any) => String(v ?? "").slice(0, n);
    const dias: Dicionario = {};
    for (const [dia, r] of Object.entries<any>(h.dias)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > amanha || !r || !Array.isArray(r.linhas)) continue;
      const linhas = [];
      for (const l of r.linhas.slice(0, 20000)) {
        if (!Array.isArray(l)) continue;
        const cods: Dicionario = {};
        if (l[9] && typeof l[9] === "object") {
          let n = 0;
          for (const [c, q] of Object.entries<any>(l[9])) {
            if (++n > 200 || c === "__proto__" || c === "constructor" || c === "prototype") continue;
            cods[txt(c, 80)] = num(q);
          }
        }
        const alarmes: Dicionario = {};
        if (l[10] && typeof l[10] === "object") {
          let n = 0;
          for (const [nome, q] of Object.entries<any>(l[10])) {
            if (++n > 100 || nome === "__proto__" || nome === "constructor" || nome === "prototype" || !Array.isArray(q)) continue;
            alarmes[txt(nome, 80)] = [num(q[0]), num(q[1]), num(q[2]), num(q[3])];
          }
        }
        const janelas: Dicionario = {};
        if (l[11] && typeof l[11] === "object") {
          let n = 0;
          for (const [j, q] of Object.entries<any>(l[11])) {
            if (++n > 60 || j === "__proto__" || j === "constructor" || j === "prototype" || !Array.isArray(q)) continue;
            janelas[txt(j, 20)] = [num(q[0]), num(q[1]), num(q[2])];
          }
        }
        const ex = Array.isArray(l[12]) ? l[12] : [];
        const minOuMenos1 = (v: any) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : -1);
        const extra = [num(ex[0]), num(ex[1]), num(ex[2]), num(ex[3]), minOuMenos1(ex[4]), minOuMenos1(ex[5]), num(ex[6]), num(ex[7]), num(ex[8]), num(ex[9])];
        const janTec: Dicionario = {};
        if (l[17] && typeof l[17] === "object")
          for (const [k, q] of Object.entries<any>(l[17]).slice(0, 60)) if (Array.isArray(q) && !["__proto__", "constructor", "prototype"].includes(k)) janTec[txt(k, 20)] = [num(q[0]), minOuMenos1(q[1])];
        const status: Dicionario = {};
        if (l[13] && typeof l[13] === "object") for (const [k, q] of Object.entries<any>(l[13]).slice(0, 20)) if (!["__proto__", "constructor", "prototype"].includes(k)) status[txt(k, 20)] = num(q);
        const parceiros: Dicionario = {};
        if (l[14] && typeof l[14] === "object")
          for (const [k, q] of Object.entries<any>(l[14]).slice(0, 200)) {
            if (!Array.isArray(q) || ["__proto__", "constructor", "prototype"].includes(k)) continue;
            // v7.14: o mesmo nome limpo do Painel (filiais "CLARO SA4022540" → "CLARO S.A"), somando
            const nome = txt(nomeParc(k), 80);
            const ant = parceiros[nome] || [0, 0, 0];
            parceiros[nome] = [ant[0] + num(q[0]), ant[1] + num(q[1]), ant[2] + num(q[2])];
          }
        const cidades: Dicionario = {};
        if (l[15] && typeof l[15] === "object")
          for (const [k, q] of Object.entries<any>(l[15]).slice(0, 300)) if (Array.isArray(q) && !["__proto__", "constructor", "prototype"].includes(k)) cidades[txt(k, 60)] = [num(q[0]), num(q[1]), num(q[2]), num(q[3]), num(q[4])];
        const nodes: Dicionario = {};
        if (l[16] && typeof l[16] === "object")
          for (const [k, q] of Object.entries<any>(l[16]).slice(0, 2000)) {
            if (!Array.isArray(q) || ["__proto__", "constructor", "prototype"].includes(k)) continue;
            const cods2: Dicionario = {};
            if (q[3] && typeof q[3] === "object") for (const [c, n2] of Object.entries<any>(q[3]).slice(0, 60)) if (!["__proto__", "constructor", "prototype"].includes(c)) cods2[txt(c, 80)] = num(n2);
            nodes[txt(k, 40)] = [num(q[0]), num(q[1]), num(q[2]), cods2, txt(q[4], 60)];
          }
        const vendedores: Dicionario = {};
        if (l[21] && typeof l[21] === "object")
          for (const [k, q] of Object.entries<any>(l[21]).slice(0, 2000)) {
            const cod = BaseParceiros.limparCodigoVendedor(k);
            if (!cod || !Array.isArray(q)) continue;
            const cods3: Dicionario = {};
            if (q[2] && typeof q[2] === "object") for (const [c, n3] of Object.entries<any>(q[2]).slice(0, 60)) if (!["__proto__", "constructor", "prototype"].includes(c)) cods3[txt(c, 80)] = num(n3);
            vendedores[cod] = [num(q[0]), num(q[1]), cods3];
          }
        const turno = Number(l[5]);
        linhas.push([num(l[0]), txt(l[1], 5), txt(l[2], 60), txt(l[3], 30), l[4] ? 1 : 0, [0, 1, 2].includes(turno) ? turno : -1, num(l[6]), num(l[7]), num(l[8]), cods, alarmes, janelas, extra, status, parceiros, cidades, nodes, janTec, txt(l[18], 60), txt(nomeParc(l[19]), 80), txt(grupoCh(l[20]), 40), vendedores]);
      }
      dias[dia] = {
        dia,
        v: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(Number(r.v)) ? Number(r.v) : 1,
        geradoEm: Number(r.geradoEm) || 0,
        baseEm: Number(r.baseEm) || 0,
        segmentos: Array.isArray(r.segmentos) ? r.segmentos.map((s: any) => txt(s, 20)).slice(0, 10) : [],
        linhas,
      };
      // lista de contratos por técnico (v6.22): [segMascara, login, contrato, cidade, endereço, atividade, status, código]
      if (Array.isArray(r.contratos) && r.contratos.length) {
        const cts = [];
        for (const c of r.contratos.slice(0, this.conf().maxContratosDia || 25000)) {
          if (!Array.isArray(c) || !c[1] || !c[2]) continue;
          cts.push([num(c[0]), txt(c[1], 30), txt(c[2], 40), txt(c[3], 60), txt(c[4], 120), txt(c[5], 60), txt(c[6], 20), txt(c[7], 80)]);
        }
        if (cts.length) dias[dia].contratos = cts;
      }
    }
    return { formato: this.FORMATO, versao: this.VERSAO, dias };
  }

  static assinatura(h: Dicionario) {
    if (!h) return "";
    return Object.entries<any>(h.dias)
      .map(([d, r]) => `${d}:${r.geradoEm}:${r.v || 1}:${r.baseEm || 0}`)
      .sort()
      .join(",");
  }

  /**
   * Abas do Dashboard: os segmentos do config.js, com PME e Consumo juntos numa aba só
   * ("PME + Consumo"). Cada aba tem ids = os segmentos que ela soma.
   */
  static abas(cfg: Dicionario = CONFIG) {
    const segs = cfg.segmentos || [];
    const temPme = segs.some((s: any) => s.id === "PME");
    const temCons = segs.some((s: any) => s.id === "CONSUMO");
    const abas = [];
    for (const s of segs) {
      // antes do PME, entra a aba combinada "PME + Consumo" (e depois PME e Consumo seguem individuais)
      if (temPme && temCons && s.id === "PME") {
        abas.push({ id: "PME+CONSUMO", rotulo: "PME + Consumo", icone: "fa-briefcase", ids: ["PME", "CONSUMO"] });
      }
      abas.push({ id: s.id, rotulo: s.rotulo, icone: s.icone, ids: [s.id] });
    }
    return abas;
  }

  static aba(id: string, cfg: Dicionario = CONFIG) {
    const abas = this.abas(cfg);
    return abas.find((a) => a.id === id) || abas.find((a) => a.ids.includes(id)) || abas[0];
  }

  /** Linhas de um dia que passam no segmento (ou na aba que junta segmentos) e nos filtros. */
  static linhasFiltradas(r: Dicionario, segId: string, filtros: any = {}) {
    const ids = segId === "TODOS" ? null : segId === "PME+CONSUMO" ? ["PME", "CONSUMO"] : [segId]; // TODOS = sem filtro de segmento
    let mascara = 0;
    for (const id of ids || []) {
      const bit = (r.segmentos || []).indexOf(id);
      if (bit >= 0) mascara |= 1 << bit;
    }
    const { classes, uns, logins, cidades, parceiros, canais } = filtros;
    // cidade/parceiro/canal só existem a partir da v8; se um desses filtros está ativo, o dia antigo não entra
    const temNovo = (cidades && cidades.size) || (parceiros && parceiros.size) || (canais && canais.size);
    if (temNovo && (r.v || 1) < 8) return [];
    return r.linhas.filter(
      (l: any[]) =>
        (!ids || l[0] & mascara) &&
        (!classes || !classes.size || classes.has(l[1])) &&
        (!uns || !uns.size || uns.has(l[2])) &&
        (!logins || !logins.size || logins.has(l[3])) &&
        (!cidades || !cidades.size || cidades.has(l[18])) &&
        (!parceiros || !parceiros.size || parceiros.has(l[19])) &&
        (!canais || !canais.size || canais.has(l[20])),
    );
  }

  /**
   * Contratos atendidos por um técnico no período (dias + segmento da aba).
   * Devolve [{ dia, ctr, cid, end, ativ, st, cb }] — só dos dias que ainda guardam a lista
   * (os últimos conf().contratosDias). Linha compacta: [segMascara, login, ctr, cid, end, ativ, st, cb].
   */
  static contratosDoTecnico(h: Dicionario, dias: any, segId: string, login: any) {
    if (!h || !h.dias || !login) return [];
    const out = [];
    for (const d of dias) {
      const r = h.dias[d];
      if (!r || !Array.isArray(r.contratos)) continue;
      const ids = segId === "TODOS" ? null : segId === "PME+CONSUMO" ? ["PME", "CONSUMO"] : [segId];
      let mascara = 0;
      for (const id of ids || []) {
        const bit = (r.segmentos || []).indexOf(id);
        if (bit >= 0) mascara |= 1 << bit;
      }
      for (const c of r.contratos) {
        if (c[1] !== login) continue;
        if (ids && !(c[0] & mascara)) continue;
        out.push({ dia: d, ctr: c[2], cid: c[3], end: c[4], ativ: c[5], st: c[6], cb: c[7] });
      }
    }
    return out;
  }

  /** O período guarda a lista de contratos? (só os últimos conf().contratosDias). */
  static temContratos(h: Dicionario, dias: any[]) {
    if (!h || !h.dias) return false;
    return dias.some((d: any) => h.dias[d] && Array.isArray(h.dias[d].contratos) && h.dias[d].contratos.length);
  }

  /** Números de um dia (segmento + filtros) para os gráficos. */
  static numerosDoDia(r: any, segId: any, filtros: Dicionario | null) {
    const ls = this.linhasFiltradas(r, segId, filtros);
    const tec = new Set<any>();
    const tecSemCred = new Set<any>();
    const n: Dicionario = { total: 0, prod: 0, improd: 0, prodSemCred: 0, codigos: {} };
    for (const l of ls) {
      n.total += l[6];
      n.prod += l[7];
      n.improd += l[8];
      if (!l[4]) n.prodSemCred += l[7];
      if (l[3]) {
        tec.add(l[3]);
        if (!l[4]) tecSemCred.add(l[3]);
      }
      for (const [c, q] of Object.entries<any>(l[9])) n.codigos[c] = (n.codigos[c] || 0) + q;
    }
    n.tecnicos = tec.size;
    n.tecnicosSemCred = tecSemCred.size;
    const baixas = n.prod + n.improd;
    n.pctProdutivo = baixas ? (n.prod * 100) / baixas : null;
    n.producaoTecnico = n.tecnicos ? n.prod / n.tecnicos : null;
    n.producaoTecnicoSemCred = n.tecnicosSemCred ? n.prodSemCred / n.tecnicosSemCred : null;
    n.atividadeTecnico = n.tecnicos ? n.total / n.tecnicos : null;
    return n;
  }

  /**
   * Quebras por node num dia (segmento + filtros): só os nodes que tiveram quebra.
   * { temDado, nodes: { node: { total, concl, quebras, codigos } } }
   */
  static nodesDoDia(r: Dicionario, segId: any, filtros: Dicionario | null) {
    const out: Dicionario = { temDado: (r.v || 1) >= 6, nodes: {} };
    for (const l of this.linhasFiltradas(r, segId, filtros)) {
      for (const [nd, q] of Object.entries<any>(l[16] || {})) {
        const x = (out.nodes[nd] = out.nodes[nd] || { total: 0, concl: 0, quebras: 0, codigos: {}, cidade: "" });
        x.total += q[0];
        x.concl += q[1];
        x.quebras += q[2];
        if (!x.cidade && q[4]) x.cidade = q[4];
        for (const [c, n] of Object.entries<any>(q[3] || {})) x.codigos[c] = (x.codigos[c] || 0) + n;
      }
    }
    return out;
  }

  /** Códigos das quebras de um dia (segmento + filtros): { "106 - CLIENTE AUSENTE": 12, ... } */
  static codigosDasQuebras(r: any, segId: any, filtros?: Dicionario | null) {
    const out: Dicionario = {};
    for (const l of this.linhasFiltradas(r, segId, filtros))
      for (const q of Object.values<any>(l[16] || {})) for (const [c, n] of Object.entries<any>(q[3] || {})) out[c] = (out[c] || 0) + n;
    return out;
  }

  /**
   * Quebras por canal ou por parceiro nos dias (a partir da v8, quando passaram a ser guardados):
   * { linhas: [{ nome, concl, quebras, qb, codigos }], semNome, diasComDado, diasSemDado }
   * campo: "canal" | "parceiro". Da que tem mais quebras para a que tem menos.
   */
  static quemQuebra(h: Dicionario, dias: any[], segId: any, filtros: Dicionario | null, campo: string) {
    const i = campo === "canal" ? 20 : 19;
    const com = dias.filter((d: any) => (h.dias[d].v || 1) >= 8);
    const soma = new Map<any, any>();
    for (const d of com)
      for (const l of this.linhasFiltradas(h.dias[d], segId, filtros)) {
        const nome = !l[i] || l[i] === `(sem ${campo})` ? "" : l[i];
        let s = soma.get(nome);
        if (!s) soma.set(nome, (s = { nome, concl: 0, quebras: 0, codigos: {} }));
        s.concl += l[12][0];
        s.quebras += l[12][1];
        for (const q of Object.values<any>(l[16] || {})) for (const [c, n] of Object.entries<any>(q[3] || {})) s.codigos[c] = (s.codigos[c] || 0) + n;
      }
    const semNome = soma.get("")?.quebras || 0;
    soma.delete("");
    const linhas = [...soma.values()]
      .map((s) => ({ ...s, qb: s.concl ? (s.quebras * 100) / s.concl : null }))
      .sort((a, b) => b.quebras - a.quebras || (b.qb ?? -1) - (a.qb ?? -1) || a.nome.localeCompare(b.nome, "pt-BR"));
    return { linhas, semNome, diasComDado: com.length, diasSemDado: dias.length - com.length };
  }

  /**
   * Quebras por vendedor nos dias (v7.03, dias guardados com dia.v >= 10): mesmo formato de
   * quemQuebra(); "nome" é o CÓDIGO do vendedor (no Farol a tela troca pelo nome, só no modo Adm;
   * a v2 não usa).
   */
  static quemQuebraVendedor(h: Dicionario, dias: any[], segId: any, filtros: Dicionario | null) {
    const com = dias.filter((d: any) => (h.dias[d].v || 1) >= 10);
    const soma = new Map<string, any>();
    for (const d of com)
      for (const l of this.linhasFiltradas(h.dias[d], segId, filtros))
        for (const [cod, q] of Object.entries<any>(l[21] || {})) {
          let s = soma.get(cod);
          if (!s) soma.set(cod, (s = { nome: cod, concl: 0, quebras: 0, codigos: {} }));
          s.concl += q[0];
          s.quebras += q[1];
          for (const [c, n] of Object.entries<any>(q[2] || {})) s.codigos[c] = (s.codigos[c] || 0) + n;
        }
    const linhas = [...soma.values()]
      .map((s) => ({ ...s, qb: s.concl ? (s.quebras * 100) / s.concl : null }))
      .sort((a, b) => b.quebras - a.quebras || (b.qb ?? -1) - (a.qb ?? -1) || a.nome.localeCompare(b.nome, "pt-BR"));
    return { linhas, semNome: 0, diasComDado: com.length, diasSemDado: dias.length - com.length };
  }

  /** Por cidade num dia (segmento + filtros): { temDado, cidades: { cidade: { total, prod, improd, concl, quebras } } } */
  static cidadesDoDia(r: Dicionario, segId: any, filtros: Dicionario | null) {
    const out: Dicionario = { temDado: (r.v || 1) >= 5, cidades: {} };
    for (const l of this.linhasFiltradas(r, segId, filtros)) {
      for (const [c, q] of Object.entries<any>(l[15] || {})) {
        const x = (out.cidades[c] = out.cidades[c] || { total: 0, prod: 0, improd: 0, concl: 0, quebras: 0 });
        x.total += q[0];
        x.prod += q[1];
        x.improd += q[2];
        x.concl += q[3];
        x.quebras += q[4];
      }
    }
    return out;
  }

  /**
   * Métricas novas de um dia (v6.9): QB%, tempos, pontualidade, status e parceiro.
   * temDado = false nos dias guardados antes.
   */
  static extrasDoDia(r: Dicionario, segId: any, filtros: Dicionario | null) {
    const o: Dicionario = { temDado: (r.v || 1) >= 4, total: 0, concl: 0, quebras: 0, durSoma: 0, durN: 0, noHorario: 0, comInicio: 0, status: {}, parceiros: {} };
    for (const l of this.linhasFiltradas(r, segId, filtros)) {
      o.total += l[6];
      const x = l[12] || [];
      o.concl += x[0] || 0;
      o.quebras += x[1] || 0;
      o.durSoma += x[2] || 0;
      o.durN += x[3] || 0;
      o.noHorario += x[6] || 0;
      o.comInicio += x[7] || 0;
      for (const [st, q] of Object.entries<any>(l[13] || {})) o.status[st] = (o.status[st] || 0) + q;
      for (const [p, q] of Object.entries<any>(l[14] || {})) {
        const s = (o.parceiros[p] = o.parceiros[p] || { total: 0, prod: 0, improd: 0 });
        s.total += q[0];
        s.prod += q[1];
        s.improd += q[2];
      }
    }
    o.qb = o.concl ? (o.quebras * 100) / o.concl : null;
    return o;
  }

  /**
   * Produtivas e improdutivas por JANELA de um dia (segmento + filtros):
   * { temDado, janelas: { "08 - 12": { total, prod, improd } } }. temDado = false nos dias de antes.
   */
  static janelasDoDia(r: Dicionario, segId: any, filtros: Dicionario | null) {
    const out: Dicionario = { temDado: (r.v || 1) >= 3, janelas: {} };
    for (const l of this.linhasFiltradas(r, segId, filtros)) {
      for (const [j, q] of Object.entries<any>(l[11] || {})) {
        const x = (out.janelas[j] = out.janelas[j] || { total: 0, prod: 0, improd: 0 });
        x.total += q[0];
        x.prod += q[1];
        x.improd += q[2];
      }
    }
    return out;
  }

  /**
   * Endereços de alarme de um dia (segmento + filtros):
   * { temDado, total, fora, prod, improd, locais: { nome: { total, fora, prod, improd } } }
   * temDado = false nos dias resumidos antes da v6.1.
   */
  static alarmesDoDia(r: Dicionario, segId: any, filtros: Dicionario | null) {
    const out: Dicionario = { temDado: (r.v || 1) >= 2, total: 0, fora: 0, prod: 0, improd: 0, locais: {} };
    for (const l of this.linhasFiltradas(r, segId, filtros)) {
      for (const [nome, q] of Object.entries<any>(l[10] || {})) {
        const x = (out.locais[nome] = out.locais[nome] || { total: 0, fora: 0, prod: 0, improd: 0 });
        x.total += q[0];
        x.fora += q[1];
        x.prod += q[2];
        x.improd += q[3];
        out.total += q[0];
        out.fora += q[1];
        out.prod += q[2];
        out.improd += q[3];
      }
    }
    return out;
  }

  /**
   * Quadro do dia por U.N e turno (contratos, técnicos e média contratos ÷ técnico),
   * só das classes do grupo. Devolve { uns: [{ un, tecnicos, turnos: [{contratos, tecnicos, media}], total }], total }
   */
  static quadroDoDia(r: any, segId: any, filtros: Dicionario | null, classesGrupo: any[]) {
    const grupo = new Set(classesGrupo.map(String));
    const ls = this.linhasFiltradas(r, segId, filtros).filter((l: any[]) => grupo.has(l[1]));
    const porUn = new Map<any, any>();
    const novo = () => ({ contratos: 0, tecnicos: new Set<any>() });
    const tot = { turnos: [novo(), novo(), novo()], total: novo() };
    for (const l of ls) {
      let u = porUn.get(l[2]);
      if (!u) porUn.set(l[2], (u = { un: l[2] || "(sem U.N)", turnos: [novo(), novo(), novo()], total: novo() }));
      for (const alvo of [u, tot]) {
        if (l[5] >= 0) {
          alvo.turnos[l[5]].contratos += l[6];
          if (l[3]) alvo.turnos[l[5]].tecnicos.add(l[3]);
        }
        alvo.total.contratos += l[6];
        if (l[3]) alvo.total.tecnicos.add(l[3]);
      }
    }
    const fechar = (x: Dicionario) => ({ contratos: x.contratos, tecnicos: x.tecnicos.size, media: x.tecnicos.size ? x.contratos / x.tecnicos.size : null });
    const uns = [...porUn.values()]
      .map((u) => ({ un: u.un, turnos: u.turnos.map(fechar), total: fechar(u.total) }))
      .sort((a, b) => b.total.contratos - a.total.contratos || a.un.localeCompare(b.un));
    return { uns, total: { turnos: tot.turnos.map(fechar), total: fechar(tot.total) } };
  }

  /**
   * Ranking por técnico (login) nos dias dados (segmento + filtros). Uma linha por login:
   * { login, un (a mais frequente), dias, total, prod, improd, credenciada, codigos, pctProdutivo,
   *   producaoDia, atividadesDia, diasAbaixoMeta, qb, tempoMedio (min por atividade),
   *   jornadaMedia (min do 1º início ao último fim), inicioMedio, fimMedio (min do dia),
   *   pctNoHorario, mediaUn (produção/dia da U.N), vsUn }
   * Os campos de tempo, QB e horário só contam os dias guardados a partir da v6.9 (dia v4).
   */
  static porTecnico(h: Dicionario, dias: any, segId: any, filtros: Dicionario = {}) {
    const meta = this.conf().metaProducaoTecnico;
    const m = new Map<any, any>();
    for (const d of dias) {
      const r = h.dias[d];
      if (!r) continue;
      const v4 = (r.v || 1) >= 4;
      const doDia = new Map<any, any>(); // login -> { prod, ini, fim }
      for (const l of this.linhasFiltradas(r, segId, filtros)) {
        const login = l[3];
        if (!login) continue;
        let t = m.get(login);
        if (!t)
          m.set(
            login,
            (t = { login, uns: new Map<any, any>(), dias: new Set<any>(), total: 0, prod: 0, improd: 0, cred: 0, codigos: {}, concl: 0, quebras: 0, durSoma: 0, durN: 0, noHorario: 0, comInicio: 0, jornadas: [], inicios: [], fins: [], abaixo: 0, deslocSoma: 0, deslocN: 0 }),
          );
        t.dias.add(d);
        if (l[2]) t.uns.set(l[2], (t.uns.get(l[2]) || 0) + l[6]);
        t.total += l[6];
        t.prod += l[7];
        t.improd += l[8];
        if (l[4]) t.cred += l[6];
        for (const [c, q] of Object.entries<any>(l[9])) t.codigos[c] = (t.codigos[c] || 0) + q;
        const x = doDia.get(login) || { prod: 0, ini: -1, fim: -1 };
        x.prod += l[7];
        if (v4 && Array.isArray(l[12])) {
          const e = l[12];
          t.concl += e[0];
          t.quebras += e[1];
          t.durSoma += e[2];
          t.durN += e[3];
          t.noHorario += e[6];
          t.comInicio += e[7];
          t.deslocSoma += e[8] || 0;
          t.deslocN += e[9] || 0;
          if (e[4] >= 0 && (x.ini < 0 || e[4] < x.ini)) x.ini = e[4];
          if (e[5] >= 0 && e[5] > x.fim) x.fim = e[5];
        }
        doDia.set(login, x);
      }
      for (const [login, x] of doDia) {
        const t: Dicionario = m.get(login);
        if (x.prod < meta) t.abaixo++;
        if (x.ini >= 0) t.inicios.push(x.ini);
        if (x.fim >= 0) t.fins.push(x.fim);
        if (x.ini >= 0 && x.fim > x.ini) t.jornadas.push(x.fim - x.ini);
      }
    }
    const media = (l: any[]) => (l.length ? l.reduce((a: any, b: any) => a + b, 0) / l.length : null);
    const lista = [...m.values()].map((t: Dicionario): Dicionario => {
      const dias = t.dias.size;
      const baixas = t.prod + t.improd;
      return {
        login: t.login,
        un: [...t.uns.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "",
        dias,
        total: t.total,
        prod: t.prod,
        improd: t.improd,
        credenciada: t.cred > 0,
        codigos: t.codigos,
        pctProdutivo: baixas ? (t.prod * 100) / baixas : null,
        producaoDia: dias ? t.prod / dias : null,
        atividadesDia: dias ? t.total / dias : null,
        diasAbaixoMeta: t.abaixo,
        qb: t.concl ? (t.quebras * 100) / t.concl : null,
        tempoMedio: t.durN ? t.durSoma / t.durN : null,
        jornadaMedia: media(t.jornadas),
        inicioMedio: media(t.inicios),
        fimMedio: media(t.fins),
        pctNoHorario: t.comInicio ? (t.noHorario * 100) / t.comInicio : null,
        tempoDeslocamento: t.deslocN ? t.deslocSoma / t.deslocN : null,
      };
    });
    // média da U.N: produtivas ÷ dias trabalhados de todos os técnicos da U.N
    const porUn = new Map<any, any>();
    for (const t of lista) {
      const u = porUn.get(t.un) || { prod: 0, dias: 0 };
      u.prod += t.prod;
      u.dias += t.dias;
      porUn.set(t.un, u);
    }
    for (const t of lista) {
      const u = porUn.get(t.un);
      t.mediaUn = u && u.dias ? u.prod / u.dias : null;
      t.vsUn = t.producaoDia !== null && t.mediaUn !== null ? t.producaoDia - t.mediaUn : null;
    }
    return lista;
  }

  /**
   * Por JANELA (dados dos técnicos) no período (segmento + filtros). Só dias v7+.
   * Para cada janela: atividades, técnico-dias (técnicos distintos somados por dia),
   * atividades/técnico, e o início médio da 1ª atividade (minutos do dia).
   */
  static janelasTecnico(h: Dicionario, dias: any, segId: any, filtros: Dicionario = {}) {
    const porJan = new Map<any, any>();
    let temDado = false;
    let comDado = 0;
    for (const d of dias) {
      const r = h.dias[d];
      if (!r) continue;
      if ((r.v || 1) < 7) continue;
      comDado++;
      // por janela neste dia: atividades, técnicos distintos e o 1º início de cada (login,janela)
      const diaJan = new Map<any, any>(); // janela -> { ativ, techs:Set, firstByTech:Map(login->minInício) }
      for (const l of this.linhasFiltradas(r, segId, filtros)) {
        const login = l[3];
        for (const [jan, q] of Object.entries<any>(l[17] || {})) {
          if (!q || !q[0]) continue;
          temDado = true;
          let dj = diaJan.get(jan);
          if (!dj) diaJan.set(jan, (dj = { ativ: 0, techs: new Set<any>(), firstByTech: new Map<any, any>() }));
          dj.ativ += q[0];
          if (login) {
            dj.techs.add(login);
            const ini = q[1];
            if (ini >= 0) {
              const atualIni = dj.firstByTech.get(login);
              if (atualIni === undefined || ini < atualIni) dj.firstByTech.set(login, ini);
            }
          }
        }
      }
      for (const [jan, dj] of diaJan) {
        let acc = porJan.get(jan);
        if (!acc) porJan.set(jan, (acc = { janela: jan, ativ: 0, tecnicoDias: 0, inicioSoma: 0, inicioN: 0 }));
        acc.ativ += dj.ativ;
        acc.tecnicoDias += dj.techs.size;
        for (const ini of dj.firstByTech.values()) {
          acc.inicioSoma += ini;
          acc.inicioN++;
        }
      }
    }
    const linhas = [...porJan.values()]
      .map((a) => ({ ...a, ativPorTecnico: a.tecnicoDias ? a.ativ / a.tecnicoDias : null, inicioMedio: a.inicioN ? a.inicioSoma / a.inicioN : null }))
      .sort((a, b) => this.inicioJanelaNum(a.janela) - this.inicioJanelaNum(b.janela) || a.janela.localeCompare(b.janela));
    return { linhas, temDado, diasComDado: comDado };
  }

  static inicioJanelaNum(j: any) {
    const m = /^\s*(\d{1,2})/.exec(String(j || ""));
    return m ? Number(m[1]) : 99;
  }

  /** Ranking das U.N a partir do ranking de técnicos. */
  static porUn(tecnicos: any) {
    const m = new Map<any, any>();
    for (const t of tecnicos) {
      const u = m.get(t.un) || { un: t.un || "(sem U.N)", tecnicos: 0, dias: 0, total: 0, prod: 0, improd: 0, abaixo: 0 };
      u.tecnicos++;
      u.dias += t.dias;
      u.total += t.total;
      u.prod += t.prod;
      u.improd += t.improd;
      if (t.producaoDia !== null && t.producaoDia < this.conf().metaProducaoTecnico) u.abaixo++;
      m.set(t.un, u);
    }
    return [...m.values()].map((u) => ({
      ...u,
      producaoDia: u.dias ? u.prod / u.dias : null,
      pctProdutivo: u.prod + u.improd ? (u.prod * 100) / (u.prod + u.improd) : null,
    }));
  }

  /** Valores existentes para os filtros (classe, U.N, login) nos dias do período. */
  static opcoes(h: Dicionario, dias: any) {
    const classes = new Set<any>();
    const uns = new Set<any>();
    const logins = new Set<any>();
    const cidades = new Set<any>();
    const parceiros = new Set<any>();
    const canais = new Set<any>();
    for (const d of dias) {
      const r = h.dias[d];
      if (!r) continue;
      for (const l of r.linhas) {
        if (l[1]) classes.add(l[1]);
        if (l[2]) uns.add(l[2]);
        if (l[3]) logins.add(l[3]);
        if (l[18]) cidades.add(l[18]);
        if (l[19]) parceiros.add(l[19]);
        if (l[20]) canais.add(l[20]);
      }
    }
    const ord = (s: Set<any>) => [...s].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
    return { classes: ord(classes), uns: ord(uns), logins: ord(logins), cidades: ord(cidades), parceiros: ord(parceiros), canais: ord(canais) };
  }
  // ---------- Navegador e pasta compartilhada ----------

  static async lerDoNavegador() {
    return this.validar(await ToaStorage.ler("dashboard")) || this.vazio();
  }

  /**
   * Junta o resumo deste computador com os da pasta e grava o que mudou.
   * Na pasta, cada pessoa grava SÓ os dias em que a versão dela é a mais nova
   * (sem a mesma base repetida em vários arquivos).
   */
  static async sincronizar(local: any) {
    const pasta = PastaToa.conectado ? await PastaToa.lerDashboard() : null;
    const junto = this.podar(this.mesclar(local, pasta));
    if (this.assinatura(junto) !== this.assinatura(local)) await ToaStorage.gravar("dashboard", junto);
    if (PastaToa.conectado && PastaToa.podeGravar) await this.publicarProprio(junto);
    return junto;
  }

  static async publicarProprio(junto: Dicionario) {
    const outros = await PastaToa.lerDashboard(true);
    const proprio: Dicionario = this.vazio();
    for (const [d, r] of Object.entries<any>(junto.dias)) {
      const o = outros && outros.dias[d];
      if (!o || (r.geradoEm || 0) > (o.geradoEm || 0)) proprio.dias[d] = r;
    }
    const ass = this.assinatura(proprio);
    if (ass === this._publicado) return false;
    const ok = await PastaToa.publicarDashboard(proprio);
    if (ok) this._publicado = ass;
    return ok;
  }

  /** Painel: registra o resumo do dia do arquivo exibido. Devolve o histórico novo. */
  static async registrar(local: any, retrato: any, atividades: any, opcoes: Dicionario = {}) {
    const resumo = this.resumir(retrato, atividades, CONFIG, opcoes);
    if (!resumo) return local;
    const novo = this.podar(this.adicionar(local, resumo));
    if (this.assinatura(novo) === this.assinatura(local)) return local;
    await ToaStorage.gravar("dashboard", novo);
    if (PastaToa.conectado && PastaToa.podeGravar) await this.publicarProprio(novo);
    return novo;
  }
}

export { Dashboard };
