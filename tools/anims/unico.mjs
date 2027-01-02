// Converte UM .fbx do Mixamo (sem pele) e grava como `<chave>` no clips.json, usando o esqueleto de referência que já está lá (não precisa do X Bot).
// Uso: node tools/anims/unico.mjs <arquivo.fbx> <chave> [loop=1] [fps=30]
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import * as THREE from "three";
import { FBXLoader } from "./FBXLoaderTolerante.js";

const [file, chave, loopArg = "1", fpsArg = "30"] = process.argv.slice(2);
const OUT = "public/models/arena/anims/clips.json";
const j = JSON.parse(fs.readFileSync(OUT, "utf8"));
const OSSOS = j.ossos, hipsH = j.src.hipsH, loop = loopArg === "1", fps = +fpsArg;
const b = fs.readFileSync(file);
const clip = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "").animations[0];
const byName = new Map(clip.tracks.map((t) => [t.name, t]));
const dur = clip.duration, n = Math.max(2, Math.round(dur * fps) + (loop ? 0 : 1));
const q = new Int16Array(n * OSSOS.length * 4), tmp = new THREE.Quaternion();
const interps = OSSOS.map((o) => byName.get(`mixamorig${o}.quaternion`)?.createInterpolant());
const hip = byName.get("mixamorigHips.position")?.createInterpolant();
const restOf = OSSOS.map((o) => new THREE.Quaternion(...j.src.restQ[j.src.bones.indexOf(o)]));
const hy = new Int16Array(n), unidade = 0.01;
for (let i = 0; i < n; i++) {
  const t = Math.min(dur, (i / (loop ? n : n - 1)) * dur);
  OSSOS.forEach((o, k) => {
    const it = interps[k];
    if (it) { const r = it.evaluate(t); tmp.set(r[0], r[1], r[2], r[3]).normalize(); } else tmp.copy(restOf[k]);
    if (i > 0) { const p = ((i - 1) * OSSOS.length + k) * 4; if (tmp.x * q[p] + tmp.y * q[p + 1] + tmp.z * q[p + 2] + tmp.w * q[p + 3] < 0) tmp.set(-tmp.x, -tmp.y, -tmp.z, -tmp.w); }
    const p = (i * OSSOS.length + k) * 4;
    q[p] = Math.round(tmp.x * 32767); q[p + 1] = Math.round(tmp.y * 32767); q[p + 2] = Math.round(tmp.z * 32767); q[p + 3] = Math.round(tmp.w * 32767);
  });
  hy[i] = hip ? Math.round((hip.evaluate(t)[1] * unidade - hipsH) * 1000) : 0;
}
// o personagem do arquivo tem a perna mais longa que o X Bot: só a oscilação do quadril interessa, o nível fica no de HY_BASE (mm, padrão -13 como as outras esperas)
{ const mean = hy.reduce((a, x) => a + x, 0) / n, base = +(process.env.HY_BASE ?? -13); for (let i = 0; i < n; i++) hy[i] = Math.round(hy[i] - mean + base); }
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
j.clips[chave] = { dur: +dur.toFixed(3), n, fps, loop, speed: 0, q: b64(q), hy: b64(hy) };
fs.writeFileSync(OUT, JSON.stringify(j));
console.log(chave, dur.toFixed(2) + "s", n + "q", "hips y(mm)", Math.min(...hy), Math.max(...hy));
