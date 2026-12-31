// Gera os clipes do Colosso (Hulk) em public/models/arena/anims/clips.json, com chave `colosso/<nome>`.
//   node tools/hulk/clipes.mjs --gltf <scene.gltf do Hulk 2003> --mixamo <pasta com os .fbx do Mixamo> [--out clips.json]
// Duas origens:
//   1. "The Hulk 2003: Video Game" (CC-BY 4.0, TurkishDude; esqueleto de jogo `Pelvis_011`, `Shoulder_L_027`...). Os ossos têm outra pose de repouso
//      e outras proporções que o X Bot do Mixamo, então a conversão guarda o que o Retargeter lê: o tronco, a cabeça, as mãos e os pés entram
//      por giro de mundo; braços e pernas entram pela DIREÇÃO de cada osso (como o próprio Retargeter faz do lado do herói).
//   2. Clipes do Mixamo (nomes `mixamorig...`), na mesma conversão de tools/anims/podio.mjs, com fatias de tempo e o quadril normalizado
//      pela altura do esqueleto de origem (o Hulk do Mixamo é bem maior que o X Bot).
// Ferramenta de trabalho (fora do jogo). Mexe só nas chaves `colosso/*` do clips.json.
globalThis.window ??= { innerWidth: 1, innerHeight: 1 };
globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class {};
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "../anims/FBXLoaderTolerante.js";
import { CLIPES, MIXAMO } from "./clipes.spec.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i >= 0 ? process.argv[i + 1] : d; };
const GLTF = arg("gltf"), MIX = arg("mixamo"), OUT = arg("out", "public/models/arena/anims/clips.json");
if (!GLTF || !MIX) { console.error("uso: node tools/hulk/clipes.mjs --gltf <scene.gltf> --mixamo <pasta dos .fbx> [--out clips.json]"); process.exit(1); }

const j = JSON.parse(fs.readFileSync(OUT, "utf8"));
const OSSOS = j.ossos, SRC = j.src, FPS = 30, HIPS_H = SRC.hipsH;
const first = (n) => SRC.bones.indexOf(n);
const restQ = SRC.restQ.map((q) => new THREE.Quaternion(...q)), restP = SRC.restP.map((p) => new THREE.Vector3(...p));
// mundo de repouso do esqueleto de referência (X Bot): pais vêm antes dos filhos
const Wr = new Array(SRC.bones.length);
SRC.bones.forEach((_, i) => { const p = SRC.parent[i]; Wr[i] = p < 0 ? restQ[i].clone() : Wr[p].clone().multiply(restQ[i]); });
const parentCanon = (c) => ({ Hips: null, Spine: "Hips", Spine1: "Spine", Spine2: "Spine1", Neck: "Spine2", Head: "Neck", LeftShoulder: "Spine2", LeftArm: "LeftShoulder", LeftForeArm: "LeftArm", LeftHand: "LeftForeArm", RightShoulder: "Spine2", RightArm: "RightShoulder", RightForeArm: "RightArm", RightHand: "RightForeArm", LeftUpLeg: "Hips", LeftLeg: "LeftUpLeg", LeftFoot: "LeftLeg", LeftToeBase: "LeftFoot", RightUpLeg: "Hips", RightLeg: "RightUpLeg", RightFoot: "RightLeg", RightToeBase: "RightFoot" })[c];
const CHILD = { LeftArm: "LeftForeArm", LeftForeArm: "LeftHand", RightArm: "RightForeArm", RightForeArm: "RightHand", LeftUpLeg: "LeftLeg", LeftLeg: "LeftFoot", LeftFoot: "LeftToeBase", RightUpLeg: "RightLeg", RightLeg: "RightFoot", RightFoot: "RightToeBase" };
// direção do filho no espaço do osso (repouso): a posição local do filho
const childDirLocal = (c) => { const k = first(CHILD[c]); return restP[k].clone().normalize(); };
const ORDER = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"];
if (OSSOS.join() !== ORDER.join()) throw new Error("ordem dos ossos do clips.json mudou");

// ---------- origem 1: Hulk 2003 ----------
const G = JSON.parse(fs.readFileSync(GLTF, "utf8"));
delete G.images; delete G.textures; delete G.samplers;
G.materials = G.materials.map((m) => ({ name: m.name, pbrMetallicRoughness: {} }));
G.buffers[0].uri = "data:application/octet-stream;base64," + fs.readFileSync(path.join(path.dirname(GLTF), "scene.bin")).toString("base64");
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(JSON.stringify(G), "", res, rej));
const scene = gltf.scene; scene.updateMatrixWorld(true);
const nodes = new Map(); scene.traverse((o) => nodes.set(o.name, o));
const HB = { Hips: "Pelvis_011", Spine: "Spine_1_020", Spine1: "Spine_2_021", Spine2: "Spine_3_022", Neck: "Neck_023", Head: "Head_024" };
for (const [s, L] of [["Left", "L"], ["Right", "R"]]) Object.assign(HB, {
  [s + "Shoulder"]: `Clavicle_${L}_${L === "L" ? "026" : "036"}`, [s + "Arm"]: `Shoulder_${L}_${L === "L" ? "027" : "037"}`, [s + "ForeArm"]: `Elbow_${L}_${L === "L" ? "028" : "038"}`,
  [s + "Hand"]: `Wrist_${L}_${L === "L" ? "030" : "040"}`, [s + "UpLeg"]: `Hip_${L}_${L === "L" ? "012" : "016"}`, [s + "Leg"]: `Knee_${L}_${L === "L" ? "013" : "017"}`,
  [s + "Foot"]: `Ankle_${L}_${L === "L" ? "014" : "018"}`, [s + "ToeBase"]: `Ball_${L}_${L === "L" ? "015" : "019"}`,
});
for (const [c, n] of Object.entries(HB)) if (!nodes.has(n)) throw new Error("osso ausente: " + n + " (" + c + ")");
const hb = (c) => nodes.get(HB[c]);
// próximo ponto de cada osso de membro, para a direção (braço: ombro->cotovelo; antebraço: cotovelo->punho; coxa: quadril->joelho...)
const NEXT = { LeftArm: "LeftForeArm", LeftForeArm: "LeftHand", RightArm: "RightForeArm", RightForeArm: "RightHand", LeftUpLeg: "LeftLeg", LeftLeg: "LeftFoot", LeftFoot: "LeftToeBase", RightUpLeg: "RightLeg", RightLeg: "RightFoot", RightFoot: "RightToeBase" };
const wq = (o, q) => o.getWorldQuaternion(q);
// repouso (bind) do Hulk 2003
const bindW = {}; for (const c of ORDER) bindW[c] = wq(hb(c), new THREE.Quaternion());
const bindY = new THREE.Vector3(); hb("Hips").getWorldPosition(bindY);
const PEL_BIND_Y = bindY.y, YRATIO = PEL_BIND_Y / HIPS_H;       // o quadril do Hulk 2003 é ~1,23x mais alto que o do X Bot
const _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q = new THREE.Quaternion();
const mixer = new THREE.AnimationMixer(scene);
const clips2003 = new Map(gltf.animations.map((a) => [a.name.replace("hulk_skeleton|", "hlk_x|"), a]));
const clipOf = (n) => { const a = gltf.animations.find((c) => c.name === "hulk_skeleton|" + n || c.name === "hulk_skeleton|hlk_" + n); if (!a) throw new Error("clipe do Hulk 2003 não existe: " + n); return a; };

/** Amostra `[t0,t1]` do clipe do Hulk 2003 em quadros canônicos (quaternions locais do X Bot) e altura do quadril. */
function sample2003(clip, t0, t1) {
  mixer.stopAllAction(); const act = mixer.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
  const n = Math.max(2, Math.round((t1 - t0) * FPS) + 1);
  const frames = [], hy = [];
  for (let i = 0; i < n; i++) {
    const t = Math.min(clip.duration - 1e-4, t0 + (i / (n - 1)) * (t1 - t0));
    mixer.setTime(t); scene.updateMatrixWorld(true);
    const Wa = {}, qs = [];
    for (const c of ORDER) {
      const par = parentCanon(c), pw = par ? Wa[par] : null, k = first(c);
      let W;
      if (NEXT[c]) {
        // direção de mundo do osso no Hulk 2003 (de si até o próximo ponto)
        hb(c).getWorldPosition(_p); hb(NEXT[c]).getWorldPosition(_p2);
        const target = _p2.clone().sub(_p).normalize();
        const inh = (pw ? pw.clone() : new THREE.Quaternion()).multiply(restQ[k]);
        const cur = childDirLocal(c).applyQuaternion(inh);
        W = new THREE.Quaternion().setFromUnitVectors(cur, target).multiply(inh);
      } else {
        const d = wq(hb(c), _q).clone().multiply(bindW[c].clone().invert()); // giro de mundo desde o repouso
        W = d.multiply(Wr[k]);
      }
      Wa[c] = W;
      const local = pw ? pw.clone().invert().multiply(W) : W.clone();
      qs.push(local.normalize());
    }
    frames.push(qs);
    hb("Hips").getWorldPosition(_p); hy.push((_p.y - PEL_BIND_Y) / YRATIO);
  }
  return { frames, hy, dur: t1 - t0 };
}

// ---------- origem 2: Mixamo ----------
const fbxLoader = new FBXLoader();
const fbxCache = new Map();
function lerFbx(f) {
  if (!fbxCache.has(f)) { const b = fs.readFileSync(f); fbxCache.set(f, fbxLoader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "")); }
  return fbxCache.get(f);
}
const mixClip = (fbx) => fbx.animations.find((a) => a.name === "mixamo.com") ?? fbx.animations.at(-1);
function sampleMixamo(file, t0, t1, hipsOverride) {
  const fbx = lerFbx(file); const clip = mixClip(fbx);
  const by = new Map(clip.tracks.map((t) => [t.name.replace(/^mixamorig[:_]?/, "mixamorig"), t]));
  const hp = by.get("mixamorigHips.position"), hi = hp?.createInterpolant();
  // altura do quadril na pose de repouso do esqueleto de origem (m)
  let bindH = hipsOverride;
  if (!bindH) { fbx.updateMatrixWorld(true); let hb2; fbx.traverse((o) => { if (!hb2 && o.isBone && /mixamorigHips$/.test(o.name)) hb2 = o; }); hb2.getWorldPosition(_p); bindH = _p.y; }
  const unit = bindH > 10 ? 0.01 : 1;
  const ratio = (bindH * unit) / HIPS_H;
  const interps = ORDER.map((o) => by.get(`mixamorig${o}.quaternion`)?.createInterpolant());
  const n = Math.max(2, Math.round((t1 - t0) * FPS) + 1), frames = [], hy = [];
  for (let i = 0; i < n; i++) {
    const t = Math.min(clip.duration, t0 + (i / (n - 1)) * (t1 - t0));
    frames.push(ORDER.map((o, k) => { const it = interps[k]; if (!it) return restQ[first(o)].clone(); const r = it.evaluate(t); return new THREE.Quaternion(r[0], r[1], r[2], r[3]).normalize(); }));
    hy.push(hi ? (hi.evaluate(t)[1] * unit) / ratio - HIPS_H : 0);
  }
  return { frames, hy, dur: t1 - t0 };
}

// ---------- montagem ----------
const b64 = (i16) => Buffer.from(i16.buffer, i16.byteOffset, i16.byteLength).toString("base64");
function pack(segs, opt) {
  // concatena trechos (cada um já amostrado a 30 qps); suaviza as emendas com 2 quadros de mistura
  const frames = [], hy = [];
  for (const s of segs) { const start = frames.length; s.frames.forEach((f, i) => { frames.push(f); hy.push(s.hy[i]); }); void start; }
  // corta o arco do quadril nos saltos (a simulação cuida da altura): só o agachado fica
  const lim = opt.hyMax ?? 9, lo = opt.hyMin ?? -9;
  for (let i = 0; i < hy.length; i++) hy[i] = Math.max(lo, Math.min(lim, hy[i])) * (opt.hyScale ?? 1);
  if (opt.hyFlat) for (let i = 0; i < hy.length; i++) hy[i] = opt.hyFlat;
  // suavizar: filtro gaussiano no tempo (σ em quadros, circular se o clipe repete). O ambiente do Hulk 2003 vem tremido (mãos e antebraços saltam 25° entre quadros).
  if (opt.suavizar) {
    const sg = opt.suavizar, R = Math.ceil(sg * 3), M = frames.length, w = []; for (let d = -R; d <= R; d++) w.push(Math.exp(-(d * d) / (2 * sg * sg)));
    const src = frames.map((f) => f.map((qq) => qq.clone()));
    frames.forEach((f, i) => f.forEach((qq, k) => {
      const ref = src[i][k], acc = new THREE.Quaternion(0, 0, 0, 0); let tw = 0;
      for (let d = -R; d <= R; d++) {
        let jx = i + d; if (opt.loop) jx = ((jx % M) + M) % M; else jx = Math.max(0, Math.min(M - 1, jx));
        const o = src[jx][k], sgn = o.dot(ref) < 0 ? -1 : 1, ww = w[d + R]; tw += ww;
        acc.set(acc.x + o.x * sgn * ww, acc.y + o.y * sgn * ww, acc.z + o.z * sgn * ww, acc.w + o.w * sgn * ww);
      }
      qq.copy(acc.normalize());
    }));
  }
  const N = frames.length, q = new Int16Array(N * ORDER.length * 4), hyI = new Int16Array(N), tmp = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    ORDER.forEach((o, k) => {
      tmp.copy(frames[i][k]);
      if (i > 0) { const p = ((i - 1) * ORDER.length + k) * 4; if (tmp.x * q[p] + tmp.y * q[p + 1] + tmp.z * q[p + 2] + tmp.w * q[p + 3] < 0) tmp.set(-tmp.x, -tmp.y, -tmp.z, -tmp.w); }
      const p = (i * ORDER.length + k) * 4; q[p] = Math.round(tmp.x * 32767); q[p + 1] = Math.round(tmp.y * 32767); q[p + 2] = Math.round(tmp.z * 32767); q[p + 3] = Math.round(tmp.w * 32767);
    });
    hyI[i] = Math.round(hy[i] * 1000);
  }
  const dur = (N - 1) / FPS;
  return { dur: +dur.toFixed(3), n: N, fps: FPS, loop: !!opt.loop, speed: opt.speed ?? 0, q: b64(q), hy: b64(hyI) };
}
/** Instante do quadril mais baixo no começo do clipe (o fundo do agachado antes de decolar). */
function crouchTime(clip) {
  mixer.stopAllAction(); const act = mixer.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
  let best = 0, by = Infinity;
  for (let t = 0; t < clip.duration * 0.7; t += 1 / FPS) { mixer.setTime(t); scene.updateMatrixWorld(true); hb("Hips").getWorldPosition(_p); if (_p.y < by) { by = _p.y; best = t; } }
  return best;
}
/** Distância percorrida (m, escala do X Bot) pelo quadril na horizontal ao longo do clipe do Hulk 2003, dividida pelo tempo. */
// Passada proporcional à perna: quadril do modelo (0,816 m) x escala do Hulk em jogo (1,3) sobre o quadril do Hulk de 2003 (1,287 m).
const CORPO = (0.816 * 1.3) / 1.287;
function speed2003(clip) {
  mixer.stopAllAction(); const act = mixer.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
  mixer.setTime(0); scene.updateMatrixWorld(true); hb("Hips").getWorldPosition(_p); const a = _p.clone();
  mixer.setTime(clip.duration - 1e-3); scene.updateMatrixWorld(true); hb("Hips").getWorldPosition(_p); const d = _p.clone().sub(a); d.y = 0;
  const side = d.x, fwd = d.z;
  return { v: d.length() / clip.duration / YRATIO, fwd: fwd / clip.duration / YRATIO, side: side / clip.duration / YRATIO };
}

/** Reamostra um trecho por um fator de tempo (>1 = mais lento), com slerp entre quadros. */
function esticar(seg, f) {
  const N = seg.frames.length, M = Math.max(2, Math.round((N - 1) * f) + 1), frames = [], hy = [];
  for (let i = 0; i < M; i++) {
    const u = (i / (M - 1)) * (N - 1), a = Math.floor(u), b = Math.min(N - 1, a + 1), k = u - a;
    frames.push(seg.frames[a].map((qa, j) => qa.clone().slerp(seg.frames[b][j], k)));
    hy.push(seg.hy[a] * (1 - k) + seg.hy[b] * k);
  }
  return { ...seg, frames, hy };
}
/** `n` quadros que levam o último quadro de `a` ao primeiro de `b` (transição entre dois trechos de origem diferente). */
function ponte(a, b, n) {
  const fa = a.frames.at(-1), fb = b.frames[0], frames = [], hy = [];
  for (let i = 1; i <= n; i++) { const k = i / (n + 1); frames.push(fa.map((qa, j) => qa.clone().slerp(fb[j], k))); hy.push(a.hy.at(-1) * (1 - k) + b.hy[0] * k); }
  return { frames, hy, dur: n / FPS };
}

const report = [];
for (const spec of CLIPES) {
  const segs = [];
  for (const s of spec.de) {
    let seg;
    if (s.mixamo) seg = sampleMixamo(path.join(MIX, s.mixamo), s.t0 ?? 0, s.t1 ?? mixClip(lerFbx(path.join(MIX, s.mixamo))).duration, s.hips);
    else { const c = clipOf(s.clip); seg = sample2003(c, s.t0 === "crouch" ? crouchTime(c) : s.t0 ?? 0, s.t1 ?? c.duration); }
    if (s.estica) seg = esticar(seg, s.estica);
    if (s.ponte && segs.length) segs.push(ponte(segs.at(-1), seg, s.ponte));
    segs.push(seg);
  }
  let speed = spec.speed ?? 0, info = "";
  if (spec.medeVelocidade) { const m = speed2003(clipOf(spec.de[0].clip)); speed = +(m.v * CORPO).toFixed(3); info = ` frente ${m.fwd.toFixed(2)} lado(+x=esq) ${m.side.toFixed(2)} m/s`; }
  const c = pack(segs, { ...spec, speed });
  // laço: diferença entre o primeiro e o último quadro (rad médio nos ossos principais)
  let loopErr = 0; { const f0 = segs[0].frames[0], f1 = segs[segs.length - 1].frames.at(-1); f0.forEach((q0, k) => { loopErr += 2 * Math.acos(Math.min(1, Math.abs(q0.dot(f1[k])))); }); loopErr /= f0.length; }
  j.clips["colosso/" + spec.nome] = c;
  report.push(`colosso/${spec.nome.padEnd(16)} ${String(c.dur).padStart(5)}s ${String(c.n).padStart(3)}q ${spec.loop ? "L" : " "} sp${speed}${info} fim-inicio ${loopErr.toFixed(3)} rad`);
}
fs.writeFileSync(OUT, JSON.stringify(j));
console.log(report.join("\n"));
console.log("→", OUT, (fs.statSync(OUT).size / 1024).toFixed(0), "KB");
