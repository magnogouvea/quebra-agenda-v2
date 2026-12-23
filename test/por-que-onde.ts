// Motivos comparados, janelas, meta do dia e copiar resumo
import assert from "node:assert/strict";
import { compararMotivos, registrarDia } from "../src/ui/painel/diasMotivos.ts";
import { janelasDoDia, metaDoDia, minutoTexto, textoDaMeta } from "../src/ui/painel/resumoDia.ts";
import { montarResumo } from "../src/ui/painel/copiarResumo.ts";
const A = "106 - CLIENTE AUSENTE", B = "203 - REDE EXTERNA COM PROBLEMA";
const q = (cb: string, n: number, x = {}) => Array.from({ length: n }, () => ({ cb, quebra: true, concl: true, st: "concluído", janela: "08 - 12", regional: "RBS", ...x }));
const ok = (n: number, x = {}) => Array.from({ length: n }, () => ({ cb: "409 - OK", quebra: false, concl: true, st: "concluído", janela: "08 - 12", regional: "RBS", ...x }));
const ab = (st: string, n: number, janela = "08 - 12") => Array.from({ length: n }, () => ({ st, quebra: false, concl: false, janela, regional: "RBS" }));
let n = 0;
const teste = (nome: string, f: { (): void; (): void; (): void; (): void; (): void; (): void; }) => { f(); n++; console.log(`  ok  ${nome}`); };

teste("motivos: compara só com dias anteriores, na mesma regional e segmento", () => {
  let d = {};
  d = registrarDia(d, "2026-12-21", 1, { T: [...q(A, 2), ...q(B, 8), ...q(A, 50, { regional: "RMG" }), ...ok(9)] });
  d = registrarDia(d, "2026-12-22", 1, { T: [...q(A, 3), ...q(B, 7)] });
  d = registrarDia(d, "2026-12-23", 1, { T: q(A, 99) }); // o próprio dia não entra
  d = registrarDia(d, "2026-12-24", 1, { T: q(A, 99) }); // nem os seguintes
  const r = compararMotivos([...q(A, 6), ...q(B, 4)], d, "2026-12-23", "T", "RBS");
  assert.equal(r.dias, 2);
  assert.deepEqual(r.linhas.map((l) => [l.cod, l.n, l.pct, l.antes, l.acima]), [[A, 6, 60, 25, true], [B, 4, 40, 75, false]]);
  assert.equal(compararMotivos(q(A, 6), d, "2026-12-23", "X", "RBS").linhas[0].antes, null);
});
teste("motivos: vale o arquivo gerado mais tarde e guarda 15 dias", () => {
  let d = registrarDia({}, "2026-12-01", 10, { T: q(A, 1) });
  assert.equal(registrarDia(d, "2026-12-01", 9, { T: q(A, 5) }), d);
  assert.equal(registrarDia(d, "2026-12-01", 11, { T: q(A, 5) })["2026-12-01"].segmentos.T.RBS[A], 5);
  for (let i = 2; i <= 20; i++) d = registrarDia(d, `2026-12-${String(i).padStart(2, "0")}`, 1, { T: q(A, 1) });
  assert.deepEqual([Object.keys(d).length, Object.keys(d)[0]], [15, "2026-12-06"]);
});
teste("meta do dia", () => {
  // 30 quebras em 100, 100 abertas, limite 27%: 54 no fim, então mais 24
  assert.deepEqual(metaDoDia([...q(A, 30), ...ok(70), ...ab("pendente", 100)]), { limite: 27, abertas: 100, podem: 24 });
  assert.match(String(textoDaMeta([...q(A, 50), ...ok(50), ...ab("pendente", 2)])), /fora de alcance/);
  assert.match(String(textoDaMeta([...q(A, 1), ...ok(99), ...ab("em rota", 2)])), /garantida/);
  assert.equal(textoDaMeta([...q(A, 1), ...ok(9)]), null); // nada aberto
  assert.equal(textoDaMeta(ab("pendente", 3)), null); // nada concluído
});
teste("janelas: prazo, paradas e soma das partes", () => {
  const l = [...ok(3), ...ab("pendente", 2), ...ab("iniciado", 1), ...ab("em rota", 1, "10 - 14"), ...ab("pendente", 1, "")];
  const j = janelasDoDia(l, 792);
  assert.deepEqual(j.map((x) => [x.janela, x.total, x.falta, x.paradas]), [["08 - 12", 6, -72, 2], ["10 - 14", 1, 48, 1], ["Sem janela", 1, null, 1]]);
  for (const x of j) assert.equal(x.partes.reduce((s, p) => s + p.n, 0), x.total);
  assert.deepEqual([minutoTexto(48), minutoTexto(125), minutoTexto(120)], ["48 min", "2 h 05", "2 h"]);
});
teste("copiar resumo só leva totais", () => {
  const l = [...q(A, 30, { ctr: "8000001", login: "Z999", endCompleto: "RUA X" }), ...ok(70), ...ab("pendente", 100)];
  const t = montarResumo({ lista: l, dia: "2026-12-23", gerado: new Date(2026, 11, 23, 13, 12).getTime(), regional: "RBS", segmento: "TODOS", temFiltro: true });
  assert.match(t, /23\/12 às 13:12 \(com filtros\)/);
  assert.match(t, /30,00% \(30 de 100 concluídas\)/);
  assert.match(t, /janela vencida: 100/);
  assert.match(t, /Cliente ausente: 30 \(100%\)/);
  assert.doesNotMatch(t, /8000001|Z999|RUA X/);
});
console.log(`${n} ok, 0 falha(s)`);
