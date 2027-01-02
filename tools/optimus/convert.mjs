// Converte o Optimus Prime "2007 Bayformers" (FBX) no GLB do herói, com a arma e o machado do "Transformers Eternal War Optimus Prime" presos ao pulso direito.
//   node tools/optimus/convert.mjs "<Optimus Prime.fbx>" <pasta das texturas 2007> <pasta do glTF Eternal War> [saída: public/models/arena/optimus.glb]
// Ferramenta de trabalho (fora do jogo; usa só three e sharp, que já estão em node_modules). Segue tools/hulk/convert.mjs:
//   1. o corpo sai na pose de ligação do FBX (o esqueleto de 42 ossos volta à pose em que foi pesado), em metros (1,8 m de altura, pés em Y=0, frente em +Z, esquerda em +X);
//   2. o esqueleto entra inteiro, com os nomes em minúsculas (`bn_r_wrist01`), e os 4 clipes de transformação (robô <-> caminhão) do próprio FBX vão dentro do GLB,
//      com rotações e posições dos ossos (rodas e painéis deslizam); a posição do corpo no mundo é da simulação;
//   3. arma (`optimus_gun`, cano em +Z) e machado (`optimus_axe`, cabeça em +Z) são malhas fixas do Eternal War (CC-BY 4.0, OrangeSauceu), filhas do osso do pulso,
//      na posição de `grip.json` (ajustada à vista); o jogo liga e desliga cada uma.
globalThis.window ??= { innerWidth: 1, innerHeight: 1 };
globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class {};
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import sharp from "sharp";
import { FBXLoader } from "../anims/FBXLoaderTolerante.js";
import { carregaGltf } from "./carrega.mjs";

const [fbx, texDir, ewDir, outFile = "public/models/arena/optimus.glb"] = process.argv.slice(2);
if (!fbx || !texDir || !ewDir) { console.error('uso: node tools/optimus/convert.mjs "<Optimus Prime.fbx>" <texturas 2007> <pasta do glTF Eternal War> [saída.glb]'); process.exit(1); }
const HEIGHT = 1.8;
const GRIP = JSON.parse(fs.readFileSync(new URL("./grip.json", import.meta.url), "utf8"));

// ---------- corpo (FBX 2007)
const buf = fs.readFileSync(fbx);
const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
let body = null; obj.traverse((o) => { if (o.isSkinnedMesh && !body) body = o; });
body.skeleton.pose(); obj.updateMatrixWorld(true);
const bones = body.skeleton.bones, inv = body.skeleton.boneInverses;
body.skeleton.update();
const pos = body.geometry.attributes.position, nor = body.geometry.attributes.normal, si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight, uv = body.geometry.attributes.uv;
const bmat = bones.map((b, i) => b.matrixWorld.clone().multiply(inv[i]));
const bindInv = body.bindMatrixInverse ?? body.bindMatrix.clone().invert();
const skinM = new THREE.Matrix4(), tmpM = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Vector3();
const worldPos = new Float32Array(pos.count * 3), worldNor = new Float32Array(pos.count * 3);
let minY = Infinity, maxY = -Infinity;
for (let i = 0; i < pos.count; i++) {
  skinM.elements.fill(0);
  for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0) { tmpM.copy(bmat[si.getComponent(i, k)]); for (let e = 0; e < 16; e++) skinM.elements[e] += tmpM.elements[e] * w; } }
  const full = body.matrixWorld.clone().multiply(bindInv).multiply(skinM).multiply(body.bindMatrix);
  _v.fromBufferAttribute(pos, i).applyMatrix4(full); worldPos.set([_v.x, _v.y, _v.z], i * 3);
  _n.fromBufferAttribute(nor, i).transformDirection(full); worldNor.set([_n.x, _n.y, _n.z], i * 3);
  minY = Math.min(minY, _v.y); maxY = Math.max(maxY, _v.y);
}
const S = HEIGHT / (maxY - minY), footY = minY * S;
const pelvis = bones.find((b) => /pelvis/i.test(b.name));
const hp = new THREE.Vector3().setFromMatrixPosition(pelvis.matrixWorld).multiplyScalar(S);
const cx = hp.x, cz = hp.z;
console.log(`altura ${(maxY - minY).toFixed(2)} un -> escala ${S.toExponential(3)}; ${bones.length} ossos, ${pos.count} vértices`);

const worldBind = bones.map((b) => { const t = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); b.matrixWorld.decompose(t, q, sc); t.multiplyScalar(S); t.x -= cx; t.y -= footY; t.z -= cz; return new THREE.Matrix4().compose(t, q, new THREE.Vector3(1, 1, 1)); });
const parentOf = bones.map((b) => bones.indexOf(b.parent));
const local = worldBind.map((m, k) => (parentOf[k] >= 0 ? worldBind[parentOf[k]].clone().invert().multiply(m) : m.clone()));
const ibm = worldBind.map((m) => m.clone().invert());
const nodeName = (b) => b.name.toLowerCase();

const bodyPos = [], bodyNor = [], bodyUv = [], bodyJ = [], bodyW = [];
for (let i = 0; i < pos.count; i++) {
  bodyPos.push(worldPos[i * 3] * S - cx, worldPos[i * 3 + 1] * S - footY, worldPos[i * 3 + 2] * S - cz);
  bodyNor.push(worldNor[i * 3], worldNor[i * 3 + 1], worldNor[i * 3 + 2]);
  bodyUv.push(uv.getX(i), 1 - uv.getY(i));
  const l = []; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0) l.push([si.getComponent(i, k), w]); }
  l.sort((a, b) => b[1] - a[1]); const tot = l.reduce((s, x) => s + x[1], 0) || 1; if (!l.length) l.push([0, 1]);
  for (let k = 0; k < 4; k++) { bodyJ.push(l[k]?.[0] ?? 0); bodyW.push(l[k] ? l[k][1] / tot : 0); }
}
const bodyIdx = [];
{ // solda os vértices repetidos (o FBX guarda um conjunto por triângulo)
  const key = new Map(), remap = new Uint32Array(bodyPos.length / 3), P = [], N = [], U = [], J = [], W = [];
  for (let i = 0; i < remap.length; i++) {
    const k = [bodyPos[i * 3], bodyPos[i * 3 + 1], bodyPos[i * 3 + 2], bodyNor[i * 3], bodyNor[i * 3 + 1], bodyNor[i * 3 + 2], bodyUv[i * 2], bodyUv[i * 2 + 1], bodyJ[i * 4], bodyW[i * 4]].map((x) => Math.round(x * 1e4)).join(",");
    let j = key.get(k);
    if (j === undefined) { j = P.length / 3; key.set(k, j); P.push(bodyPos[i * 3], bodyPos[i * 3 + 1], bodyPos[i * 3 + 2]); N.push(bodyNor[i * 3], bodyNor[i * 3 + 1], bodyNor[i * 3 + 2]); U.push(bodyUv[i * 2], bodyUv[i * 2 + 1]); for (let q = 0; q < 4; q++) { J.push(bodyJ[i * 4 + q]); W.push(bodyW[i * 4 + q]); } }
    remap[i] = j;
  }
  const idx0 = body.geometry.index ? [...body.geometry.index.array] : Array.from({ length: remap.length }, (_, i) => i);
  for (const i of idx0) bodyIdx.push(remap[i]);
  bodyPos.length = 0; bodyPos.push(...P); bodyNor.length = 0; bodyNor.push(...N); bodyUv.length = 0; bodyUv.push(...U); bodyJ.length = 0; bodyJ.push(...J); bodyW.length = 0; bodyW.push(...W);
  console.log(`vértices soldados: ${remap.length} -> ${P.length / 3}`);
}

// ---------- armas (Eternal War)
const ew = await carregaGltf(path.join(ewDir, "scene.gltf"));
ew.scene.updateMatrixWorld(true);
const ewNode = (name) => { let r = null; ew.scene.traverse((o) => { if (!r && o.name === name) r = o; }); if (!r) throw new Error("nó ausente: " + name); return r; };
// altura do corpo do Eternal War (as duas malhas do corpo) para levar as armas à escala do 2007
const eb = new THREE.Box3(); for (const nm of ["Object_10", "Object_11"]) { const m = ewNode(nm), g = m.geometry; g.computeBoundingBox(); eb.union(g.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
const SW = HEIGHT / (eb.max.y - eb.min.y);
// O Biped do Eternal War e o esqueleto do 2007 se alinham pelo pulso direito: o eixo X da mão (rumo aos dedos) vira -Z do `bn_r_wrist01`,
// o Z da mão (lado do polegar) vira +Y e o Y da mão vira -X (medido à vista; grip.json guarda o ajuste final).
const WRIST_FROM_HAND = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0));
const mixer = new THREE.AnimationMixer(ew.scene);
const handEw = ewNode("Bip001_R_Hand_029");
// a malha sai já na posição em que a mão a segura no clipe (`clip`, instante `t`), no referencial do pulso do 2007
const prop = (meshName, clipName, t, texName) => {
  const m = ewNode(meshName), clip = ew.animations.find((c) => c.name === clipName);
  mixer.stopAllAction(); mixer.clipAction(clip).play(); mixer.setTime(t * clip.duration * 0.999); ew.scene.updateMatrixWorld(true); m.skeleton.update();
  const toWrist = new THREE.Matrix4().copy(handEw.matrixWorld).invert();
  const scale = new THREE.Matrix4().makeScale(0.16 * SW, 0.16 * SW, 0.16 * SW); // unidades do pulso EW -> metros do 2007
  const full = WRIST_FROM_HAND.clone().multiply(scale).multiply(toWrist).multiply(m.matrixWorld);
  const g = m.geometry, p = g.attributes.position, u = g.attributes.uv, v = new THREE.Vector3();
  const P = [], U = [];
  for (let i = 0; i < p.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(full); P.push(v.x, v.y, v.z); U.push(u.getX(i), u.getY(i)); }
  const idx = g.index ? [...g.index.array] : Array.from({ length: p.count }, (_, i) => i);
  const tmp = new THREE.BufferGeometry(); tmp.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); tmp.setIndex(idx); tmp.computeVertexNormals();
  return { P, N: [...tmp.attributes.normal.array], U, idx, tex: path.join(ewDir, "textures", texName) };
};
const gun = prop("Object_8", "idle01", 0, "H_qingtianzhu_G1_W1_baseColor.png");
const axe = prop("Object_14", "skill01", 0.6, "H_qingtianzhu_G1_W2_T_baseColor.png");
console.log(`armas: arma ${gun.idx.length / 3} tris, machado ${axe.idx.length / 3} tris, escala ${SW.toFixed(3)}`);

// ---------- GLB
const chunks = []; let off = 0; const views = [], accs = [];
const addView = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b); off += b.length; return views.length - 1; };
const addAcc = (arr, type, comp, count, target, extra = {}) => { accs.push({ bufferView: addView(arr, target), componentType: comp, count, type, ...extra }); return accs.length - 1; };
const minmax = (a) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], a[i + k]); mx[k] = Math.max(mx[k], a[i + k]); } return { min: mn, max: mx }; };
const staticAttrs = (o) => ({
  POSITION: addAcc(new Float32Array(o.P), "VEC3", 5126, o.P.length / 3, 34962, minmax(o.P)),
  NORMAL: addAcc(new Float32Array(o.N), "VEC3", 5126, o.N.length / 3, 34962),
  TEXCOORD_0: addAcc(new Float32Array(o.U), "VEC2", 5126, o.U.length / 2, 34962),
});

const attrs = {
  POSITION: addAcc(new Float32Array(bodyPos), "VEC3", 5126, bodyPos.length / 3, 34962, minmax(bodyPos)),
  NORMAL: addAcc(new Float32Array(bodyNor), "VEC3", 5126, bodyNor.length / 3, 34962),
  TEXCOORD_0: addAcc(new Float32Array(bodyUv), "VEC2", 5126, bodyUv.length / 2, 34962),
  JOINTS_0: addAcc(new Uint16Array(bodyJ), "VEC4", 5123, bodyJ.length / 4, 34962),
  WEIGHTS_0: addAcc(new Float32Array(bodyW), "VEC4", 5126, bodyW.length / 4, 34962),
};
const jpgBody = await sharp(path.join(texDir, "OptimusPrime_0_Body.png")).resize({ width: 1024, height: 1024, fit: "fill" }).flatten({ background: "#20306a" }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
const jpgEmis = await sharp(path.join(texDir, "OptimusPrime_0_Emissive.png")).resize({ width: 256, height: 256, fit: "fill" }).flatten({ background: "#000000" }).jpeg({ quality: 90 }).toBuffer();
const jpgGun = await sharp(gun.tex).resize({ width: 512, height: 512, fit: "fill" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
const jpgAxe = await sharp(axe.tex).resize({ width: 512, height: 512, fit: "fill" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
const bodyPrim = { attributes: attrs, indices: addAcc(new Uint32Array(bodyIdx), "SCALAR", 5125, bodyIdx.length, 34963), material: 0 };
const gunPrim = { attributes: staticAttrs(gun), indices: addAcc(new Uint32Array(gun.idx), "SCALAR", 5125, gun.idx.length, 34963), material: 1 };
const axePrim = { attributes: staticAttrs(axe), indices: addAcc(new Uint32Array(axe.idx), "SCALAR", 5125, axe.idx.length, 34963), material: 2 };
const aIbm = addAcc((() => { const a = new Float32Array(ibm.length * 16); ibm.forEach((m, k) => a.set(m.elements, k * 16)); return a; })(), "MAT4", 5126, ibm.length);
const images = [jpgBody, jpgEmis, jpgGun, jpgAxe].map((j) => ({ bufferView: addView(new Uint8Array(j)), mimeType: "image/jpeg" }));

const nodes = bones.map((b, k) => { const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); local[k].decompose(t, q, s); return { name: nodeName(b), translation: t.toArray(), rotation: q.toArray(), children: [] }; });
parentOf.forEach((p, k) => { if (p >= 0) nodes[p].children.push(k); });
const roots = parentOf.map((p, k) => (p < 0 ? k : -1)).filter((k) => k >= 0);
const bodyNode = nodes.push({ name: "optimus_body", mesh: 0, skin: 0 }) - 1;
const wrist = bones.findIndex((b) => /r_wrist/i.test(b.name));
if (wrist < 0) throw new Error("osso do pulso direito não encontrado");
for (const [nm, mesh, g] of [["optimus_gun", 1, GRIP.gun], ["optimus_axe", 2, GRIP.axe]]) {
  const k = nodes.push({ name: nm, mesh, translation: g.t, rotation: g.q, scale: [g.s ?? 1, g.s ?? 1, g.s ?? 1] }) - 1;
  nodes[wrist].children.push(k);
}
nodes.forEach((n) => { if (n.children && !n.children.length) delete n.children; });

// ---------- clipes de transformação do próprio FBX (rotações e posições dos ossos do corpo: as rodas e os painéis deslizam ao transformar)
const boneIndex = new Map(bones.map((b, k) => [b.name, k]));
const animations = [];
for (const clip of obj.animations) {
  const samplers = [], channels = [];
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf("."), kind = t.name.slice(dot + 1);
    if (kind !== "quaternion" && kind !== "position") continue;
    const k = boneIndex.get(t.name.slice(0, dot)); if (k === undefined) continue;
    const times = new Float32Array(t.times), vals = new Float32Array(t.values);
    if (kind === "position") for (let i = 0; i < vals.length; i++) vals[i] *= S;
    const i0 = addAcc(times, "SCALAR", 5126, times.length, undefined, { min: [times[0]], max: [times[times.length - 1]] }), o0 = addAcc(vals, kind === "position" ? "VEC3" : "VEC4", 5126, times.length);
    samplers.push({ input: i0, output: o0, interpolation: "LINEAR" }); channels.push({ sampler: samplers.length - 1, target: { node: k, path: kind === "position" ? "translation" : "rotation" } });
  }
  animations.push({ name: clip.name, samplers, channels });
  console.log(`clipe ${clip.name}: ${clip.duration.toFixed(2)} s, ${channels.length} canais`);
}

const pbr = (tex, extra = {}) => ({ baseColorFactor: [1, 1, 1, 1], baseColorTexture: { index: tex }, metallicFactor: 0.2, roughnessFactor: 0.6, ...extra });
const json = {
  asset: { version: "2.0", generator: "tools/optimus/convert.mjs" }, scene: 0, scenes: [{ nodes: [...roots, bodyNode] }], nodes,
  skins: [{ joints: bones.map((_, k) => k), inverseBindMatrices: aIbm, skeleton: roots[0] }],
  meshes: [{ name: "optimus_body", primitives: [bodyPrim] }, { name: "optimus_gun", primitives: [gunPrim] }, { name: "optimus_axe", primitives: [axePrim] }],
  materials: [
    { name: "optimus_body", doubleSided: false, pbrMetallicRoughness: pbr(0), emissiveFactor: [1, 1, 1], emissiveTexture: { index: 1 } },
    { name: "optimus_gun", doubleSided: true, pbrMetallicRoughness: pbr(2) },
    { name: "optimus_axe", doubleSided: true, pbrMetallicRoughness: pbr(3) },
  ],
  textures: images.map((_, i) => ({ source: i, sampler: 0 })), images, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
  animations, accessors: accs, bufferViews: views, buffers: [{ byteLength: 0 }],
};
const bin = Buffer.concat(chunks); const binAll = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]); json.buffers[0].byteLength = binAll.length;
let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head12 = Buffer.alloc(12); head12.write("glTF", 0); head12.writeUInt32LE(2, 4); head12.writeUInt32LE(12 + 8 + js.length + 8 + binAll.length, 8);
const h1 = Buffer.alloc(8); h1.writeUInt32LE(js.length, 0); h1.write("JSON", 4); const h2 = Buffer.alloc(8); h2.writeUInt32LE(binAll.length, 0); h2.write("BIN\0", 4);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, Buffer.concat([head12, h1, js, h2, binAll]));
console.log(`gravado ${outFile}: ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB, ${bodyIdx.length / 3} tris no corpo, ${bones.length} ossos`);
