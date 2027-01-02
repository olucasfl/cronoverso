// Gera os clipes do Optimus Prime em public/models/arena/anims/clips.json, com chave `optimus/<nome>`.
//   node tools/optimus/clipes.mjs --gltf <scene.gltf do Eternal War> [--out clips.json]
// Origem única: "Transformers Eternal War Optimus Prime" (CC-BY 4.0, OrangeSauceu; esqueleto Biped 3ds Max `Bip001 ...`).
// Mesma conversão de tools/hulk/clipes.mjs: tronco, cabeça, mãos e pés entram pelo giro de mundo desde o repouso, braços e pernas pela DIREÇÃO
// de cada osso; o Retargeter do jogo faz a volta no esqueleto do Optimus 2007. O Biped tem só dois ossos de coluna (`Spine`, `Spine1`): o
// canônico `Spine2` segue o `Spine1`. Os clipes do Eternal War andam no lugar, então a velocidade vem da planta do pé (o pé mais lento em cada quadro).
// Ferramenta de trabalho (fora do jogo). Mexe só nas chaves `optimus/*` do clips.json.
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { carregaGltf } from "./carrega.mjs";
import { CLIPES, QUADRIL_HEROI } from "./clipes.spec.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i >= 0 ? process.argv[i + 1] : d; };
const GLTF = arg("gltf"), OUT = arg("out", "public/models/arena/anims/clips.json");
if (!GLTF) { console.error("uso: node tools/optimus/clipes.mjs --gltf <scene.gltf> [--out clips.json]"); process.exit(1); }

const j = JSON.parse(fs.readFileSync(OUT, "utf8"));
const OSSOS = j.ossos, SRC = j.src, FPS = 30, HIPS_H = SRC.hipsH;
const first = (n) => SRC.bones.indexOf(n);
const restQ = SRC.restQ.map((q) => new THREE.Quaternion(...q)), restP = SRC.restP.map((p) => new THREE.Vector3(...p));
const Wr = new Array(SRC.bones.length);
SRC.bones.forEach((_, i) => { const p = SRC.parent[i]; Wr[i] = p < 0 ? restQ[i].clone() : Wr[p].clone().multiply(restQ[i]); });
const parentCanon = (c) => ({ Hips: null, Spine: "Hips", Spine1: "Spine", Spine2: "Spine1", Neck: "Spine2", Head: "Neck", LeftShoulder: "Spine2", LeftArm: "LeftShoulder", LeftForeArm: "LeftArm", LeftHand: "LeftForeArm", RightShoulder: "Spine2", RightArm: "RightShoulder", RightForeArm: "RightArm", RightHand: "RightForeArm", LeftUpLeg: "Hips", LeftLeg: "LeftUpLeg", LeftFoot: "LeftLeg", LeftToeBase: "LeftFoot", RightUpLeg: "Hips", RightLeg: "RightUpLeg", RightFoot: "RightLeg", RightToeBase: "RightFoot" })[c];
const CHILD = { LeftArm: "LeftForeArm", LeftForeArm: "LeftHand", RightArm: "RightForeArm", RightForeArm: "RightHand", LeftUpLeg: "LeftLeg", LeftLeg: "LeftFoot", LeftFoot: "LeftToeBase", RightUpLeg: "RightLeg", RightLeg: "RightFoot", RightFoot: "RightToeBase" };
const childDirLocal = (c) => { const k = first(CHILD[c]); return restP[k].clone().normalize(); };
const ORDER = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"];
if (OSSOS.join() !== ORDER.join()) throw new Error("ordem dos ossos do clips.json mudou");

// ---------- origem: Eternal War ----------
const { scene, animations } = await carregaGltf(GLTF);
const nodes = new Map(); scene.traverse((o) => nodes.set(o.name, o));
/** Acha o osso pelo nome sem o sufixo numérico que o exportador põe (`Bip001 L Hand_09`). */
const byBase = (base) => { const b = base.replace(/ /g, "_"); for (const [k, v] of nodes) if (k === b || new RegExp("^" + b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "_\\d+$").test(k)) return v; throw new Error("osso ausente: " + base); };
const HB = { Hips: "Bip001 Pelvis", Spine: "Bip001 Spine", Spine1: "Bip001 Spine1", Spine2: "Bip001 Spine1", Neck: "Bip001 Neck", Head: "Bip001 Head" };
for (const [s, L] of [["Left", "L"], ["Right", "R"]]) Object.assign(HB, {
  [s + "Shoulder"]: `Bip001 ${L} Clavicle`, [s + "Arm"]: `Bip001 ${L} UpperArm`, [s + "ForeArm"]: `Bip001 ${L} Forearm`, [s + "Hand"]: `Bip001 ${L} Hand`,
  [s + "UpLeg"]: `Bip001 ${L} Thigh`, [s + "Leg"]: `Bip001 ${L} Calf`, [s + "Foot"]: `Bip001 ${L} Foot`, [s + "ToeBase"]: `Bip001 ${L} Toe0`,
});
const HN = {}; for (const c of ORDER) HN[c] = byBase(HB[c]);
const hb = (c) => HN[c];
const NEXT = { LeftArm: "LeftForeArm", LeftForeArm: "LeftHand", RightArm: "RightForeArm", RightForeArm: "RightHand", LeftUpLeg: "LeftLeg", LeftLeg: "LeftFoot", LeftFoot: "LeftToeBase", RightUpLeg: "RightLeg", RightLeg: "RightFoot", RightFoot: "RightToeBase" };
const wq = (o, q) => o.getWorldQuaternion(q);
const bindW = {}; for (const c of ORDER) bindW[c] = wq(hb(c), new THREE.Quaternion());
const _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q = new THREE.Quaternion();
hb("Hips").getWorldPosition(_p);
const PEL_BIND_Y = _p.y, YRATIO = PEL_BIND_Y / HIPS_H;       // quadril do Eternal War / quadril do X Bot
const mixer = new THREE.AnimationMixer(scene);
const clipOf = (n) => { const a = animations.find((c) => c.name === n); if (!a) throw new Error("clipe do Eternal War não existe: " + n); return a; };

/** Amostra `[t0,t1]` (s) do clipe em quadros canônicos (quaternions locais do X Bot) e altura do quadril. */
function sample(clip, t0, t1) {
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
        hb(c).getWorldPosition(_p); hb(NEXT[c]).getWorldPosition(_p2);
        const target = _p2.clone().sub(_p).normalize();
        const inh = (pw ? pw.clone() : new THREE.Quaternion()).multiply(restQ[k]);
        const cur = childDirLocal(c).applyQuaternion(inh);
        W = new THREE.Quaternion().setFromUnitVectors(cur, target).multiply(inh);
      } else {
        const d = wq(hb(c), _q).clone().multiply(bindW[c].clone().invert());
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

/** Velocidade (m/s, escala do herói) do clipe que anda no lugar: em cada quadro o pé mais lento está plantado e anda com o chão. */
function speedPe(clip) {
  mixer.stopAllAction(); const act = mixer.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
  const N = 30, prev = [new THREE.Vector3(), new THREE.Vector3()], cur = [new THREE.Vector3(), new THREE.Vector3()], v = [];
  for (let i = 0; i <= N; i++) {
    mixer.setTime((i / N) * (clip.duration - 1e-3)); scene.updateMatrixWorld(true);
    hb("LeftFoot").getWorldPosition(cur[0]); hb("RightFoot").getWorldPosition(cur[1]);
    if (i > 0) v.push(Math.min(Math.hypot(cur[0].x - prev[0].x, cur[0].z - prev[0].z), Math.hypot(cur[1].x - prev[1].x, cur[1].z - prev[1].z)) / (clip.duration / N));
    prev[0].copy(cur[0]); prev[1].copy(cur[1]);
  }
  v.sort((a, b) => a - b);
  return (v[Math.floor(v.length / 2)] * QUADRIL_HEROI) / PEL_BIND_Y; // passada proporcional à perna do herói
}

/** Reamostra um trecho por um fator de tempo (>1 = mais lento), com slerp entre quadros. */
function esticar(seg, f) {
  const N = seg.frames.length, M = Math.max(2, Math.round((N - 1) * f) + 1), frames = [], hy = [];
  for (let i = 0; i < M; i++) {
    const u = (i / (M - 1)) * (N - 1), a = Math.floor(u), b = Math.min(N - 1, a + 1), k = u - a;
    frames.push(seg.frames[a].map((qa, jj) => qa.clone().slerp(seg.frames[b][jj], k)));
    hy.push(seg.hy[a] * (1 - k) + seg.hy[b] * k);
  }
  return { ...seg, frames, hy };
}
/** `n` quadros que levam o último quadro de `a` ao primeiro de `b`. */
function ponte(a, b, n) {
  const fa = a.frames.at(-1), fb = b.frames[0], frames = [], hy = [];
  for (let i = 1; i <= n; i++) { const k = i / (n + 1); frames.push(fa.map((qa, jj) => qa.clone().slerp(fb[jj], k))); hy.push(a.hy.at(-1) * (1 - k) + b.hy[0] * k); }
  return { frames, hy, dur: n / FPS };
}
/** Toca de trás para a frente (andar/correr de costas a partir do clipe de frente). */
const inverter = (seg) => ({ ...seg, frames: [...seg.frames].reverse(), hy: [...seg.hy].reverse() });
/**
 * Gira a pelve `graus` em torno do eixo vertical e desfaz o giro ao longo da coluna (Spine, Spine1, Spine2) para o peito continuar de frente:
 * as pernas correm para o lado (ou para trás) e o tronco segue mirando para onde o herói olha.
 */
function girar(seg, graus) {
  const th = (graus * Math.PI) / 180, Y = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
  const chain = ["Hips", "Spine", "Spine1", "Spine2"], share = [1, 2 / 3, 1 / 3, 0];
  const frames = seg.frames.map((qs) => {
    const out = qs.map((q) => q.clone()), W = []; // mundo original da cadeia
    chain.forEach((c, i) => { const k = ORDER.indexOf(c); W[i] = i === 0 ? qs[k].clone() : W[i - 1].clone().multiply(qs[k]); });
    const Wn = chain.map((_, i) => Y(th * share[i]).multiply(W[i]));
    chain.forEach((c, i) => { const k = ORDER.indexOf(c); out[k] = (i === 0 ? Wn[0].clone() : Wn[i - 1].clone().invert().multiply(Wn[i])).normalize(); });
    return out;
  });
  return { ...seg, frames };
}

// ---------- montagem ----------
const b64 = (i16) => Buffer.from(i16.buffer, i16.byteOffset, i16.byteLength).toString("base64");
function pack(segs, opt) {
  const frames = [], hy = [];
  for (const s of segs) s.frames.forEach((f, i) => { frames.push(f); hy.push(s.hy[i]); });
  const lim = opt.hyMax ?? 9, lo = opt.hyMin ?? -9;
  for (let i = 0; i < hy.length; i++) hy[i] = Math.max(lo, Math.min(lim, hy[i])) * (opt.hyScale ?? 1);
  if (opt.hyFlat !== undefined) for (let i = 0; i < hy.length; i++) hy[i] = opt.hyFlat;
  if (opt.suavizar) {
    const sg = opt.suavizar, R = Math.ceil(sg * 3), M = frames.length, w = []; for (let d = -R; d <= R; d++) w.push(Math.exp(-(d * d) / (2 * sg * sg)));
    const src = frames.map((f) => f.map((qq) => qq.clone()));
    frames.forEach((f, i) => f.forEach((qq, k) => {
      const ref = src[i][k], acc = new THREE.Quaternion(0, 0, 0, 0);
      for (let d = -R; d <= R; d++) {
        let jx = i + d; if (opt.loop) jx = ((jx % M) + M) % M; else jx = Math.max(0, Math.min(M - 1, jx));
        const o = src[jx][k], sgn = o.dot(ref) < 0 ? -1 : 1, ww = w[d + R];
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

const report = [], medidas = new Map();
for (const spec of CLIPES) {
  const segs = [];
  for (const s of spec.de) {
    const c = clipOf(s.clip);
    let seg = sample(c, s.t0 ?? 0, s.t1 ?? c.duration);
    if (s.estica) seg = esticar(seg, s.estica);
    if (s.inverte) seg = inverter(seg);
    if (s.gira) seg = girar(seg, s.gira);
    if (s.ponte && segs.length) segs.push(ponte(segs.at(-1), seg, s.ponte));
    segs.push(seg);
  }
  let speed = spec.speed ?? 0, info = "";
  if (spec.medeVelocidade) {
    const nome = spec.medeVelocidade === true ? spec.de[0].clip : spec.medeVelocidade; if (!medidas.has(nome)) medidas.set(nome, speedPe(clipOf(nome)));
    speed = +(medidas.get(nome) * (spec.fator ?? 1)).toFixed(3); info = ` (pé ${medidas.get(nome).toFixed(2)} m/s)`;
  }
  const c = pack(segs, { ...spec, speed });
  let loopErr = 0; { const f0 = segs[0].frames[0], f1 = segs[segs.length - 1].frames.at(-1); f0.forEach((q0, k) => { loopErr += 2 * Math.acos(Math.min(1, Math.abs(q0.dot(f1[k])))); }); loopErr /= f0.length; }
  j.clips["optimus/" + spec.nome] = c;
  report.push(`optimus/${spec.nome.padEnd(14)} ${String(c.dur).padStart(5)}s ${String(c.n).padStart(3)}q ${spec.loop ? "L" : " "} sp${speed}${info} fim-inicio ${loopErr.toFixed(3)} rad`);
}
fs.writeFileSync(OUT, JSON.stringify(j));
console.log(report.join("\n"));
console.log("→", OUT, (fs.statSync(OUT).size / 1024).toFixed(0), "KB");
