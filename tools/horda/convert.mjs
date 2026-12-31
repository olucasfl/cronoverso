// Converte os personagens do Mixamo (FBX com pele) em GLBs leves para a multidão da Horda.
//   node tools/horda/convert.mjs <pasta com os .fbx> [saída: public/models/arena/horda]
// Ferramenta de trabalho (fora do jogo). Usa o `meshoptimizer` e o `sharp` que já estão em node_modules (dependências do Next/three),
// sem acrescentar nada ao package.json. O que faz:
//   1. fica só com os 22 ossos que os clipes de clips.json animam; dedos e ossos extras viram o osso pai (o peso é somado);
//   2. simplifica a malha (meshoptimizer, preservando UV e pesos) até o número de triângulos de cada personagem;
//   3. reduz as texturas (cor e normal) para 512 px em JPEG;
//   4. grava um GLB por personagem, em metros, pés em Y=0, frente em +Z, ossos chamados "mixamorig" + nome em minúsculas
//      (igual ao GLB do Bastião, para o retarget de lib/arena/render/Animator.ts servir sem mudança).
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import sharp from "sharp";
import { MeshoptSimplifier } from "meshoptimizer";
import { FBXLoader, lastFbxTree } from "../anims/FBXLoaderTolerante.js";

/** Cada personagem: arquivo, triângulos finais e lado da textura. */
export const SPECS = [
  { id: "prisioneiro", file: "Prisoner_B_Styperek.fbx", tris: 3200, tex: 512 },
  { id: "escoteira", file: "Girlscout_T_Masuyama.fbx", tris: 3200, tex: 512 },
  { id: "palhaco", file: "Whiteclown_N_Hallin.fbx", tris: 3200, tex: 512 },
  { id: "parasita", file: "Parasite_L_Starkie.fbx", tris: 3400, tex: 512 },
  { id: "abobora", file: "Male_Dynamic_Pose_1.fbx", tris: 3800, tex: 512 },
  { id: "warrok", file: "Male_Dynamic_Pose.fbx", tris: 4200, tex: 512 },
  // humanos do pacote de atiradores (vêm em várias peças; os materiais transparentes ficam de fora)
  { id: "soldado", file: "Ely By K.Atienza.fbx", tris: 4800, tex: 512, semTransp: true },
  { id: "arqueira", file: "Erika Archer.fbx", tris: 4800, tex: 512, semTransp: true },
  { id: "vanguarda", file: "Ch15_nonPBR.fbx", tris: 5200, tex: 512, semTransp: true },
  { id: "exo", file: "Exo Gray.fbx", tris: 5200, tex: 512, semTransp: true },
  // saltadores novos
  { id: "zumbia", file: "Warzombie_F_Pedroso.fbx", tris: 3800, tex: 512 },
  { id: "ch10", file: "Ch10_nonPBR.fbx", tris: 4200, tex: 512, semTransp: true },
];
const CORE = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"];
const S = 0.01; // cm -> m

const stripName = (n) => n.replace(/^mixamorig\d*:?/i, "");

async function convert(spec, dir, outDir) {
  const buf = fs.readFileSync(path.join(dir, spec.file));
  const loader = new FBXLoader();
  const obj = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
  const tree = lastFbxTree();
  obj.updateMatrixWorld(true);
  // ---- malhas com pele (alguns personagens vêm em várias peças: corpo, roupa, olhos...) ----
  const conns = tree.Connections.connections;
  const matIdByName = new Map(Object.entries(tree.Objects.Material ?? {}).map(([id, m]) => [m.attrName, id]));
  const baseName = (n) => (n ?? "").toString().split(/[\\/]/).pop();
  const texOf = (mat, prop) => { const id = matIdByName.get(mat.name); const c = conns.find((x) => String(x[1]) === String(id) && x[2] === prop && tree.Objects.Texture?.[x[0]]); return c ? c[0] : null; };
  // transparentes (cílios, sobrancelhas, brilho dos olhos) não valem o draw call: só quando o personagem pede (semTransp)
  const solid = (m) => !(spec.semTransp && (m.transparent || texOf(m, "TransparentColor")));
  const sms = []; obj.traverse((o) => { if (o.isSkinnedMesh) sms.push(o); });
  if (!sms.length) throw new Error("sem malha com pele");
  const sm = sms.reduce((a, c) => (c.skeleton.bones.length > a.skeleton.bones.length ? c : a));
  const bones = sm.skeleton.bones, inv = sm.skeleton.boneInverses;

  // ---- ossos mantidos: os 22 do corpo; o resto vira o ancestral mantido mais perto (pelo nome, subindo a hierarquia) ----
  const canonObj = new Map();
  bones.forEach((b, i) => { const c = stripName(b.name); if (CORE.includes(c) && !canonObj.has(c)) canonObj.set(c, i); });
  for (const c of CORE) if (!canonObj.has(c)) throw new Error("falta o osso " + c);
  const keepIdx = CORE.map((c) => canonObj.get(c));
  const coreOfObj = (o) => { for (let x = o; x; x = x.parent) { const k = CORE.indexOf(stripName(x.name)); if (k >= 0) return k; } return 0; };
  // CORE vem em ordem de hierarquia (pai antes do filho): só vale ancestral de índice menor. Alguns FBX trazem a cadeia de ossos
  // duplicada com os mesmos nomes, e sem esta guarda o osso virava pai de si mesmo (ciclo no GLB, "call stack" ao carregar).
  const parentNew = keepIdx.map((bi, self) => { for (let x = bones[bi].parent; x; x = x.parent) { const k = CORE.indexOf(stripName(x.name)); if (k >= 0 && k < self) return k; } return -1; });

  // mundo de repouso (bind) de cada osso mantido, já em metros
  const worldBind = keepIdx.map((bi) => { const m = inv[bi].clone().invert(); m.elements[12] *= S; m.elements[13] *= S; m.elements[14] *= S; return m; });
  const ibm = worldBind.map((m) => m.clone().invert());
  const local = worldBind.map((m, k) => (parentNew[k] >= 0 ? worldBind[parentNew[k]].clone().invert().multiply(m) : m.clone()));
  const sc = new THREE.Vector3(); worldBind.forEach((m) => { m.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc); if (Math.abs(sc.x - 1) > 0.02) console.warn("  aviso: escala de osso", sc.x.toFixed(3)); });

  // ---- vértices de todas as peças, no espaço do bind, em metros; UV com v invertido (convenção do glTF) ----
  const N = sms.reduce((a, m) => a + m.geometry.attributes.position.count, 0);
  const P = new Float32Array(N * 3), Nn = new Float32Array(N * 3), UV = new Float32Array(N * 2), J = new Uint8Array(N * 4), W = new Float32Array(N * 4);
  const v3 = new THREE.Vector3(); const tris = []; // { idx: Uint32Array global, mat }
  let voff = 0;
  for (const m of sms) {
    const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const nm = new THREE.Matrix3().getNormalMatrix(m.bindMatrix), remap = m.skeleton.bones.map((b) => coreOfObj(b));
    for (let l = 0; l < pos.count; l++) {
      const i = voff + l;
      v3.fromBufferAttribute(pos, l).applyMatrix4(m.bindMatrix).multiplyScalar(S); P[i * 3] = v3.x; P[i * 3 + 1] = v3.y; P[i * 3 + 2] = v3.z;
      v3.fromBufferAttribute(nor, l).applyMatrix3(nm).normalize(); Nn[i * 3] = v3.x; Nn[i * 3 + 1] = v3.y; Nn[i * 3 + 2] = v3.z;
      UV[i * 2] = uv.getX(l); UV[i * 2 + 1] = 1 - uv.getY(l);
      const acc = new Map();
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(l, k); if (w <= 0) continue; const j = remap[si.getComponent(l, k)]; acc.set(j, (acc.get(j) ?? 0) + w); }
      const list = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4); const tot = list.reduce((s, x) => s + x[1], 0) || 1;
      if (!list.length) list.push([0, 1]);
      list.forEach(([j, w], k) => { J[i * 4 + k] = j; W[i * 4 + k] = w / (list.length === 1 ? w : tot); });
    }
    const idxRaw = g.index ? g.index.array : Uint32Array.from({ length: pos.count }, (_, i) => i);
    const groups0 = g.groups?.length ? g.groups : [{ start: 0, count: idxRaw.length, materialIndex: 0 }];
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const grp of groups0) { const mat = mats[grp.materialIndex] ?? mats[0]; if (solid(mat)) tris.push({ idx: Uint32Array.from(idxRaw.subarray(grp.start, grp.start + grp.count), (x) => x + voff), mat }); }
    voff += pos.count;
  }
  // altura: do pé mais baixo ao topo; os pés ficam em Y=0
  let minY = Infinity, maxY = -Infinity; for (let i = 0; i < N; i++) { minY = Math.min(minY, P[i * 3 + 1]); maxY = Math.max(maxY, P[i * 3 + 1]); }

  // ---- solda os vértices iguais (o FBX vem sem índices compartilhados e o simplificador precisa deles) ----
  // chave grossa de propósito: o FBX repete a mesma posição com normais e pesos que diferem só no ruído de ponto flutuante
  const q = (a, n, i, k) => Array.from({ length: n }, (_, c) => Math.round(a[i * n + c] * k)).join(",");
  const key = (i) => q(P, 3, i, 10000) + "|" + q(Nn, 3, i, 40) + "|" + q(UV, 2, i, 4000) + "|" + Array.from(J.subarray(i * 4, i * 4 + 4)).join(",") + "|" + q(W, 4, i, 100);
  const weld = new Map(), wmap = new Uint32Array(N);
  for (let i = 0; i < N; i++) { const k = key(i); let r = weld.get(k); if (r === undefined) { r = i; weld.set(k, i); } wmap[i] = r; }
  // ---- um grupo por textura de cor (peças e materiais com a mesma textura viram um só), cada um simplificado na sua cota ----
  const byMat = new Map();
  for (const t of tris) { const dt = texOf(t.mat, "DiffuseColor"); const k = dt ? baseName(tree.Objects.Texture[dt].RelativeFilename) : "sem:" + t.mat.name; const e = byMat.get(k) ?? { mat: t.mat, list: [] }; for (const x of t.idx) e.list.push(wmap[x]); byMat.set(k, e); }
  const totalTris = [...byMat.values()].reduce((a, e) => a + e.list.length / 3, 0);
  const prims = [];
  const attrs = new Float32Array(N * 9), aStride = 9;
  for (let i = 0; i < N; i++) { attrs.set([Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2], UV[i * 2], UV[i * 2 + 1], W[i * 4], W[i * 4 + 1], W[i * 4 + 2], W[i * 4 + 3]], i * 9); }
  await MeshoptSimplifier.ready;
  let errMax = 0;
  for (const { mat, list } of byMat.values()) {
    const idx = Uint32Array.from(list);
    const target = Math.max(60, Math.round((spec.tris * (idx.length / 3)) / totalTris)) * 3;
    let out = idx;
    if (idx.length > target) { let e; [out, e] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, attrs, aStride, [1, 1, 1, 8, 8, 1, 1, 1, 1], null, target, 0.5, ["Permissive"]); errMax = Math.max(errMax, e); }
    prims.push({ indices: out, material: mat });
  }
  // compacta: só os vértices usados
  const used = new Map(); const nv = []; const remapV = (i) => { let k = used.get(i); if (k === undefined) { k = nv.length; used.set(i, k); nv.push(i); } return k; };
  for (const p of prims) p.indices = Uint32Array.from(p.indices, remapV);
  const M = nv.length;
  const oP = new Float32Array(M * 3), oN = new Float32Array(M * 3), oU = new Float32Array(M * 2), oJ = new Uint8Array(M * 4), oW = new Float32Array(M * 4);
  nv.forEach((i, k) => { oP.set(P.subarray(i * 3, i * 3 + 3), k * 3); oN.set(Nn.subarray(i * 3, i * 3 + 3), k * 3); oU.set(UV.subarray(i * 2, i * 2 + 2), k * 2); oJ.set(J.subarray(i * 4, i * 4 + 4), k * 4); oW.set(W.subarray(i * 4, i * 4 + 4), k * 4); });
  const finalTris = prims.reduce((s, p) => s + p.indices.length / 3, 0);

  // ---- texturas por material (FBX: Texture -> Material com a propriedade DiffuseColor / NormalMap) ----
  // o mesmo arquivo pode aparecer em dois nós de textura, só um com os bytes embutidos: resolve pelo nome do arquivo
  const bytesByFile = new Map();
  for (const c of conns) {
    const v = tree.Objects.Video?.[c[0]], tx = tree.Objects.Texture?.[c[1]]; if (!v?.Content || !tx) continue;
    const len = v.Content.byteLength ?? v.Content.length ?? 0; if (len > 0 && !bytesByFile.has(baseName(tx.RelativeFilename))) bytesByFile.set(baseName(tx.RelativeFilename), v.Content);
  }
  const images = []; // { buf, mime }
  const texFor = async (matId, prop, size, q) => {
    const c = conns.find((x) => String(x[1]) === String(matId) && x[2] === prop && tree.Objects.Texture?.[x[0]]);
    if (!c) return -1;
    const raw = bytesByFile.get(baseName(tree.Objects.Texture[c[0]].RelativeFilename)); if (!raw) return -1;
    const data = Buffer.from(raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw);
    const jpg = await sharp(data).resize({ width: size, height: size, fit: "fill" }).flatten({ background: "#808080" }).jpeg({ quality: q, mozjpeg: true }).toBuffer();
    images.push({ buf: jpg, mime: "image/jpeg" }); return images.length - 1;
  };
  const gm = [];
  for (const p of prims) {
    const id = matIdByName.get(p.material.name);
    gm.push({ name: p.material.name, color: await texFor(id, "DiffuseColor", spec.tex, 80), normal: await texFor(id, "NormalMap", spec.tex, 88) });
  }

  // ---- GLB ----
  const chunks = []; let off = 0;
  const views = [], accs = [];
  const addView = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b); off += b.length; return views.length - 1; };
  const addAcc = (arr, type, comp, count, target, extra = {}) => { accs.push({ bufferView: addView(arr, target), componentType: comp, count, type, ...extra }); return accs.length - 1; };
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < M; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], oP[i * 3 + k]); mx[k] = Math.max(mx[k], oP[i * 3 + k]); }
  const aPos = addAcc(oP, "VEC3", 5126, M, 34962, { min: mn, max: mx }), aNor = addAcc(oN, "VEC3", 5126, M, 34962), aUv = addAcc(oU, "VEC2", 5126, M, 34962);
  const aJ = addAcc(oJ, "VEC4", 5121, M, 34962), aW = addAcc(oW, "VEC4", 5126, M, 34962);
  const ibmArr = new Float32Array(ibm.length * 16); ibm.forEach((m, k) => ibmArr.set(m.elements, k * 16));
  const aIbm = addAcc(ibmArr, "MAT4", 5126, ibm.length);
  const primJson = prims.map((p, k) => ({ attributes: { POSITION: aPos, NORMAL: aNor, TEXCOORD_0: aUv, JOINTS_0: aJ, WEIGHTS_0: aW }, indices: addAcc(Uint16Array.from(p.indices), "SCALAR", 5123, p.indices.length, 34963), material: k, mode: 4 }));
  const imgJson = images.map((im) => ({ bufferView: addView(new Uint8Array(im.buf)), mimeType: im.mime }));
  const texJson = images.map((_, i) => ({ source: i, sampler: 0 }));
  const matJson = gm.map((m) => ({ name: m.name, doubleSided: false, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.85, ...(m.color >= 0 ? { baseColorTexture: { index: m.color } } : {}) }, ...(m.normal >= 0 ? { normalTexture: { index: m.normal, scale: 0.9 } } : {}) }));
  const nodes = CORE.map((c, k) => { const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); local[k].decompose(t, q, s); return { name: "mixamorig" + c.toLowerCase(), translation: t.toArray(), rotation: q.toArray(), scale: s.toArray(), children: [] }; });
  parentNew.forEach((p, k) => { if (p >= 0) nodes[p].children.push(k); });
  nodes.forEach((n) => { if (!n.children.length) delete n.children; });
  nodes.push({ name: spec.id, mesh: 0, skin: 0 });
  const json = {
    asset: { version: "2.0", generator: "tools/horda/convert.mjs" }, scene: 0, scenes: [{ nodes: [0, nodes.length - 1] }], nodes,
    skins: [{ joints: CORE.map((_, k) => k), inverseBindMatrices: aIbm, skeleton: 0 }], meshes: [{ name: spec.id, primitives: primJson }],
    materials: matJson, textures: texJson, images: imgJson, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    accessors: accs, bufferViews: views, buffers: [{ byteLength: 0 }],
  };
  const bin = Buffer.concat(chunks); const binPad = Buffer.alloc((4 - (bin.length % 4)) % 4); const binAll = Buffer.concat([bin, binPad]);
  json.buffers[0].byteLength = binAll.length;
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12); head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binAll.length, 8);
  const h1 = Buffer.alloc(8); h1.writeUInt32LE(js.length, 0); h1.write("JSON", 4);
  const h2 = Buffer.alloc(8); h2.writeUInt32LE(binAll.length, 0); h2.write("BIN\0", 4);
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, spec.id + ".glb");
  fs.writeFileSync(file, Buffer.concat([head, h1, js, h2, binAll]));
  console.log(`${spec.id.padEnd(12)} ${(fs.statSync(file).size / 1024).toFixed(0).padStart(5)} KB | ${totalTris} -> ${finalTris} tris | ${bones.length} -> ${CORE.length} ossos | altura ${(maxY - minY).toFixed(2)} m | mats ${gm.map((m) => m.name + (m.color < 0 ? "(sem cor)" : "") + (m.normal < 0 ? "(sem normal)" : "")).join(",")} | erro ${errMax.toFixed(4)} | pés Y ${minY.toFixed(3)}`);
}

const dir = process.argv[2], out = process.argv[3] ?? "public/models/arena/horda";
if (!dir) { console.error("uso: node tools/horda/convert.mjs <pasta dos .fbx> [saída]"); process.exit(1); }
const only = process.env.SOMENTE?.split(",");
for (const s of SPECS) if (!only || only.includes(s.id)) await convert(s, dir, out);
