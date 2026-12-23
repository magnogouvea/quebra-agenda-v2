// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/Capacidade.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
import { CONFIG } from "./config";
/**
 * Capacidade — plano de capacidade D+1 (contratos pendentes x técnicos escalados).
 * Só funções puras (sem tela), para ficar fácil de conferir e testar.
 *
 * Duas fontes, importadas separadamente:
 *  - ESCALA SKILL (CSV com tab, "Escala_Skill_completa…"): técnicos por dia. Fica só o que o
 *    plano usa: Grupo da regional, STATUS_TRABALHO = TRABALHANDO e Work Skill de
 *    MIGRAÇÃO ("GPON_MIG…") ou de ADESÃO ("GPON_HFC…", "GPON_INST…", "GPON_COMPLETO…"). Guarda só o LOGIN.
 *  - ATIVIDADES do TOA (xlsx): só as PENDENTES de Classe 1, 3 (adesão) e 15 (migração),
 *    com cidade, área de trabalho e janela de serviço. Nada de nome nem endereço.
 *
 * O cruzamento é por ÁREA (Workzone do técnico x "Área de Trabalho" da atividade), como no
 * "PLANO CAPAC": Classe 1 + 3 contra os técnicos de adesão e Classe 15 contra os de migração.
 * Técnicos sempre inteiros: quem atende mais de uma área vai para a mais carregada entre as dele;
 * quem está no modo edição pode ajustar o número de técnicos de cada área (fica na nuvem).
 * "SAL-AREA902" entra como "SAL-AREA02" (áreas 9NN somam na área NN), como no plano.
 */
const Capacidade = (() => {
  const FORMATO = "farol-capacidade";
  const VERSAO = 1;

  // Grupo (NIVEL_04 da escala) de cada regional
  const GRUPO_ESCALA: Dicionario = { RBS: "Grupo Bahia/Sergipe" };

  const GRUPOS = [
    // skills: começo do nome da Work Skill. Adesão: GPON_HFC (capital) e GPON_INST / GPON_COMPLETO (interior).
    { id: "C13", rotulo: "Classe 1 + 3", classes: ["CLASSE 1", "CLASSE 3"], skills: ["GPON_HFC", "GPON_INST", "GPON_COMPLETO"], tecRotulo: "técnicos de adesão (GPON + HFC, GPON INST, GPON COMPLETO)" },
    { id: "C15", rotulo: "Classe 15 (migração)", classes: ["CLASSE 15"], skills: ["GPON_MIG"], tecRotulo: "técnicos de migração (MIG)" },
  ];
  const TURNOS = [
    { id: "M", rotulo: "Manhã", dica: "janelas que começam antes das 12h (ex.: 08 - 12)" },
    { id: "T1", rotulo: "Tarde 1", dica: "janelas que começam às 12h ou 13h (ex.: 13 - 16)" },
    { id: "T2", rotulo: "Tarde 2", dica: "janelas que começam às 14h ou depois (ex.: 16 - 19)" },
  ];
  // Contratos por técnico na janela: até 1 = folga · acima de 2 = carregado
  const MEDIA = { folga: 1, carregado: 2 };

  const norm = (s: string) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  const pad = (n: any) => String(n).padStart(2, "0");

  /** "SAL-AREA902" -> "SAL-AREA02"; "SAL-AREA1" -> "SAL-AREA01"; o resto (FORA TOA…) -> "". */
  function area(z: any) {
    const m = /^([A-Z]+)-AREA(\d+)$/.exec(norm(z));
    if (!m) return "";
    let n = Number(m[2]);
    if (n > 900) n -= 900;
    return `${m[1]}-AREA${pad(n)}`;
  }
  const praca = (a: any) => String(a || "").split("-")[0];

  /** "17/12/2026", "17/12/26", serial do Excel ou Date -> "2026-12-17" */
  function iso(v: any) {
    if (v instanceof Date && !isNaN(v.getTime())) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
    if (typeof v === "number" && v > 20000 && v < 80000) {
      const d = new Date(Math.round((v - 25569) * 86400000));
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    }
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(v ?? "").trim());
    if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}`;
    const m2 = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? "").trim());
    return m2 ? `${m2[1]}-${m2[2]}-${m2[3]}` : "";
  }

  /** Janela de serviço -> turno do plano (pelo horário de início). */
  function turno(janela: string) {
    const m = /^\s*(\d{1,2})/.exec(String(janela ?? ""));
    if (!m) return "";
    const h = Number(m[1]);
    return h < 12 ? "M" : h < 14 ? "T1" : "T2";
  }

  /** "Classe 1, Classe 1 (PME)" -> "C13"; "Classe 15" -> "C15"; outras -> "" */
  function grupoDaClasse(cap: any) {
    const itens = String(cap ?? "")
      .split(",")
      .map(norm);
    for (const g of GRUPOS) if (itens.some((i) => g.classes.includes(i))) return g.id;
    return "";
  }

  /**
   * Quebra o texto em registros (CSV com tab ou ";"), respeitando campos entre aspas
   * ("a;b", aspas dobradas e quebra de linha dentro das aspas). A escala vem nos dois jeitos:
   * com tab e sem aspas, ou com ";" e os campos entre aspas.
   */
  function registros(txt: any, sep: string) {
    const out = [];
    let campo = "";
    let reg = [];
    let aspas = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (aspas) {
        if (ch === '"') {
          if (txt[i + 1] === '"') {
            campo += '"';
            i++;
          } else aspas = false;
        } else campo += ch;
      } else if (ch === '"' && campo === "") aspas = true;
      else if (ch === sep) {
        reg.push(campo);
        campo = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && txt[i + 1] === "\n") i++;
        reg.push(campo);
        out.push(reg);
        reg = [];
        campo = "";
      } else campo += ch;
    }
    if (campo !== "" || reg.length) {
      reg.push(campo);
      out.push(reg);
    }
    return out;
  }

  // ---------- ESCALA ----------
  /**
   * Lê o CSV da escala (tab ou ";", com ou sem aspas; data 17/12/2026 ou 2026-12-17). opcoes.regiao: sigla (padrão CONFIG.regiao).
   * Devolve { arquivo, importadoEm, grupo, linhas: [[dia, login, un, tipo("C13"|"C15"), areas("A|B"), bucket]] }.
   */
  function lerEscala(texto: any, arquivo: Dicionario = {}, opcoes: Dicionario = {}) {
    const regiao = opcoes.regiao || (typeof CONFIG !== "undefined" && CONFIG.regiao) || "RBS";
    const grupo = GRUPO_ESCALA[regiao] || "";
    const txt = String(texto || "").replace(/^\uFEFF/, "");
    const fim = txt.search(/\r?\n/);
    const primeira = fim >= 0 ? txt.slice(0, fim) : txt;
    const conta = (ch: string) => primeira.split(ch).length - 1;
    const sep = conta("\t") > conta(";") ? "\t" : ";";
    const regs = registros(txt, sep);
    const cab = (regs[0] || []).map(norm);
    const ix = (n: string) => cab.indexOf(n);
    const I = {
      un: ix("NOME_UN"),
      data: ix("DATA"),
      login: ix("LOGIN_TECNICO"),
      status: ix("STATUS_TRABALHO"),
      skill: ix("GRUPO_WORKSKILL"),
      wz: ix("WORKZONE"),
      n04: ix("NIVEL_04"),
      n07: ix("NIVEL_07"),
    };
    const faltam = Object.entries<any>(I)
      .filter(([, i]) => i < 0)
      .map(([k]) => k);
    if (faltam.length) throw new Error("não parece a Escala Skill: faltam as colunas " + faltam.join(", "));
    const linhas = [];
    let lidas = 0;
    for (let n = 1; n < regs.length; n++) {
      const c = regs[n];
      if (!c || (c.length === 1 && !c[0])) continue;
      lidas++;
      if (grupo && norm(c[I.n04]) !== norm(grupo)) continue;
      if (norm(c[I.status]) !== "TRABALHANDO") continue;
      const skills = String(c[I.skill] || "")
        .split("|")
        .map(norm);
      // quem tem skill de migração conta como migração; senão, adesão
      const g = [...GRUPOS].reverse().find((x) => skills.some((s) => x.skills.some((k) => s.startsWith(k))));
      if (!g) continue;
      const dia = iso(c[I.data]);
      const login = String(c[I.login] || "").trim().slice(0, 20);
      if (!dia || !login) continue;
      const areas = [...new Set(String(c[I.wz] || "").split("|").map(area).filter(Boolean))].sort();
      linhas.push([dia, login, String(c[I.un] || "").trim().slice(0, 40), g.id, areas.join("|"), String(c[I.n07] || "").trim().slice(0, 60)]);
    }
    if (!lidas) throw new Error("arquivo vazio");
    return {
      arquivo: { nome: arquivo.nome || "", modificadoEm: arquivo.modificadoEm || 0 },
      importadoEm: Date.now(),
      grupo,
      linhas,
    };
  }

  // ---------- ATIVIDADES ----------
  /**
   * Processa as linhas do xlsx do TOA (a 1ª é o cabeçalho). Uso: const p = novoLeitorAtividades();
   * p.linha(l) para cada linha; p.finalizar(arquivo).
   * Linha guardada: [dia, cidade, area, janela, turno, grupo("C13"|"C15")]
   */
  function novoLeitorAtividades() {
    let I: Dicionario | null = null;
    const linhas: string[][] = [];
    let lidas = 0;
    let semCidade = 0;
    const self = {
      get temCabecalho() {
        return !!I;
      },
      indicesUteis() {
        return I ? Object.values<any>(I).filter((i) => i >= 0) : null;
      },
      linha(l: Dicionario) {
        if (!I) {
          const cab = (l || []).map(norm);
          const ix = (n: string) => cab.indexOf(n);
          I = {
            data: ix("DATA"),
            st: ix("STATUS DA ATIVIDADE"),
            cid: ix("CIDADE"),
            jan: ix("JANELA DE SERVICO"),
            area: ix("AREA DE TRABALHO"),
            cap: ix("CATEGORIAS DA CAPACIDADE"),
          };
          const faltam = Object.entries<any>(I)
            .filter(([, i]) => i < 0)
            .map(([k]) => k);
          if (faltam.length) throw new Error("não parece o arquivo de atividades do TOA: faltam as colunas " + faltam.join(", "));
          return;
        }
        lidas++;
        if (norm(l[I.st]) !== "PENDENTE") return;
        const g = grupoDaClasse(l[I.cap]);
        if (!g) return;
        const cid = norm(l[I.cid]);
        const ar = area(l[I.area]);
        if (!cid && !ar) {
          semCidade++;
          return;
        }
        const jan = String(l[I.jan] ?? "").trim();
        linhas.push([iso(l[I.data]), cid, ar, jan.slice(0, 20), turno(jan), g]);
      },
      finalizar(arquivo: Dicionario = {}) {
        if (!I) throw new Error("arquivo vazio");
        return {
          arquivo: { nome: arquivo.nome || "", modificadoEm: arquivo.modificadoEm || 0 },
          importadoEm: Date.now(),
          lidas,
          semCidade,
          linhas,
        };
      },
    };
    return self;
  }

  // ---------- base guardada (nuvem: tipo "capacidade") ----------
  function nova() {
    return { formato: FORMATO, versao: VERSAO, escala: null, atividades: null };
  }
  function validar(b: Dicionario) {
    return !!(b && b.formato === FORMATO && typeof b === "object");
  }
  /** Junta duas bases: cada parte (escala / atividades) fica com a importação mais nova. */
  function mesclar(a: Dicionario, b: Dicionario) {
    if (!validar(a)) return validar(b) ? b : a;
    if (!validar(b)) return a;
    const nova_ = (x: Dicionario, y: Dicionario) => (!x ? y : !y ? x : (y.importadoEm || 0) >= (x.importadoEm || 0) ? y : x);
    // ajustes de técnicos: por chave, vale o mais recente
    const ajustes = { ...(a.ajustes || {}) };
    for (const [k, v] of Object.entries<any>(b.ajustes || {})) if (!ajustes[k] || (v && (v.em || 0) >= (ajustes[k].em || 0))) ajustes[k] = v;
    return { ...a, escala: nova_(a.escala, b.escala), atividades: nova_(a.atividades, b.atividades), ajustes };
  }

  /** Dias que dá para montar (atividades x escala), mais novo primeiro. */
  function dias(b: Dicionario) {
    if (!validar(b)) return [];
    const da = new Set(((b.atividades && b.atividades.linhas) || []).map((l: any[]) => l[0]).filter(Boolean));
    const de = new Set(((b.escala && b.escala.linhas) || []).map((l: any[]) => l[0]));
    return [...da].sort().reverse().map((dia) => ({ dia, temEscala: de.has(dia) }));
  }

  /** Praças (prefixo da área, ex.: "SAL") com o nome da cidade mais comum nas atividades. */
  function pracas(b: Dicionario, dia: any) {
    const nomes: Dicionario = {};
    for (const l of (b && b.atividades && b.atividades.linhas) || []) {
      if (l[0] !== dia || !l[2]) continue;
      const p = praca(l[2]);
      nomes[p] = nomes[p] || {};
      if (l[1]) nomes[p][l[1]] = (nomes[p][l[1]] || 0) + 1;
    }
    for (const l of (b && b.escala && b.escala.linhas) || []) {
      if (l[0] !== dia) continue;
      for (const a of l[4] ? l[4].split("|") : []) nomes[praca(a)] = nomes[praca(a)] || {};
    }
    return Object.entries<any>(nomes)
      .map(([id, c]) => {
        const nome = Object.entries<any>(c).sort((x, y) => y[1] - x[1])[0];
        return { id, nome: nome ? nome[0] : id };
      })
      .sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
  }

  /** Chave dos ajustes manuais de técnicos: "2026-12-17|SAL|C13" */
  const chaveAjuste = (dia: any, pracaId: any, grupoId: any) => `${dia}|${pracaId}|${grupoId}`;

  /**
   * Plano de uma praça, num dia, para um grupo (C13 / C15).
   * Técnicos em NÚMERO INTEIRO por área: quem tem uma área fica nela; quem atende mais de uma
   * vai para a área mais carregada (contratos ÷ técnicos) entre as dele. Se alguém ajustou os
   * técnicos na tela (b.ajustes), vale o ajuste.
   * Devolve { areas:[], contratos:{ M:{area:n}, T1, T2 }, tecs:{area:n}, tecsAuto, ajustado, ajusteEm,
   *   totalTurno:{M,T1,T2}, totalArea:{area:n}, total, tecTotal, media(turno, area?), mediaArea(area),
   *   mediaTotal, porUn:{un:n}, tecSemArea, multiArea, atvSemArea, atvSemJanela }
   */
  function plano(b: Dicionario, dia: any, pracaId: string, grupoId: any) {
    const contratos: Dicionario = { M: {}, T1: {}, T2: {} };
    const porUn: Dicionario = {};
    const areas = new Set<any>();
    let tecSemArea = 0;
    let atvSemArea = 0;
    let atvSemJanela = 0;
    for (const l of (b && b.atividades && b.atividades.linhas) || []) {
      if (l[0] !== dia || l[5] !== grupoId) continue;
      if (!l[2]) continue; // sem área: só entra na nota da cidade (abaixo)
      if (praca(l[2]) !== pracaId) continue;
      if (!l[4]) {
        atvSemJanela++;
        continue;
      }
      areas.add(l[2]);
      contratos[l[4]][l[2]] = (contratos[l[4]][l[2]] || 0) + 1;
    }
    const nomeCid = (pracas(b, dia).find((p) => p.id === pracaId) || {}).nome;
    for (const l of (b && b.atividades && b.atividades.linhas) || [])
      if (l[0] === dia && l[5] === grupoId && !l[2] && nomeCid && l[1] === nomeCid) atvSemArea++;

    // técnicos da praça com as áreas que cada um atende
    const vistos = new Set<any>();
    const pessoas = [];
    for (const l of (b && b.escala && b.escala.linhas) || []) {
      if (l[0] !== dia || l[3] !== grupoId) continue;
      const chave = l[1];
      if (vistos.has(chave)) continue;
      const doLocal = (l[4] ? l[4].split("|") : []).filter((a: any) => praca(a) === pracaId);
      if (!doLocal.length) {
        // sem área nesta praça: conta à parte se o bucket do técnico é da praça
        if (!l[4] && nomeCid && norm(l[5]).startsWith(norm(nomeCid))) {
          vistos.add(chave);
          tecSemArea++;
        }
        continue;
      }
      vistos.add(chave);
      for (const a of doLocal) areas.add(a);
      pessoas.push(Object.assign(doLocal, { login: chave, un: l[2] || "" }));
      porUn[l[2] || "(sem U.N)"] = (porUn[l[2] || "(sem U.N)"] || 0) + 1;
    }
    const lista = [...areas].sort();
    const totalTurno: Dicionario = {};
    const totalArea: Dicionario = {};
    for (const t of TURNOS) totalTurno[t.id] = lista.reduce((s, a: any) => s + (contratos[t.id][a] || 0), 0);
    for (const a of lista) totalArea[a] = TURNOS.reduce((s, t) => s + (contratos[t.id][a] || 0), 0);
    const total = TURNOS.reduce((s, t) => s + totalTurno[t.id], 0);

    // distribuição automática (inteira)
    const tecsAuto = Object.fromEntries(lista.map((a) => [a, 0]));
    const ondeAuto = new Map<any, any>(); // pessoa -> área automática
    for (const ps of pessoas)
      if (ps.length === 1) {
        tecsAuto[ps[0]]++;
        ondeAuto.set(ps, ps[0]);
      }
    const multi = pessoas.filter((ps) => ps.length > 1).sort((x, y) => x.length - y.length || x.join().localeCompare(y.join()));
    for (const ps of multi) {
      let melhor = ps[0];
      let carga = -1;
      for (const a of ps) {
        const c = (totalArea[a] || 0) / (tecsAuto[a] + 1);
        if (c > carga) {
          carga = c;
          melhor = a;
        }
      }
      tecsAuto[melhor]++;
      ondeAuto.set(ps, melhor);
    }
    // ajuste manual (se houver)
    const aj = b && b.ajustes && b.ajustes[chaveAjuste(dia, pracaId, grupoId)];
    const ajustado = !!(aj && aj.areas && typeof aj.areas === "object");
    const tecs = { ...tecsAuto };
    if (ajustado)
      for (const a of lista) {
        const v = Number(aj.areas[a]);
        if (Number.isInteger(v) && v >= 0) tecs[a] = v;
      }
    const tecTotal = lista.reduce((s, a: any) => s + (tecs[a] || 0), 0);
    // ajuste vindo de "Aplicar sugestão": guarda quem vai para onde (vale se a área ainda existe)
    const onde = new Map(ondeAuto);
    if (ajustado && aj.pessoas && typeof aj.pessoas === "object")
      for (const ps of pessoas) {
        const a = aj.pessoas[ps.login];
        if (typeof a === "string" && lista.includes(a)) onde.set(ps, a);
      }
    const { alocados, sobra, vagas } = alocarPessoas(lista, pessoas, onde, tecs, ondeAuto);
    const div = (n: number, d: any) => (d > 0 ? n / d : null);
    return {
      areas: lista,
      contratos,
      tecs,
      tecsAuto,
      ajustado,
      ajusteEm: ajustado ? aj.em || 0 : 0,
      totalTurno,
      totalArea,
      total,
      tecTotal,
      tecTotalAuto: pessoas.length,
      alocados,
      sobra,
      vagas,
      porUn,
      tecSemArea,
      multiArea: multi.length,
      atvSemArea,
      atvSemJanela,
      media: (t: any, a: any) => (a ? div(contratos[t][a] || 0, tecs[a] || 0) : div(totalTurno[t], tecTotal)),
      mediaArea: (a: any) => div(totalArea[a] || 0, tecs[a] || 0),
      mediaTotal: div(total, tecTotal),
    };
  }

  /**
   * Quem vai para cada área. Parte da distribuição automática; se os números foram ajustados,
   * tira técnicos das áreas que ficaram com gente demais e põe nas que ficaram faltando,
   * preferindo quem já atende a área de destino (Workzone). Quem não atende vai marcado.
   * Devolve { alocados: { area: [{ login, un, areas, de, foraDaArea }] }, sobra: [...], vagas: { area: n } }
   *   de = área automática de onde o técnico saiu (só se foi remanejado); sobra = técnicos sem área
   *   (ajuste com menos técnicos que a escala); vagas = técnicos a mais que a escala não cobre.
   */
  function alocarPessoas(lista: any[], pessoas: any[], onde: Map<any, any>, tecs: Dicionario, ondeAuto = onde) {
    const item = (ps: any) => {
      const a = onde.get(ps);
      const auto = ondeAuto.get(ps);
      return { login: ps.login, un: ps.un, areas: [...ps], de: a !== auto ? auto : "", foraDaArea: !ps.includes(a) };
    };
    const alocados = Object.fromEntries(lista.map((a: any) => [a, []]));
    for (const ps of pessoas) alocados[onde.get(ps)].push(Object.assign(item(ps), { _ps: ps }));
    const sobra = [];
    const vagas: Dicionario = {};
    const excesso = (a: any) => alocados[a].length - (tecs[a] || 0);
    // 1) quem sai das áreas com gente demais: primeiro quem atende outras áreas que precisam
    const precisa = () => lista.filter((a: any) => excesso(a) < 0);
    for (let volta = 0; volta < 2; volta++) {
      for (const para of precisa()) {
        while (excesso(para) < 0) {
          let achou: any = null;
          for (const de of lista) {
            if (excesso(de) <= 0) continue;
            const cand = alocados[de].filter((x: Dicionario) => volta === 1 || x.areas.includes(para));
            if (!cand.length) continue;
            // quem atende o destino primeiro; entre eles, quem tem mais áreas (mais flexível)
            cand.sort((x: Dicionario, y: Dicionario) => Number(y.areas.includes(para)) - Number(x.areas.includes(para)) || y.areas.length - x.areas.length || x.login.localeCompare(y.login));
            achou = { de, x: cand[0] };
            break;
          }
          if (!achou) break;
          alocados[achou.de].splice(alocados[achou.de].indexOf(achou.x), 1);
          achou.x.de = achou.x.de || achou.de;
          achou.x.foraDaArea = !achou.x.areas.includes(para);
          if (achou.x.de === para) achou.x.de = "";
          alocados[para].push(achou.x);
        }
      }
    }
    // 2) ainda sobra gente (ajuste com menos técnicos) / ainda faltam técnicos (ajuste com mais)
    for (const a of lista) {
      const e = excesso(a);
      if (e > 0) {
        const tirar = [...alocados[a]].sort((x, y) => y.areas.length - x.areas.length || x.login.localeCompare(y.login)).slice(0, e);
        for (const x of tirar) {
          alocados[a].splice(alocados[a].indexOf(x), 1);
          sobra.push(Object.assign(x, { de: x.de || a, foraDaArea: false }));
        }
      } else if (e < 0) vagas[a] = -e;
    }
    for (const a of lista) {
      for (const x of alocados[a]) delete x._ps;
      alocados[a].sort((x: Dicionario, y: Dicionario) => Number(!!x.de) - Number(!!y.de) || x.login.localeCompare(y.login));
    }
    for (const x of sobra) delete x._ps;
    return { alocados, sobra, vagas };
  }

  /**
   * Remanejamento sugerido. Com a lista de técnicos (p.alocados), move UM técnico por vez e
   * SÓ quem tem a área de destino na Workzone: começa pela área mais carregada (contratos ÷
   * técnicos no dia) e, se ninguém de fora atende ela, tenta a seguinte. Cada movimento precisa
   * baixar a média da área de destino em pelo menos 0,1 sem deixar a de origem mais carregada.
   * Fica ao menos 1 técnico em cada área que tem contrato.
   * Devolve { movimentos:[{ de, para, n, logins }], quem:[{ login, de, para }], pessoas:{login:area}, tecs:{area:n},
   *   antes, depois, travadas:[area] } (antes/depois = a maior média do dia entre as áreas;
   *   travadas = áreas carregadas que ninguém de outra área atende).
   */
  function sugerir(p: Dicionario) {
    const tecs = { ...p.tecs };
    const c = p.totalArea;
    const m = (a: any, t = tecs[a]) => (t > 0 ? (c[a] || 0) / t : (c[a] || 0) > 0 ? Infinity : 0);
    const maior = () => Math.max(0, ...p.areas.map((a: any) => m(a)));
    const minimo = (a: any) => ((c[a] || 0) > 0 ? 1 : 0);
    const antes = maior();
    const temLista = !!p.alocados;
    // onde está cada técnico agora (só os que estão em alguma área)
    const gente = temLista ? p.areas.flatMap((a: any) => (p.alocados[a] || []).map((x: Dicionario) => ({ login: x.login, areas: x.areas, origem: a, at: a }))) : [];
    const travadas = new Set<any>();
    const passos = [];
    for (let i = 0; i < 300; i++) {
      const ord = [...p.areas].sort((x, y) => m(y) - m(x));
      let feito = false;
      for (const hi of ord) {
        const atual = m(hi);
        if (!(atual > 0)) break;
        let melhor = null;
        if (temLista) {
          for (const g of gente) {
            if (g.at === hi || !g.areas.includes(hi) || tecs[g.at] <= minimo(g.at)) continue;
            const pior = Math.max(m(hi, tecs[hi] + 1), m(g.at, tecs[g.at] - 1));
            if (pior > atual - 0.1) continue;
            if (!melhor || pior < melhor.pior || (pior === melhor.pior && m(g.at) < m(melhor.g.at))) melhor = { g, pior };
          }
        } else {
          const lo = [...ord].reverse().find((a) => a !== hi && tecs[a] > minimo(a));
          if (lo && Math.max(m(hi, tecs[hi] + 1), m(lo, tecs[lo] - 1)) <= atual - 0.1) melhor = { g: { login: "", at: lo }, pior: 0 };
        }
        if (!melhor) {
          if (temLista && atual > 0 && !gente.some((g: Dicionario) => g.at !== hi && g.areas.includes(hi))) travadas.add(hi);
          if (!temLista) break;
          continue; // tenta a próxima área mais carregada
        }
        tecs[hi]++;
        tecs[melhor.g.at]--;
        passos.push({ login: melhor.g.login, de: melhor.g.at, para: hi });
        melhor.g.at = hi;
        feito = true;
        break;
      }
      if (!feito) break;
    }
    // resultado líquido por técnico (quem foi e voltou some)
    const quem = gente.filter((g: Dicionario) => g.at !== g.origem).map((g: Dicionario) => ({ login: g.login, de: g.origem, para: g.at }));
    const mov: Dicionario = {};
    if (temLista) for (const q of quem) (mov[`${q.de}>${q.para}`] = mov[`${q.de}>${q.para}`] || []).push(q.login);
    else for (const s of passos) (mov[`${s.de}>${s.para}`] = mov[`${s.de}>${s.para}`] || []).push("");
    const movimentos = [];
    for (const [k, ls] of Object.entries<any>(mov)) {
      const [de, para] = k.split(">");
      const volta = temLista ? 0 : (mov[`${para}>${de}`] || []).length;
      if (ls.length > volta) movimentos.push({ de, para, n: ls.length - volta, logins: ls.filter(Boolean).sort() });
    }
    movimentos.sort((x, y) => y.n - x.n || x.de.localeCompare(y.de));
    const pessoas = temLista ? Object.fromEntries(gente.map((g: Dicionario) => [g.login, g.at])) : null;
    return { movimentos, quem, pessoas, tecs, antes, depois: maior(), travadas: [...travadas].filter((a) => m(a) > MEDIA.carregado || m(a) === Infinity) };
  }

  /**
   * Grava (ou desfaz, com areas = null) o ajuste de técnicos de uma praça/dia/grupo.
   * pessoas (opcional, do "Aplicar sugestão"): { login: area } para a lista bater com a sugestão.
   */
  function ajustar(b: any, dia: any, pracaId: any, grupoId: any, areas: any, pessoas: any) {
    const base = validar(b) ? b : nova();
    const v: Dicionario = { areas: areas || null, em: Date.now() };
    if (areas && pessoas && typeof pessoas === "object") v.pessoas = pessoas;
    return { ...base, ajustes: { ...(base.ajustes || {}), [chaveAjuste(dia, pracaId, grupoId)]: v } };
  }

  /** "folga" | "ok" | "carregado" | "" (sem técnico) */
  function faixa(media: any) {
    if (media === null || media === undefined) return "";
    return media > MEDIA.carregado ? "carregado" : media <= MEDIA.folga ? "folga" : "ok";
  }

  return { FORMATO, VERSAO, GRUPOS, TURNOS, MEDIA, area, praca, iso, turno, grupoDaClasse, lerEscala, novoLeitorAtividades, nova, validar, mesclar, dias, pracas, plano, sugerir, ajustar, chaveAjuste, faixa };
})();

export { Capacidade };
