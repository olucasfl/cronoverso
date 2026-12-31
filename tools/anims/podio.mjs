// Poses do pódio (vitória e derrota) -> mesclam no clips.json que já existe, sem mexer nos outros clipes.
// Usa o esqueleto de referência gravado no próprio clips.json (src), então não precisa do X Bot nem dos pacotes originais.
// Uso (de dentro de cronoverso/): node tools/anims/podio.mjs Defeated.fbx Defeat.fbx Defeat_1.fbx Victory.fbx Victory_1.fbx
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import * as THREE from "three";
import { FBXLoader } from "./FBXLoaderTolerante.js";

const OUT = "public/models/arena/anims/clips.json";
const j = JSON.parse(fs.readFileSync(OUT, "utf8"));
const OSSOS = j.ossos, nomes = j.src.bones, hipsH = j.src.hipsH;
const rest = OSSOS.map((o) => new THREE.Quaternion(...j.src.restQ[nomes.indexOf(o)]));
const loader = new FBXLoader();
const lerFbx = (f) => { const b = fs.readFileSync(f); return loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };
const b64 = (i16) => Buffer.from(i16.buffer, i16.byteOffset, i16.byteLength).toString("base64");
const FPS = 30;

function converter(arq) {
  const fbx = lerFbx(arq), clip = fbx.animations[0];
  const byName = new Map(clip.tracks.map((t) => [t.name.replace(/^mixamorig[:_]?/, "mixamorig"), t]));
  // unidade do arquivo: quadril a mais de 10 = centímetros
  const hp = byName.get("mixamorigHips.position"); const hi = hp?.createInterpolant();
  const h0 = hi ? hi.evaluate(0)[1] : 0, unidade = h0 > 10 ? 0.01 : 1;
  const dur = clip.duration, n = Math.max(2, Math.round(dur * FPS) + 1);
  const q = new Int16Array(n * OSSOS.length * 4), hy = new Int16Array(n), tmp = new THREE.Quaternion();
  const interps = OSSOS.map((o) => byName.get(`mixamorig${o}.quaternion`)?.createInterpolant());
  for (let i = 0; i < n; i++) {
    const t = Math.min(dur, (i / (n - 1)) * dur);
    OSSOS.forEach((o, k) => {
      const it = interps[k];
      if (it) { const r = it.evaluate(t); tmp.set(r[0], r[1], r[2], r[3]).normalize(); } else tmp.copy(rest[k]);
      if (i > 0) { const p = ((i - 1) * OSSOS.length + k) * 4; if (tmp.x * q[p] + tmp.y * q[p + 1] + tmp.z * q[p + 2] + tmp.w * q[p + 3] < 0) tmp.set(-tmp.x, -tmp.y, -tmp.z, -tmp.w); }
      const p = (i * OSSOS.length + k) * 4;
      q[p] = Math.round(tmp.x * 32767); q[p + 1] = Math.round(tmp.y * 32767); q[p + 2] = Math.round(tmp.z * 32767); q[p + 3] = Math.round(tmp.w * 32767);
    });
    hy[i] = hi ? Math.round((hi.evaluate(t)[1] * unidade - hipsH) * 1000) : 0;
  }
  return { dur: +dur.toFixed(3), n, fps: FPS, loop: false, speed: 0, q: b64(q), hy: b64(hy), _h0: +(h0 * unidade).toFixed(3), _tracks: clip.tracks.length };
}

const [defeated, defeat, defeat1, victory, victory1] = process.argv.slice(2);
const ENT = { podio_derrota_0: defeated, podio_derrota_1: defeat, podio_derrota_2: defeat1, podio_vitoria_0: victory, podio_vitoria_1: victory1 };
for (const [nome, arq] of Object.entries(ENT)) {
  if (!arq) continue;
  const c = converter(arq);
  console.log(nome.padEnd(18), `${c.dur}s`, `${c.n}q`, `quadril ${c._h0} m (ref ${hipsH})`, `${c._tracks} trilhas`, `${((c.q.length + c.hy.length) / 1024).toFixed(0)} KB`);
  delete c._h0; delete c._tracks; j.clips[nome] = c;
}
fs.writeFileSync(OUT, JSON.stringify(j));
console.log("→", OUT, (fs.statSync(OUT).size / 1024).toFixed(0), "KB");
