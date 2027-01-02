// Espera em pé dos três heróis do Mixamo (Homem de Ferro, Aranha e Capitão): reaproveita as duas paradas longas
// "Standing W Briefcase Idle" (idle_extra_a/b, já em clips.json) como `lobby_idle` e `lobby_idle_b` de cada um, em laço.
// As pontas dos dois clipes diferem menos de 1 grau, então o laço não dá salto. Rode depois do converter.mjs.
// Uso (de dentro de cronoverso/): node tools/anims/paradas.mjs
import fs from "node:fs";
const F = "public/models/arena/anims/clips.json";
const d = JSON.parse(fs.readFileSync(F, "utf8"));
for (const h of ["armadura", "tecelao", "bastiao"]) {
  d.clips[`${h}/lobby_idle`] = { ...d.clips.idle_extra_a, loop: true };
  d.clips[`${h}/lobby_idle_b`] = { ...d.clips.idle_extra_b, loop: true };
}
fs.writeFileSync(F, JSON.stringify(d));
console.log("paradas em pé aplicadas a armadura, tecelao e bastiao");
