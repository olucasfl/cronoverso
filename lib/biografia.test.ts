import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PERSONAGENS } from "../data/personagens.ts";
import { BIOGRAFIAS } from "./biografia.ts";

const ids = new Set(JSON.parse(readFileSync(new URL("../data/titulos.json", import.meta.url), "utf8")).map((t: { id: string }) => t.id));

test("cada história é de um personagem, cita só títulos em que ele aparece e tem fonte", () => {
  for (const [id, bio] of Object.entries(BIOGRAFIAS)) {
    const p = PERSONAGENS.find((x) => x.id === id);
    assert.ok(p, `personagem desconhecido: ${id}`);
    for (const c of bio!.telas) {
      assert.ok(ids.has(c.titulo), `${id}: título ${c.titulo}`);
      assert.ok(p.aparicoes.some((a) => a.titulo === c.titulo), `${id} não aparece em ${c.titulo}`);
      assert.ok(c.subtitulo && c.paragrafos.length, `${id}/${c.titulo} vazio`);
    }
    assert.ok(bio!.quadrinhos.estreia && bio!.quadrinhos.blocos.length, `${id}: quadrinhos`);
    assert.ok(bio!.fontes.every((f) => f.startsWith("https://")) && bio!.fontes.length, `${id}: fontes`);
  }
});
