// Converte o Thor novo (FBX do Mixamo com pele, 38 ossos) no GLB do Estrondo.
//   node tools/thor/convert.mjs "<thor.fbx>" <pasta das texturas Image_0..3.png> [saída: public/models/arena/estrondo.glb]
// Ferramenta de trabalho (fora do jogo; usa só three, sharp e meshoptimizer, que já estão em node_modules). O que faz:
//   1. espelha o modelo em X: no FBX o martelo está na mão ESQUERDA e o jogo (clipes, pegada, poderes) usa a DIREITA. O esqueleto do
//      Mixamo é simétrico, então basta espelhar a malha, trocar os pesos esquerda/direita e inverter a ordem dos triângulos;
//   2. separa o martelo (nó solto "Mjolnir", eixo Y rumo à cabeça, origem 0,2 m acima da mão) e grava em `extras` o centro e o
//      tamanho da cabeça e o encaixe na mão (soquete), que o código lê em vez de números fixos;
//   3. prende a capa (peça rígida no FBX) às costas com pesos entre a coluna e o quadril, para acompanhar o tronco;
//   4. escala para 1,8 m, textura em 1024 px (JPEG) e grava um GLB em metros, pés em Y=0, frente em +Z.
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import sharp from "sharp";
import { FBXLoader } from "../anims/FBXLoaderTolerante.js";

const [fbx, texDir, outFile = "public/models/arena/estrondo.glb"] = process.argv.slice(2);
if (!fbx || !texDir) { console.error('uso: node tools/thor/convert.mjs "<thor.fbx>" <texturas> [saída.glb]'); process.exit(1); }
// qual PNG vai em qual peça (conferido olhando as texturas): corpo = pele + armadura, martelo, capa
const TEX = { skin: "Image_2.png", armor: "Image_1.png", hammer: process.env.TEX_HAMMER ?? "Image_0.png", cape: process.env.TEX_CAPE ?? "Image_3.png" };
const TEX_SIZE = 1024;

const buf = fs.readFileSync(fbx);
const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
obj.updateMatrixWorld(true);
const meshes = []; obj.traverse((o) => { if (o.isMesh) meshes.push(o); });
const body = meshes.find((m) => m.isSkinnedMesh);
const statics = meshes.filter((m) => !m.isSkinnedMesh);
const hammerSrc = statics.reduce((a, c) => (c.geometry.attributes.position.count < a.geometry.attributes.position.count ? c : a));
const capeSrc = statics.find((m) => m !== hammerSrc);
const bones = body.skeleton.bones, inv = body.skeleton.boneInverses;

// ---- vértices do corpo no mundo, na pose de repouso do arquivo (a mesma que o three desenha): pele aplicada à mão
obj.updateMatrixWorld(true); body.skeleton.update();
const pos = body.geometry.attributes.position, nor = body.geometry.attributes.normal, si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight;
const bmat = bones.map((b, i) => b.matrixWorld.clone().multiply(inv[i]));
const bindInv = body.bindMatrixInverse ?? body.bindMatrix.clone().invert();
const skinM = new THREE.Matrix4(), tmpM = new THREE.Matrix4();
const _v = new THREE.Vector3(), _n = new THREE.Vector3();
const worldPos = new Float32Array(pos.count * 3), worldNor = new Float32Array(pos.count * 3);
let minY = Infinity, maxY = -Infinity;
for (let i = 0; i < pos.count; i++) {
  skinM.makeScale(0, 0, 0); skinM.elements.fill(0);
  for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0) { tmpM.copy(bmat[si.getComponent(i, k)]); for (let e = 0; e < 16; e++) skinM.elements[e] += tmpM.elements[e] * w; } }
  const full = body.matrixWorld.clone().multiply(bindInv).multiply(skinM).multiply(body.bindMatrix);
  _v.fromBufferAttribute(pos, i).applyMatrix4(full); worldPos.set([_v.x, _v.y, _v.z], i * 3);
  _n.fromBufferAttribute(nor, i).transformDirection(full); worldNor.set([_n.x, _n.y, _n.z], i * 3);
  minY = Math.min(minY, _v.y); maxY = Math.max(maxY, _v.y);
}
const S = 1.8 / (maxY - minY), footY = minY * S;
const hipsB = bones.find((b) => /Hips$/.test(b.name)); const hipsP = new THREE.Vector3().setFromMatrixPosition(hipsB.matrixWorld).multiplyScalar(S);
const cx = hipsP.x, cz = hipsP.z;
console.log(`altura ${(maxY - minY).toFixed(0)} un -> escala ${S.toExponential(3)}`);

// ---- espelho: troca esquerda/direita pelo nome
const swapName = (n) => (/Left/.test(n) ? n.replace("Left", "Right") : /Right/.test(n) ? n.replace("Right", "Left") : n);
const idxOf = new Map(bones.map((b, i) => [b.name, i]));
const swapIdx = bones.map((b) => { const j = idxOf.get(swapName(b.name)); if (j === undefined) throw new Error("sem par para " + b.name); return j; });
const worldBind = bones.map((b) => { const t = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); b.matrixWorld.decompose(t, q, sc); t.multiplyScalar(S); t.x -= cx; t.y -= footY; t.z -= cz; return new THREE.Matrix4().compose(t, q, new THREE.Vector3(1, 1, 1)); });
// simetria do esqueleto (posição dos ossos)
let asym = 0;
bones.forEach((b, i) => { const j = swapIdx[i]; const a = new THREE.Vector3().setFromMatrixPosition(worldBind[i]), c = new THREE.Vector3().setFromMatrixPosition(worldBind[j]); asym = Math.max(asym, Math.abs(a.x + c.x), Math.abs(a.y - c.y), Math.abs(a.z - c.z)); });
console.log("assimetria máxima do esqueleto:", (asym * 100).toFixed(2), "cm");

// ---- esqueleto: mesma hierarquia e mesma pose de repouso (já simétrica); nomes em minúsculas "mixamorig..."
const parentOf = bones.map((b) => bones.indexOf(b.parent));
const nodeName = (b) => "mixamorig" + b.name.replace(/^mixamorig\d*:?/i, "").toLowerCase();
const local = worldBind.map((m, k) => (parentOf[k] >= 0 ? worldBind[parentOf[k]].clone().invert().multiply(m) : m.clone()));
const ibm = worldBind.map((m) => m.clone().invert());

// ---- corpo
const bodyPos = [], bodyNor = [], bodyUv = [], bodyJ = [], bodyW = [];
const uv = body.geometry.attributes.uv;
for (let i = 0; i < pos.count; i++) {
  bodyPos.push(-(worldPos[i * 3] * S - cx), worldPos[i * 3 + 1] * S - footY, worldPos[i * 3 + 2] * S - cz);
  bodyNor.push(-worldNor[i * 3], worldNor[i * 3 + 1], worldNor[i * 3 + 2]);
  bodyUv.push(uv.getX(i), 1 - uv.getY(i));
  const l = []; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0) l.push([swapIdx[si.getComponent(i, k)], w]); }
  l.sort((a, b) => b[1] - a[1]); const tot = l.reduce((s, x) => s + x[1], 0) || 1; if (!l.length) l.push([0, 1]);
  for (let k = 0; k < 4; k++) { bodyJ.push(l[k]?.[0] ?? 0); bodyW.push(l[k] ? l[k][1] / tot : 0); }
}
const bodyGroups = body.geometry.groups; // [{start,count,materialIndex}]
const bodyIdx = body.geometry.index ? [...body.geometry.index.array] : Array.from({ length: pos.count }, (_, i) => i);

// ---- peça estática -> vértices em metros, espelhada
function staticPart(m) {
  const p = m.geometry.attributes.position, n = m.geometry.attributes.normal, t = m.geometry.attributes.uv;
  const nmat = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  const P = [], N = [], U = [];
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).multiplyScalar(S); _v.y -= footY; _v.z -= cz; _v.x = -(_v.x - cx); P.push(_v.x, _v.y, _v.z);
    _v.fromBufferAttribute(n, i).applyMatrix3(nmat).normalize(); N.push(-_v.x, _v.y, _v.z);
    U.push(t.getX(i), 1 - t.getY(i));
  }
  const I = m.geometry.index ? [...m.geometry.index.array] : Array.from({ length: p.count }, (_, i) => i);
  return { P, N, U, I };
}
const ham = staticPart(hammerSrc), cape = staticPart(capeSrc);

// ---- martelo: eixo do cabo (PCA), cabeça = ponta mais pesada; moldura local: Y rumo à cabeça, Z = lado comprido da cabeça
const hv = []; for (let i = 0; i < ham.P.length; i += 3) hv.push(new THREE.Vector3(ham.P[i], ham.P[i + 1], ham.P[i + 2]));
const mean = hv.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(hv.length);
function pca(vs, c, exclude) { // iteração de potência na matriz de covariância (3x3)
  const C = new THREE.Matrix3(); const e = C.elements; e.fill(0);
  for (const v of vs) { let d = v.clone().sub(c); if (exclude) d.addScaledVector(exclude, -d.dot(exclude)); const a = d.toArray(); for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) e[q * 3 + r] += a[r] * a[q]; }
  let x = new THREE.Vector3(1, 0.3, 0.2).normalize();
  for (let it = 0; it < 80; it++) { x = new THREE.Vector3(e[0] * x.x + e[3] * x.y + e[6] * x.z, e[1] * x.x + e[4] * x.y + e[7] * x.z, e[2] * x.x + e[5] * x.y + e[8] * x.z); if (exclude) x.addScaledVector(exclude, -x.dot(exclude)); x.normalize(); }
  return x;
}
let axis = pca(hv, mean);
const ts = hv.map((v) => v.clone().sub(mean).dot(axis)); const tmin = Math.min(...ts), tmax = Math.max(...ts);
if ((tmin + tmax) / 2 < 0) axis.negate(); // a média fica do lado da cabeça (mais vértices); se o meio está do outro lado, vira
const t2 = hv.map((v) => v.clone().sub(mean).dot(axis)); const lo = Math.min(...t2), hi = Math.max(...t2);
// a cabeça é a ponta com mais massa: se a média cai para o lado negativo do meio, inverte
if (mean.clone().sub(mean).dot(axis) >= 0 && (t2.reduce((a, b) => a + b, 0) / t2.length) < (lo + hi) / 2) axis.negate();
const t3 = hv.map((v) => v.clone().sub(mean).dot(axis)); const lo3 = Math.min(...t3), hi3 = Math.max(...t3), mid3 = (lo3 + hi3) / 2;
const headSel = hv.filter((_, i) => t3[i] > hi3 - (hi3 - lo3) * 0.45); // cabeça: a ponta pesada (heurística, conferida no relatório)
const zAxis = pca(headSel, headSel.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(headSel.length), axis);
const xAxis = new THREE.Vector3().crossVectors(axis, zAxis).normalize(); zAxis.crossVectors(xAxis, axis).normalize();
// mão direita (osso espelhado do FBX): o cabo passa por ela; origem do martelo = mão projetada no eixo + 0,2 m rumo à cabeça
const handIdx = bones.findIndex((b) => /RightHand$/.test(b.name));
const handPos = new THREE.Vector3().setFromMatrixPosition(worldBind[handIdx]);
const origin = mean.clone().add(axis.clone().multiplyScalar(handPos.clone().sub(mean).dot(axis) + 0.2));
const frame = new THREE.Matrix4().makeBasis(xAxis, axis, zAxis).setPosition(origin); // martelo-local -> mundo (bind)
const frameInv = frame.clone().invert();
const loc = (arr) => { const o = []; for (let i = 0; i < arr.length; i += 3) { _v.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(frameInv); o.push(_v.x, _v.y, _v.z); } return o; };
const locN = (arr) => { const q = new THREE.Matrix3().setFromMatrix4(frameInv); const o = []; for (let i = 0; i < arr.length; i += 3) { _v.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix3(q).normalize(); o.push(_v.x, _v.y, _v.z); } return o; };
ham.Pl = loc(ham.P); ham.Nl = locN(ham.N);
// medidas da cabeça no espaço local
let hb = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
const hl = []; for (let i = 0; i < ham.Pl.length; i += 3) hl.push([ham.Pl[i], ham.Pl[i + 1], ham.Pl[i + 2]]);
const yMax = Math.max(...hl.map((p) => p[1])), yMin = Math.min(...hl.map((p) => p[1]));
const headPts = hl.filter((p) => p[1] > yMax - (yMax - yMin) * 0.45);
for (const p of headPts) for (let k = 0; k < 3; k++) { hb.min[k] = Math.min(hb.min[k], p[k]); hb.max[k] = Math.max(hb.max[k], p[k]); }
const head = { centerY: (hb.min[1] + hb.max[1]) / 2, halfX: (hb.max[0] - hb.min[0]) / 2, halfY: (hb.max[1] - hb.min[1]) / 2, halfZ: (hb.max[2] - hb.min[2]) / 2, top: yMax, bottom: yMin };
console.log("martelo: cabo de", yMin.toFixed(3), "a", yMax.toFixed(3), "m; cabeça", JSON.stringify(Object.fromEntries(Object.entries(head).map(([k, v]) => [k, +v.toFixed(3)]))));
// encaixe na mão: posição e giro do martelo no espaço do osso da mão (bind); `p` em metros
const handInv = worldBind[handIdx].clone().invert();
const sockM = handInv.clone().multiply(frame);
const sp = new THREE.Vector3(), sq = new THREE.Quaternion(), ss = new THREE.Vector3(); sockM.decompose(sp, sq, ss);
const socket = { p: sp.toArray(), q: sq.toArray() };
console.log("soquete p", sp.toArray().map((n) => n.toFixed(4)), "q", sq.toArray().map((n) => n.toFixed(4)));

// ---- capa: pesos da coluna (alto) ao quadril (baixo), osso de cada altura
const hipsIdx = bones.findIndex((b) => /Hips$/.test(b.name)), sp2 = bones.findIndex((b) => /Spine2$/.test(b.name)), sp1 = bones.findIndex((b) => /Spine1$/.test(b.name)), sp0 = bones.findIndex((b) => /Spine$/.test(b.name));
const yOf = (i) => new THREE.Vector3().setFromMatrixPosition(worldBind[i]).y;
const chain = [[sp2, yOf(sp2)], [sp1, yOf(sp1)], [sp0, yOf(sp0)], [hipsIdx, yOf(hipsIdx)]];
const capeJ = [], capeW = [];
for (let i = 0; i < cape.P.length; i += 3) {
  const y = cape.P[i + 1]; let a = chain[0], b = chain[0], f = 0;
  if (y >= chain[0][1]) { a = b = chain[0]; } else if (y <= chain[3][1]) { a = b = chain[3]; } else for (let k = 0; k < 3; k++) if (y <= chain[k][1] && y >= chain[k + 1][1]) { a = chain[k]; b = chain[k + 1]; f = (chain[k][1] - y) / (chain[k][1] - chain[k + 1][1]); }
  capeJ.push(a[0], b[0], 0, 0); capeW.push(1 - f, f, 0, 0);
}

// ---- GLB
const chunks = []; let off = 0; const views = [], accs = [];
const addView = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b); off += b.length; return views.length - 1; };
const addAcc = (arr, type, comp, count, target, extra = {}) => { accs.push({ bufferView: addView(arr, target), componentType: comp, count, type, ...extra }); return accs.length - 1; };
const minmax = (a) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], a[i + k]); mx[k] = Math.max(mx[k], a[i + k]); } return { min: mn, max: mx }; };
const flip = (idx) => { const o = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i += 3) { o[i] = idx[i]; o[i + 1] = idx[i + 2]; o[i + 2] = idx[i + 1]; } return o; }; // o espelho inverte a ordem
const geomAttrs = (P, N, U, J, W) => { const a = { POSITION: addAcc(new Float32Array(P), "VEC3", 5126, P.length / 3, 34962, minmax(P)), NORMAL: addAcc(new Float32Array(N), "VEC3", 5126, N.length / 3, 34962), TEXCOORD_0: addAcc(new Float32Array(U), "VEC2", 5126, U.length / 2, 34962) }; if (J) { a.JOINTS_0 = addAcc(new Uint8Array(J), "VEC4", 5121, J.length / 4, 34962); a.WEIGHTS_0 = addAcc(new Float32Array(W), "VEC4", 5126, W.length / 4, 34962); } return a; };
const images = [];
const tex = async (file) => { const jpg = await sharp(path.join(texDir, file)).resize({ width: TEX_SIZE, height: TEX_SIZE, fit: "fill" }).flatten({ background: "#808080" }).jpeg({ quality: 84, mozjpeg: true }).toBuffer(); images.push(jpg); return images.length - 1; };
const tSkin = await tex(TEX.skin), tArmor = await tex(TEX.armor), tHam = await tex(TEX.hammer), tCape = await tex(TEX.cape);
const mat = (name, t, extra = {}) => ({ name, doubleSided: false, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], baseColorTexture: { index: t }, metallicFactor: 0, roughnessFactor: 0.8 }, ...extra });
const materials = [mat("thor_skin", tSkin), mat("thor_armor", tArmor), mat("thor_hammer", tHam), mat("thor_cape", tCape, { doubleSided: true })];

const bodyAttrs = geomAttrs(bodyPos, bodyNor, bodyUv, bodyJ, bodyW);
const bodyPrims = bodyGroups.map((g) => ({ attributes: bodyAttrs, indices: addAcc(flip(bodyIdx.slice(g.start, g.start + g.count)), "SCALAR", 5125, g.count, 34963), material: g.materialIndex === 0 ? 0 : 1 }));
const capeAttrs = geomAttrs(cape.P, cape.N, cape.U, capeJ, capeW);
const capePrim = { attributes: capeAttrs, indices: addAcc(flip(cape.I), "SCALAR", 5125, cape.I.length, 34963), material: 3 };
const hamAttrs = geomAttrs(ham.Pl, ham.Nl, ham.U);
const hamPrim = { attributes: hamAttrs, indices: addAcc(flip(ham.I), "SCALAR", 5125, ham.I.length, 34963), material: 2 };
const aIbm = addAcc((() => { const a = new Float32Array(ibm.length * 16); ibm.forEach((m, k) => a.set(m.elements, k * 16)); return a; })(), "MAT4", 5126, ibm.length);
const imgJson = images.map((b) => ({ bufferView: addView(new Uint8Array(b)), mimeType: "image/jpeg" }));

const nodes = bones.map((b, k) => { const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); local[k].decompose(t, q, s); return { name: nodeName(b), translation: t.toArray(), rotation: q.toArray(), scale: s.toArray(), children: [] }; });
parentOf.forEach((p, k) => { if (p >= 0) nodes[p].children.push(k); });
nodes.forEach((n) => { if (!n.children.length) delete n.children; });
const rootBone = parentOf.indexOf(-1);
const joints = bones.map((_, k) => k);
const bodyNode = nodes.push({ name: "thor_body", mesh: 0, skin: 0 }) - 1;
const capeNode = nodes.push({ name: "thor_cape", mesh: 1, skin: 0 }) - 1;
const hammerNode = nodes.push({ name: "Mjolnir", mesh: 2, translation: origin.toArray(), rotation: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(frame)).toArray(), extras: { head, socket } }) - 1;
const json = {
  asset: { version: "2.0", generator: "tools/thor/convert.mjs" }, scene: 0, scenes: [{ nodes: [rootBone, bodyNode, capeNode, hammerNode] }], nodes,
  skins: [{ joints, inverseBindMatrices: aIbm, skeleton: rootBone }],
  meshes: [{ name: "thor_body", primitives: bodyPrims }, { name: "thor_cape", primitives: [capePrim] }, { name: "Mjolnir", primitives: [hamPrim] }],
  materials, textures: images.map((_, i) => ({ source: i, sampler: 0 })), images: imgJson, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
  accessors: accs, bufferViews: views, buffers: [{ byteLength: 0 }],
};
const bin = Buffer.concat(chunks); const binAll = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]); json.buffers[0].byteLength = binAll.length;
let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head12 = Buffer.alloc(12); head12.write("glTF", 0); head12.writeUInt32LE(2, 4); head12.writeUInt32LE(12 + 8 + js.length + 8 + binAll.length, 8);
const h1 = Buffer.alloc(8); h1.writeUInt32LE(js.length, 0); h1.write("JSON", 4); const h2 = Buffer.alloc(8); h2.writeUInt32LE(binAll.length, 0); h2.write("BIN\0", 4);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, Buffer.concat([head12, h1, js, h2, binAll]));
console.log(`gravado ${outFile}: ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB, corpo ${bodyIdx.length / 3} tris, capa ${cape.I.length / 3}, martelo ${ham.I.length / 3}`);
