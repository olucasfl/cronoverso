// Espera em pé dos três heróis do Mixamo (Homem de Ferro, Aranha e Capitão): usa a parada longa
// "Standing W Briefcase Idle 2" (`idle_natural`, de tools/anims/unico.mjs) como `lobby_idle` e `lobby_idle_b` de cada um, em laço. Rode depois do converter.mjs.
// Uso (de dentro de cronoverso/): node tools/anims/paradas.mjs
import fs from "node:fs";
const F = "public/models/arena/anims/clips.json";
const d = JSON.parse(fs.readFileSync(F, "utf8"));
for (const h of ["armadura", "tecelao", "bastiao"]) {
  // `idle_natural` (Standing W Briefcase Idle 2, tools/anims/unico.mjs): braços soltos e naturais; as outras duas deixavam os braços colados ou duros
  d.clips[`${h}/lobby_idle`] = { ...d.clips.idle_natural, loop: true };
  d.clips[`${h}/lobby_idle_b`] = { ...d.clips.idle_natural, loop: true };
}
fs.writeFileSync(F, JSON.stringify(d));
console.log("paradas em pé aplicadas a armadura, tecelao e bastiao");
