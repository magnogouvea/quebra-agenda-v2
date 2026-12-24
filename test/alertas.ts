// Regras do sino de alertas (src/ui/painel/alertas.ts)
import assert from "node:assert/strict";
import { maisRecentes, registrarAlertas, verAlertas } from "../src/ui/painel/alertas.ts";
import type { Atividade } from "../src/ui/types.ts";

const q = (id: string, fim: string) => ({ id, os: "1", fim, quebra: true, concl: true, st: "concluído" }) as Atividade;
const D = "2026-12-23";
// 1º arquivo do dia: só a última hora; depois, só o que entrou
const e1 = registrarAlertas(null, [q("a", "09:10"), q("b", "12:40"), q("c", "")], D, 10, 792)!;
const e2 = registrarAlertas(e1, [q("a", "09:10"), q("b", "12:40"), q("c", ""), q("d", "08:30"), q("e", "")], D, 20, 840)!;
const visto = verAlertas(e2, e2.novas);
assert.deepEqual([e1.novas, e2.novas, visto!.novas], [["b|1"], ["b|1", "d|1", "e|1"], []]);
assert.deepEqual(registrarAlertas(visto, [q("a", "09:10"), q("f", "14:20")], D, 30, 870)!.novas, ["f|1"]);
// revertida sai; repetido ou antigo não mexe; outro dia recomeça
const r = registrarAlertas(null, [q("a", "12:30"), q("b", "12:40")], D, 10, 792)!;
assert.deepEqual(registrarAlertas(r, [q("b", "12:40")], D, 20, 800)!.novas, ["b|1"]);
assert.equal(registrarAlertas(r, [q("z", "12:41")], D, 10, 792), r);
assert.equal(registrarAlertas(r, [q("z", "12:41")], "2026-12-22", 99, 792), r);
assert.deepEqual(registrarAlertas(r, [q("y", "08:20"), q("x", "07:00")], "2026-12-24", 30, 510)!.novas, ["y|1"]);
assert.deepEqual(maisRecentes([q("a", "09:10"), q("c", ""), q("b", "12:40")]).map((a) => a.id), ["b", "a", "c"]);
console.log("alertas: ok");
