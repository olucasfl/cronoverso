import test from "node:test";
import assert from "node:assert/strict";
import { momentoFinal, ordemPodio } from "./final.ts";

const row = (o: Record<string, unknown>) => ({ id: "x", nome: "N", hero: "bastiao", team: "solo", kills: 0, deaths: 0, assists: 0, damage: 0, blocked: 0, heal: 0, accuracy: 0, you: false, mvp: false, svp: false, ...o }) as never;

test("ordemPodio: MVP no centro e no máximo 6", () => {
  const rows = [1, 2, 3, 4, 5, 6, 7].map((k) => row({ id: `p${k}`, kills: k, mvp: k === 3 }));
  const o = ordemPodio(rows) as { id: string; mvp: boolean }[];
  assert.equal(o.length, 6);
  assert.equal(o.findIndex((r) => r.mvp), 2); // mesma regra que o 3D já usava
});
test("momentoFinal: vitória solo diz VOCÊ VENCEU; derrota solo nomeia o líder", () => {
  const rows = [row({ id: "a", you: true, kills: 5 }), row({ id: "b", nome: "Fulano", kills: 9 })];
  assert.equal(momentoFinal({ mode: "caos", result: "win", seconds: 10, rows } as never).quem, "VOCÊ VENCEU");
  const d = momentoFinal({ mode: "caos", result: "lose", seconds: 10, rows } as never);
  assert.equal(d.quem, "FULANO VENCEU"); assert.equal(d.sub, "9 abates");
});
test("momentoFinal: equipes e horda", () => {
  const rows = [row({ you: true, team: "a" }), row({ team: "b" })];
  assert.equal(momentoFinal({ mode: "arena2v2", result: "lose", seconds: 10, rows } as never).quem, "A EQUIPE RIVAL VENCEU");
  assert.equal(momentoFinal({ mode: "horda", result: "end", seconds: 90, wave: 4, rows } as never).quem, "");
});
