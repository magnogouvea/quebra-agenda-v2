// Regras do topo do Painel (src/ui/painel/resumoDia.ts)
import assert from "node:assert/strict";
import { horaDoToa } from "../src/core/utils.ts";
import { distanciaDoLimite, filtrosDeAcao, fimDaJanela, haQuanto, minutoDosDados, partesDoDia, textoDoLimite } from "../src/ui/painel/resumoDia.ts";
import { Atividade } from "../src/ui/types.ts";

let ok = 0;
let falhas = 0;
function teste(nome: string, fn: { (): void; (): void; (): void; (): void; (): void; (): void; (): void; (): void; (): void; (): void; }) {
  try {
    fn();
    ok++;
    console.log(`  ok  ${nome}`);
  } catch (e: any) {
    falhas++;
    console.error(`  FALHA  ${nome}\n    ${e.message}`);
  }
}
const A = (st: string, extra = {}) => ({ st, concl: false, quebra: false, janela: "08 - 12", ...extra });

teste("acima do limite: tirando essas quebras o dia volta para a faixa melhor", () => {
  assert.deepEqual(distanciaDoLimite(87, 326), { tipo: "acima", n: 6, limite: 25 }); // 26,69% -> 81/326 = 24,85%
  assert.deepEqual(distanciaDoLimite(30, 100), { tipo: "acima", n: 3, limite: 27 });
  assert.deepEqual(distanciaDoLimite(1, 1), { tipo: "acima", n: 1, limite: 27 });
});
teste("dentro do OK: quantas quebras ainda cabem", () => {
  assert.deepEqual(distanciaDoLimite(10, 100), { tipo: "folga", n: 12, limite: 20 }); // 22/112 = 19,6%; 23/113 = 20,4%
  assert.deepEqual(distanciaDoLimite(20, 100), { tipo: "folga", n: 0, limite: 20 });
  assert.match(textoDoLimite(20, 100)!.forte, /No limite/);
});
teste("sem concluídas não há QB%", () => assert.equal(textoDoLimite(0, 0), null));
teste("as partes do dia somam o total, sem repetir atividade", () => {
  const lista = [
    A("concluído", { concl: true }),
    A("concluído", { concl: true, quebra: true }),
    A("cancelado", { concl: true, quebra: true }), // cancelada que conta no QB%
    A("cancelado"), // cancelada de VT: fora da conta
    A("concluído"), // concluída sem janela: fora da conta
    A("pendente"), A("em rota"), A("iniciado"), A("suspenso"), A("não concluído"),
  ];
  const p = Object.fromEntries(partesDoDia(lista).map((x) => [x.id, x.n]));
  assert.deepEqual(p, { conectados: 1, quebras: 2, iniciado: 1, "em rota": 1, pendente: 1, suspenso: 1, fora: 3 });
  for (const a of lista) assert.equal(partesDoDia(lista).filter((x) => x.filtro(a)).length, 1);
});
teste("fim da janela", () => {
  assert.deepEqual([fimDaJanela("08 - 12"), fimDaJanela("08:00 - 12:30"), fimDaJanela("8-11"), fimDaJanela(""), fimDaJanela("Imediata")], [720, 750, 660, null, null]);
});
teste("janela vencida e vencendo valem na hora do arquivo; iniciada e sem janela não entram", () => {
  const f = filtrosDeAcao(11 * 60 + 30);
  const t = (a: Atividade) => [f.vencidas(a), f.vencendo(a)];
  assert.deepEqual(t(A("pendente", { janela: "08 - 11" })), [true, false]);
  assert.deepEqual(t(A("em rota", { janela: "08 - 12" })), [false, true]);
  assert.deepEqual(t(A("pendente", { janela: "14 - 17" })), [false, false]);
  assert.deepEqual(t(A("iniciado", { janela: "08 - 11" })), [false, false]);
  assert.deepEqual(t(A("pendente", { janela: "" })), [false, false]);
  assert.equal(filtrosDeAcao(null).vencidas(A("pendente")), false);
});
teste("hora dos dados: mesmo dia, dia seguinte (acabou) e véspera (não começou)", () => {
  const em = (d: number | undefined, h: number | undefined, m: number | undefined) => new Date(2026, 11, d, h, m).getTime();
  assert.deepEqual([minutoDosDados("2026-12-23", em(23, 13, 12)), minutoDosDados("2026-12-23", em(24, 7, 0)), minutoDosDados("2026-12-23", em(22, 20, 0)), minutoDosDados("", 1)], [792, 1440, -1, null]);
});
teste("hora do TOA: o relógio do .xlsx (UTC) lido como hora local volta para a hora certa", () => {
  assert.equal(horaDoToa(new Date(2026, 11, 21, 17, 0).getTime()), Date.UTC(2026, 11, 21, 17, 0));
  assert.deepEqual([horaDoToa(0), horaDoToa(undefined)], [0, 0]);
});
teste("há quanto tempo", () => {
  const t = (h: number | undefined, m: number | undefined) => new Date(2026, 11, 23, h, m).getTime();
  assert.deepEqual([haQuanto(t(13, 12), t(13, 20)), haQuanto(t(11, 15), t(13, 20)), haQuanto(t(13, 20), t(13, 20)), haQuanto(t(13, 0) - 864e5, t(13, 20))], ["há 8 min", "há 2 h 05", "agora", null]);
});
console.log(`\n${ok} ok, ${falhas} falha(s)`);
if (falhas) process.exit(1);
