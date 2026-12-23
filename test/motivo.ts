// Motivo principal do ranking (src/ui/painel/motivo.ts)
import assert from "node:assert/strict";
import { codigoFrase, motivoPrincipal } from "../src/ui/painel/motivo.ts";
const q = (cb: string, n = 1) => Array.from({ length: n }, () => ({ cb, quebra: true }));
const A = "106 - CLIENTE AUSENTE", B = "217 - BACKBONE GPON COM PROBLEMA", C = "125 - CLIENTE DESISTE DA AGENDA";
const r = (l: any[]) => { const m = motivoPrincipal(l); return m && `${m.texto}: ${m.conta}`; };
assert.equal(codigoFrase(B), "Backbone GPON com problema");
assert.equal(codigoFrase(""), "Sem código de baixa");
assert.equal(codigoFrase("106"), "Código 106");
assert.equal(r([...q(A, 3), ...q(B), { cb: B, quebra: false }, { cb: B, quebra: false }, { cb: B, quebra: false }]), "Cliente ausente: 3 das 4 quebras"); // só conta quebra
assert.equal(r([...q(A, 2), ...q(B, 2), ...q(C)]), "Cliente ausente e backbone GPON com problema: 2 de 5 quebras cada");
assert.equal(r([...q(A), ...q(B), ...q(C)]), "Sem um motivo principal: 3 códigos em 3 quebras");
assert.equal(r(q(A)), "Cliente ausente: 1 quebra");
assert.equal(r(q(A, 5)), "Cliente ausente: todas as 5 quebras");
assert.equal(r(q("", 2)), "Sem código de baixa: todas as 2 quebras");
assert.equal(r([{ cb: A, quebra: false }]), null);
console.log("motivo principal: ok");
