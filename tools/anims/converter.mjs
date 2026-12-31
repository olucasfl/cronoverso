// Converte os .fbx do Mixamo (sem pele) escolhidos em selecao.json num único clips.json compacto:
// só os ~22 ossos do corpo (sem dedos), quaternions em int16 em base64, deslocamento do quadril só em Y.
// Uso: XBOT_FBX=/caminho/X\ Bot.fbx node tools/anims/converter.mjs   (de dentro de cronoverso/)
// O X Bot (com pele) é o esqueleto de referência dos pacotes do Mixamo; não vai para o repositório (termos do Mixamo).
// arquivos com pele trazem textura embutida: o FBXLoader pede um `document`, que não existe no Node (as imagens não são usadas aqui)
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import * as THREE from "three";
import { FBXLoader } from "./FBXLoaderTolerante.js";

const RAW = "public/models/arena/anims_raw/";
const OUT = "public/models/arena/anims/clips.json";
const sel = JSON.parse(fs.readFileSync(process.env.SELECAO ?? "tools/anims/selecao.json", "utf8"));
const loader = new FBXLoader();
const lerFbx = (f) => { const b = fs.readFileSync(f); return loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ""); };

// ossos que viajam no arquivo (o resto fica na pose de repouso)
const OSSOS = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
  "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand",
  "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"];
const canon = (n) => n.replace(/^mixamorig[:_]?/, "");

// ---- esqueleto de origem (X Bot): hierarquia e repouso local, em metros
const xbot = lerFbx(process.env.XBOT_FBX ?? "tools/anims/xbot.fbx");
xbot.updateMatrixWorld(true);
const bones = []; xbot.traverse((o) => { if (o.isBone) bones.push(o); });
const hipsB = bones.find((b) => canon(b.name) === "Hips");
const hp = new THREE.Vector3().setFromMatrixPosition(hipsB.matrixWorld);
const unidade = hp.y > 10 ? 0.01 : 1; // cm -> m
const hipsH = hp.y * unidade;
const nomes = bones.map((b) => canon(b.name));
const pai = bones.map((b) => bones.indexOf(b.parent));
const src = {
  bones: nomes, parent: pai,
  restQ: bones.map((b) => b.quaternion.toArray().map((x) => +x.toFixed(5))),
  restP: bones.map((b) => b.position.toArray().map((x) => +(x * unidade).toFixed(5))),
  hipsH: +hipsH.toFixed(4),
};
console.log("X Bot:", bones.length, "ossos; quadril a", hipsH.toFixed(3), "m; unidade", unidade);

const b64 = (i16) => Buffer.from(i16.buffer, i16.byteOffset, i16.byteLength).toString("base64");

function converter(nome, { f, cut, fps = 30, loop = false }) {
  const clip = lerFbx(RAW + f).animations[0];
  const byName = new Map(clip.tracks.map((t) => [t.name, t]));
  const [t0, t1] = cut ?? [0, clip.duration];
  const dur = t1 - t0;
  const n = Math.max(2, Math.round(dur * fps) + (loop ? 0 : 1));
  const q = new Int16Array(n * OSSOS.length * 4);
  const tmp = new THREE.Quaternion();
  const interps = OSSOS.map((o) => byName.get(`mixamorig${o}.quaternion`)?.createInterpolant());
  const restOf = OSSOS.map((o) => bones[nomes.indexOf(o)].quaternion);
  const hipsPos = byName.get("mixamorigHips.position"); const hi = hipsPos?.createInterpolant();
  const hy = new Int16Array(n);
  const tempo = (i) => Math.min(t1, t0 + (i / (loop ? n : n - 1)) * dur);
  for (let i = 0; i < n; i++) {
    const t = tempo(i);
    OSSOS.forEach((o, k) => {
      const it = interps[k];
      if (it) { const r = it.evaluate(t); tmp.set(r[0], r[1], r[2], r[3]).normalize(); } else tmp.copy(restOf[k]);
      // sinal consistente com o quadro anterior (evita giro longo na interpolação)
      if (i > 0) { const p = (( (i - 1) * OSSOS.length) + k) * 4; if (tmp.x * q[p] + tmp.y * q[p + 1] + tmp.z * q[p + 2] + tmp.w * q[p + 3] < 0) tmp.set(-tmp.x, -tmp.y, -tmp.z, -tmp.w); }
      const p = (i * OSSOS.length + k) * 4;
      q[p] = Math.round(tmp.x * 32767); q[p + 1] = Math.round(tmp.y * 32767); q[p + 2] = Math.round(tmp.z * 32767); q[p + 3] = Math.round(tmp.w * 32767);
    });
    // altura do quadril em milímetros acima do repouso (só Y; X e Z viram a velocidade do clipe)
    hy[i] = hi ? Math.round((hi.evaluate(t)[1] * unidade - hipsH) * 1000) : 0;
  }
  let vel = 0;
  if (hi) { const a = Array.from(hi.evaluate(t0)), b = Array.from(hi.evaluate(t1)); vel = Math.hypot(b[0] - a[0], b[2] - a[2]) * unidade / Math.max(0.05, dur); }
  return { dur: +dur.toFixed(3), n, fps, loop, speed: +vel.toFixed(3), q: b64(q), hy: b64(hy) };
}

// SOMENTE=horda: converte só esse grupo e mescla no clips.json que já existe (os outros clipes ficam byte a byte iguais).
const somente = process.env.SOMENTE;
const antigo = somente && fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : null;
const clips = antigo ? antigo.clips : {};
for (const [grupo, lista] of Object.entries(sel)) {
  if (grupo.startsWith("_") || (somente && grupo !== somente)) continue;
  for (const [nome, cfg] of Object.entries(lista)) {
    const chave = grupo === "shared" ? nome : `${grupo}/${nome}`;
    clips[chave] = converter(chave, cfg);
    console.log(chave.padEnd(28), `${clips[chave].dur.toFixed(2)}s`, `${clips[chave].n}q`, `v=${clips[chave].speed} m/s`, `${((clips[chave].q.length + clips[chave].hy.length) / 1024).toFixed(0)} KB`);
  }
}
fs.mkdirSync("public/models/arena/anims", { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(antigo ? { ...antigo, clips } : { v: 1, ossos: OSSOS, src, clips }));
console.log("→", OUT, (fs.statSync(OUT).size / 1024).toFixed(0), "KB");
