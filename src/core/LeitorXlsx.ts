// CONVERTIDO para TypeScript a partir do Farol v6.87 (js/services/LeitorXlsx.js).
// Não é mais copiado pela sincronização: scripts/convertidos.json guarda o hash do
// arquivo do Farol usado aqui e "npm run sincronizar" avisa quando ele muda lá (aí a
// mudança tem de ser trazida para cá à mão). A lógica é a MESMA do Farol; os testes
// dele (npm run test:farol) conferem.
import type { Dicionario } from "./tipos";
/**
 * LeitorXlsx — leitor RÁPIDO de .xlsx para arquivos grandes (como o do TOA).
 *
 * Em vez de montar a planilha inteira na memória, descompacta a aba com o
 * descompactador do próprio navegador (DecompressionStream) e lê as linhas
 * aos pedaços, entregando cada uma a quem chamou. As colunas que não
 * interessam nem chegam a ser convertidas.
 *
 * Se o navegador ou o arquivo não permitir (ex.: .xls antigo), lança erro
 * e quem chamou usa o SheetJS no lugar.
 */
class LeitorXlsx {
  static suportado() {
    return (
      typeof DecompressionStream === "function" &&
      typeof TextDecoderStream === "function" &&
      typeof Blob === "function"
    );
  }

  // ---------- ZIP ----------

  static _listarZip(buf: ArrayBuffer) {
    const dv = new DataView(buf);
    let eocd = -1;
    for (
      let i = buf.byteLength - 22;
      i >= Math.max(0, buf.byteLength - 66000);
      i--
    ) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error("não é um arquivo .xlsx (zip)");
    const total = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const dec = new TextDecoder();
    const entradas = new Map<any, any>();
    for (let n = 0; n < total; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("zip inválido");
      const metodo = dv.getUint16(p + 10, true);
      const hora = dv.getUint16(p + 12, true);
      const data = dv.getUint16(p + 14, true);
      const comprimido = dv.getUint32(p + 20, true);
      const tamanho = dv.getUint32(p + 24, true);
      const lenNome = dv.getUint16(p + 28, true);
      const lenExtra = dv.getUint16(p + 30, true);
      const lenComent = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const nome = dec.decode(new Uint8Array(buf, p + 46, lenNome));
      if (comprimido === 0xffffffff || local === 0xffffffff)
        throw new Error("zip64 não suportado");
      const quando = new Date(
        1980 + (data >> 9),
        ((data >> 5) & 15) - 1,
        data & 31,
        hora >> 11,
        (hora >> 5) & 63,
        (hora & 31) * 2,
      ).getTime();
      entradas.set(nome.replace(/^\/+/, ""), {
        nome,
        metodo,
        comprimido,
        tamanho,
        local,
        quando,
      });
      p += 46 + lenNome + lenExtra + lenComent;
    }
    return entradas;
  }

  static _fluxo(buf: any, entrada: Dicionario, aoLerBytes?: any) {
    const dv = new DataView(buf);
    if (dv.getUint32(entrada.local, true) !== 0x04034b50)
      throw new Error("zip inválido");
    const inicio =
      entrada.local +
      30 +
      dv.getUint16(entrada.local + 26, true) +
      dv.getUint16(entrada.local + 28, true);
    let fluxo = new Blob([
      new Uint8Array(buf, inicio, entrada.comprimido),
    ]).stream();
    if (aoLerBytes) {
      let lidos = 0;
      fluxo = fluxo.pipeThrough(
        new TransformStream({
          transform(chunk, ctrl) {
            lidos += chunk.byteLength;
            aoLerBytes(lidos, entrada.comprimido);
            ctrl.enqueue(chunk);
          },
        }),
      );
    }
    if (entrada.metodo === 8)
      fluxo = fluxo.pipeThrough(new DecompressionStream("deflate-raw"));
    else if (entrada.metodo !== 0)
      throw new Error("compressão do zip não suportada");
    return fluxo.pipeThrough(new TextDecoderStream("utf-8"));
  }

  static async _textoInteiro(buf: any, entrada: any) {
    let s = "";
    const leitor = this._fluxo(buf, entrada).getReader();
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      s += value;
    }
    return s;
  }

  // ---------- XML ----------

  static _decodificar(s: string) {
    if (s.indexOf("&") < 0) return s;
    return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_: any, e: any) => {
      if (e[0] === "#") {
        const cp =
          e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
      }
      return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Dicionario)[e];
    });
  }

  static _textoDosT(xml: string) {
    let out = "";
    const re = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g;
    let m;
    while ((m = re.exec(xml))) out += m[1];
    return this._decodificar(out);
  }

  static _indiceColuna(letras: string) {
    let n = 0;
    for (let i = 0; i < letras.length; i++)
      n = n * 26 + (letras.charCodeAt(i) - 64);
    return n - 1;
  }

  // Abas do workbook.xml, na ordem: [{ nome, rid }]
  static _abasDoWorkbook(wb: string) {
    const abas = [];
    const re = /<(?:\w+:)?sheet\b([^>]*)>/g;
    let m;
    while ((m = re.exec(wb))) {
      const nome = /\bname="([^"]*)"/.exec(m[1]);
      const rid = /\br:id="([^"]+)"/.exec(m[1]);
      if (rid)
        abas.push({
          nome: this._decodificar(nome ? nome[1] : ""),
          rid: rid[1],
        });
    }
    return abas;
  }

  /** Nomes das abas do arquivo (sem ler as linhas). */
  /** Primeira linha não vazia da 1ª aba (para reconhecer o tipo do arquivo pelo cabeçalho). */
  static async primeiraLinha(file: any) {
    let achada = null;
    const PARAR = { parar: true };
    try {
      await this.lerLinhas(file, {
        aoLinha: (l: any[]) => {
          if (l && l.some((c: any) => c !== null && c !== undefined && c !== "")) {
            achada = l;
            throw PARAR;
          }
        },
      });
    } catch (e: any) {
      if (e !== PARAR) throw e;
    }
    return achada;
  }

  static async listarAbas(file: Dicionario) {
    const buf = await file.arrayBuffer();
    const entradas = this._listarZip(buf);
    const wbNome = [...entradas.keys()].find((n) =>
      /(^|\/)workbook\.xml$/i.test(n),
    );
    if (!wbNome) return [];
    return this._abasDoWorkbook(
      await this._textoInteiro(buf, entradas.get(wbNome)),
    ).map((a) => a.nome);
  }

  // Encontra a aba pelo nome (ou a 1ª) pelo workbook.xml (+ rels); se não der, pega o primeiro sheetN.xml
  static async _acharAba(buf: any, entradas: Map<any, any>, nomeAba: any = null) {
    const wbNome = [...entradas.keys()].find((n) =>
      /(^|\/)workbook\.xml$/i.test(n),
    );
    if (wbNome) {
      try {
        const wb = await this._textoInteiro(buf, entradas.get(wbNome));
        const abas = this._abasDoWorkbook(wb);
        const chave = (x: any) =>
          String(x || "")
            .trim()
            .toUpperCase();
        const escolhida = nomeAba
          ? abas.find((x) => chave(x.nome) === chave(nomeAba))
          : abas[0];
        if (nomeAba && !escolhida)
          throw Object.assign(new Error(`aba "${nomeAba}" não encontrada`), {
            abaFaltando: true,
          });
        const rid: any = escolhida ? [null, escolhida.rid] : null;
        const pasta = wbNome.includes("/")
          ? wbNome.slice(0, wbNome.lastIndexOf("/") + 1)
          : "";
        const relsNome = `${pasta}_rels/workbook.xml.rels`;
        if (rid && entradas.has(relsNome)) {
          const rels = await this._textoInteiro(buf, entradas.get(relsNome));
          const re = new RegExp(
            `<Relationship\\b[^>]*Id="${rid[1].replace(/[^\w]/g, "")}"[^>]*>`,
          );
          const rel = re.exec(rels);
          const alvo = rel && /Target="([^"]+)"/.exec(rel[0]);
          if (alvo) {
            let caminho = alvo[1].startsWith("/")
              ? alvo[1].slice(1)
              : pasta + alvo[1];
            const partes = [];
            for (const p of caminho.split("/")) {
              if (p === "..") partes.pop();
              else if (p && p !== ".") partes.push(p);
            }
            caminho = partes.join("/");
            if (entradas.has(caminho)) return entradas.get(caminho);
          }
        }
      } catch (e: any) {
        if (e.abaFaltando) throw e;
        /* tenta pelo nome abaixo */
      }
    }
    if (nomeAba) throw new Error(`aba "${nomeAba}" não encontrada`);
    const nomes = [...entradas.keys()]
      .filter((n) => /(^|\/)sheet\d*\.xml$/i.test(n))
      .sort();
    if (!nomes.length) throw new Error("aba não encontrada no arquivo");
    return entradas.get(nomes[0]);
  }
  static async lerLinhas(
    file: Dicionario,
    { aoLinha, colunasUteis, aoProgresso, aba: nomeAba }: Dicionario = {},
  ) {
    const buf = await file.arrayBuffer();
    const entradas = this._listarZip(buf);
    const aba = await this._acharAba(buf, entradas, nomeAba || null);

    let compartilhadas = null;
    const ssNome = [...entradas.keys()].find((n) =>
      /(^|\/)sharedStrings\.xml$/i.test(n),
    );
    if (ssNome) {
      const xml = await this._textoInteiro(buf, entradas.get(ssNome));
      compartilhadas = [];
      const re = /<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g;
      let m;
      while ((m = re.exec(xml))) compartilhadas.push(this._textoDosT(m[1]));
    }

    const reCelula = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
    const reRef = /\br="([A-Z]+)\d*"/;
    const reTipo = /\bt="(\w+)"/;
    const reValor = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/;

    const processarLinha = (xml: string) => {
      const uteis = colunasUteis ? colunasUteis() : null;
      const linha = [];
      let pos = 0;
      let m;
      reCelula.lastIndex = 0;
      while ((m = reCelula.exec(xml))) {
        const attrs = m[1];
        const ref = reRef.exec(attrs);
        const col = ref ? this._indiceColuna(ref[1]) : pos;
        pos = col + 1;
        if (uteis && !uteis.has(col)) continue;
        const corpo = m[2];
        if (!corpo) {
          linha[col] = null;
          continue;
        }
        const tipo = (reTipo.exec(attrs) || [])[1] || "n";
        let valor;
        if (tipo === "inlineStr") {
          valor = this._textoDosT(corpo);
        } else {
          const v = reValor.exec(corpo);
          const bruto = v ? v[1] : "";
          if (tipo === "s")
            valor = compartilhadas ? (compartilhadas[Number(bruto)] ?? "") : "";
          else if (tipo === "str" || tipo === "e")
            valor = this._decodificar(bruto);
          else if (tipo === "b") valor = bruto === "1";
          else valor = bruto === "" ? null : Number(bruto);
        }
        linha[col] = valor === "" ? null : valor;
      }
      for (let i = 0; i < linha.length; i++)
        if (linha[i] === undefined) linha[i] = null;
      aoLinha(linha);
    };

    const leitor = this._fluxo(
      buf,
      aba,
      (lidos: number, total: number) => aoProgresso && aoProgresso(lidos / total),
    ).getReader();
    let resto = "";
    let pausa = Date.now();
    const reLinha = /<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
    for (;;) {
      const { value, done } = await leitor.read();
      if (value) resto += value;
      // processa até a última linha completa: o fim de "</row>" ou o começo da última "<row"
      // (linhas vazias vêm como "<row .../>", sem "</row>": sem isso, milhares delas se
      // acumulariam na memória até o fim do arquivo)
      const ns = resto.lastIndexOf(":row "); // "<x:row ...": corta no "<" do prefixo
      const fim = done ? resto.length : Math.max(resto.lastIndexOf("</row>") + 6, resto.lastIndexOf("<row"), ns > 0 ? resto.lastIndexOf("<", ns) : -1);
      if (fim > 5) {
        const bloco = resto.slice(0, fim);
        resto = resto.slice(fim);
        reLinha.lastIndex = 0;
        let m;
        while ((m = reLinha.exec(bloco))) processarLinha(m[1] || "");
      }
      if (done) break;
      // de tempos em tempos, dá a vez à tela (barra de progresso)
      if (Date.now() - pausa > 120) {
        await new Promise((r) => setTimeout(r, 0));
        pausa = Date.now();
      }
    }
    return { geradoEm: aba.quando || null };
  }
}

export { LeitorXlsx };
