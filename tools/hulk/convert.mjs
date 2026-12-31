// Converte o Hulk (FBX "cartoonic-hulk-textured-rigged", esqueleto Biped `bip001_*`) no GLB do Colosso.
//   node tools/hulk/convert.mjs "<hulk.fbx>" <textura.png> [saída: public/models/arena/colosso.glb]
// Ferramenta de trabalho (fora do jogo; usa só three, sharp, que já estão em node_modules). Segue tools/thor/convert.mjs, sem espelho, martelo nem capa:
//   1. aplica a pele na pose de repouso do arquivo e grava os vértices em metros (1,8 m de altura, pés em Y=0, frente em +Z, esquerda em +X);
//   2. mantém o esqueleto Biped inteiro (os nomes viram minúsculos, `bip001_l_upperarm`), com a mesma pose de repouso (A-pose);
//   3. uma textura só (JPEG de 1024 px) para os 4 grupos de material do FBX.
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import sharp from "sharp";
import { FBXLoader } from "../anims/FBXLoaderTolerante.js";

const [fbx, texFile, outFile = "public/models/arena/colosso.glb"] = process.argv.slice(2);
if (!fbx || !texFile) { console.error('uso: node tools/hulk/convert.mjs "<hulk.fbx>" <textura.png> [saída.glb]'); process.exit(1); }
const TEX_SIZE = 1024, HEIGHT = 1.8;

const buf = fs.readFileSync(fbx);
const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
obj.updateMatrixWorld(true);
let body = null; obj.traverse((o) => { if (o.isSkinnedMesh && !body) body = o; });
const bones = body.skeleton.bones, inv = body.skeleton.boneInverses;
body.skeleton.update();

// ---- vértices no mundo, na pose de repouso do arquivo (pele aplicada à mão)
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
const pelvis = bones.find((b) => /pelvis$/i.test(b.name));
const hp = new THREE.Vector3().setFromMatrixPosition(pelvis.matrixWorld).multiplyScalar(S);
const cx = hp.x, cz = hp.z;
console.log(`altura ${(maxY - minY).toFixed(2)} un -> escala ${S.toExponential(3)}; ${bones.length} ossos, ${pos.count} vértices`);

const worldBind = bones.map((b) => { const t = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); b.matrixWorld.decompose(t, q, sc); t.multiplyScalar(S); t.x -= cx; t.y -= footY; t.z -= cz; return new THREE.Matrix4().compose(t, q, new THREE.Vector3(1, 1, 1)); });
const parentOf = bones.map((b) => bones.indexOf(b.parent));
const local = worldBind.map((m, k) => (parentOf[k] >= 0 ? worldBind[parentOf[k]].clone().invert().multiply(m) : m.clone()));
const ibm = worldBind.map((m) => m.clone().invert());
const nodeName = (b) => b.name.toLowerCase();

// ---- corpo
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
// solda os vértices repetidos (o FBX guarda um conjunto por triângulo): mesma posição, normal, UV e pesos
{
  const key = new Map(), remap = new Uint32Array(bodyPos.length / 3), P = [], N = [], U = [], J = [], W = [];
  for (let i = 0; i < remap.length; i++) {
    const k = [bodyPos[i * 3], bodyPos[i * 3 + 1], bodyPos[i * 3 + 2], bodyNor[i * 3], bodyNor[i * 3 + 1], bodyNor[i * 3 + 2], bodyUv[i * 2], bodyUv[i * 2 + 1], bodyJ[i * 4], bodyW[i * 4]].map((x) => Math.round(x * 1e4)).join(",");
    let j = key.get(k);
    if (j === undefined) { j = P.length / 3; key.set(k, j); P.push(bodyPos[i * 3], bodyPos[i * 3 + 1], bodyPos[i * 3 + 2]); N.push(bodyNor[i * 3], bodyNor[i * 3 + 1], bodyNor[i * 3 + 2]); U.push(bodyUv[i * 2], bodyUv[i * 2 + 1]); for (let q = 0; q < 4; q++) { J.push(bodyJ[i * 4 + q]); W.push(bodyW[i * 4 + q]); } }
    remap[i] = j;
  }
  const idx0 = body.geometry.index ? [...body.geometry.index.array] : Array.from({ length: remap.length }, (_, i) => i);
  bodyIdx.length = 0; for (const i of idx0) bodyIdx.push(remap[i]);
  bodyPos.length = 0; bodyPos.push(...P); bodyNor.length = 0; bodyNor.push(...N); bodyUv.length = 0; bodyUv.push(...U); bodyJ.length = 0; bodyJ.push(...J); bodyW.length = 0; bodyW.push(...W);
  console.log(`vértices soldados: ${remap.length} -> ${P.length / 3}`);
}
const groups = body.geometry.groups.length ? body.geometry.groups : [{ start: 0, count: body.geometry.index.count, materialIndex: 0 }];

// ---- GLB
const chunks = []; let off = 0; const views = [], accs = [];
const addView = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b); off += b.length; return views.length - 1; };
const addAcc = (arr, type, comp, count, target, extra = {}) => { accs.push({ bufferView: addView(arr, target), componentType: comp, count, type, ...extra }); return accs.length - 1; };
const minmax = (a) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], a[i + k]); mx[k] = Math.max(mx[k], a[i + k]); } return { min: mn, max: mx }; };
const attrs = {
  POSITION: addAcc(new Float32Array(bodyPos), "VEC3", 5126, bodyPos.length / 3, 34962, minmax(bodyPos)),
  NORMAL: addAcc(new Float32Array(bodyNor), "VEC3", 5126, bodyNor.length / 3, 34962),
  TEXCOORD_0: addAcc(new Float32Array(bodyUv), "VEC2", 5126, bodyUv.length / 2, 34962),
  JOINTS_0: addAcc(new Uint16Array(bodyJ), "VEC4", 5123, bodyJ.length / 4, 34962),
  WEIGHTS_0: addAcc(new Float32Array(bodyW), "VEC4", 5126, bodyW.length / 4, 34962),
};
const jpg = await sharp(texFile).resize({ width: TEX_SIZE, height: TEX_SIZE, fit: "fill" }).flatten({ background: "#3a5a2a" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
const prims = groups.map((g) => ({ attributes: attrs, indices: addAcc(new Uint32Array(bodyIdx.slice(g.start, g.start + g.count)), "SCALAR", 5125, g.count, 34963), material: 0 }));
const aIbm = addAcc((() => { const a = new Float32Array(ibm.length * 16); ibm.forEach((m, k) => a.set(m.elements, k * 16)); return a; })(), "MAT4", 5126, ibm.length);
const imgView = addView(new Uint8Array(jpg));
const nodes = bones.map((b, k) => { const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); local[k].decompose(t, q, s); return { name: nodeName(b), translation: t.toArray(), rotation: q.toArray(), children: [] }; });
parentOf.forEach((p, k) => { if (p >= 0) nodes[p].children.push(k); });
nodes.forEach((n) => { if (!n.children.length) delete n.children; });
const roots = parentOf.map((p, k) => (p < 0 ? k : -1)).filter((k) => k >= 0);
const bodyNode = nodes.push({ name: "colosso_body", mesh: 0, skin: 0 }) - 1;
const json = {
  asset: { version: "2.0", generator: "tools/hulk/convert.mjs" }, scene: 0, scenes: [{ nodes: [...roots, bodyNode] }], nodes,
  skins: [{ joints: bones.map((_, k) => k), inverseBindMatrices: aIbm, skeleton: roots[0] }],
  meshes: [{ name: "colosso_body", primitives: prims }],
  materials: [{ name: "colosso_skin", doubleSided: false, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.82 } }],
  textures: [{ source: 0, sampler: 0 }], images: [{ bufferView: imgView, mimeType: "image/jpeg" }], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
  accessors: accs, bufferViews: views, buffers: [{ byteLength: 0 }],
};
const bin = Buffer.concat(chunks); const binAll = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]); json.buffers[0].byteLength = binAll.length;
let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head12 = Buffer.alloc(12); head12.write("glTF", 0); head12.writeUInt32LE(2, 4); head12.writeUInt32LE(12 + 8 + js.length + 8 + binAll.length, 8);
const h1 = Buffer.alloc(8); h1.writeUInt32LE(js.length, 0); h1.write("JSON", 4); const h2 = Buffer.alloc(8); h2.writeUInt32LE(binAll.length, 0); h2.write("BIN\0", 4);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, Buffer.concat([head12, h1, js, h2, binAll]));
console.log(`gravado ${outFile}: ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB, ${bodyIdx.length / 3} tris, ${bones.length} ossos`);
