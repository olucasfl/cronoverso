// FBX da Cidade Fruzer -> GLB do jogo (public/models/arena/mapas/fruzer/fruzer.glb).
// Ferramenta de trabalho (fora do jogo). Usa o `meshoptimizer` e o `sharp` que já estão em node_modules.
//   1. lê o FBX em metros, chão em y=0, centro da cidade em (0,0), sem Shrek, zumbi, memes e fotos (load.mjs);
//   2. divide os triângulos em blocos de ~28 m (o three só desenha o que a câmera vê) e em dois materiais: o atlas opaco e o vidro;
//   3. solda vértices e simplifica cada bloco com o meshoptimizer (UV preservada), mais forte nos blocos longe da área jogável;
//   4. escreve o GLB (normais em int8, atlas original).
// Uso: node tools/mapa/convert.mjs [saída.glb] [erro-perto] [erro-longe]
import fs from "node:fs";
import path from "node:path";
import { MeshoptSimplifier } from "meshoptimizer";
import { loadCity } from "./load.mjs";
import { buildCollisionGrid } from "./colisao.mjs";
import { FRUZER } from "../../lib/arena/core/mapas/fruzer.data.ts";

const out = process.argv[2] ?? "public/models/arena/mapas/fruzer/fruzer.glb";
const ERR_NEAR = Number(process.argv[3] ?? 0.004), ERR_FAR = Number(process.argv[4] ?? 0.03);
const TILE = 28, TEX = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..", "tmp-atlas.png");
const { parts, dropped, NO_COLLIDE, TREE } = loadCity();
// miolo dos cômodos fechados (piso, móveis): ninguém entra lá e só se enxerga por uma janela, então sai do arquivo
const { g: GR, seal, shell } = buildCollisionGrid(parts, NO_COLLIDE, TREE, 38);
const topOf = (col) => { for (let l = GR.levels - 1; l >= 0; l--) if ((shell[col * GR.words + (l >> 5)] >>> (l & 31)) & 1) return (l + 1) * 0.0625; return 0; };
let trisInterior = 0;
await MeshoptSimplifier.ready;

const tiles = new Map(); // "ix,iz,mat" -> { P:[], N:[], U:[], idx:[], weld:Map }
const q = (a, k) => Math.round(a * k);
let trisIn = 0;
for (const p of parts) {
  const mat = p.material.endsWith("Glass") ? "glass" : "main";
  for (let t = 0; t < p.ids.length; t += 3) {
    const v3 = [p.ids[t], p.ids[t + 1], p.ids[t + 2]];
    const cx = (p.P[v3[0] * 3] + p.P[v3[1] * 3] + p.P[v3[2] * 3]) / 3, cz = (p.P[v3[0] * 3 + 2] + p.P[v3[1] * 3 + 2] + p.P[v3[2] * 3 + 2]) / 3, cy = (p.P[v3[0] * 3 + 1] + p.P[v3[1] * 3 + 1] + p.P[v3[2] * 3 + 1]) / 3;
    if (mat === "main") { const col = Math.floor((cz - GR.oz) / 0.25) * GR.nx + Math.floor((cx - GR.ox) / 0.25); if (seal.sealed[col] && cy < topOf(col) - 0.5) { trisInterior++; continue; } }
    const key = `${Math.floor(cx / TILE)},${Math.floor(cz / TILE)},${mat}`;
    let tl = tiles.get(key); if (!tl) tiles.set(key, tl = { P: [], N: [], U: [], idx: [], weld: new Map() });
    for (const i of v3) {
      const k = `${q(p.P[i * 3], 1000)},${q(p.P[i * 3 + 1], 1000)},${q(p.P[i * 3 + 2], 1000)}|${q(p.T[i * 2], 2000)},${q(p.T[i * 2 + 1], 2000)}`;
      let r = tl.weld.get(k);
      if (r === undefined) { r = tl.P.length / 3; tl.weld.set(k, r); tl.P.push(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]); tl.N.push(p.N[i * 3], p.N[i * 3 + 1], p.N[i * 3 + 2]); tl.U.push(p.T[i * 2], 1 - p.T[i * 2 + 1]); }
      tl.idx.push(r);
    }
    // descarta triângulo degenerado (duas pontas soldadas no mesmo vértice)
    const L = tl.idx.length; if (tl.idx[L - 1] === tl.idx[L - 2] || tl.idx[L - 1] === tl.idx[L - 3] || tl.idx[L - 2] === tl.idx[L - 3]) tl.idx.length -= 3; else trisIn++;
  }
}
// a área jogável: quanto mais longe, mais simplifica
const B = FRUZER.bounds, ccx = (B.minX + B.maxX) / 2, ccz = (B.minZ + B.maxZ) / 2;
const prims = []; let trisOut = 0, vertsOut = 0;
for (const [key, tl] of tiles) {
  const [ix, iz, mat] = key.split(",").map((s, k) => (k < 2 ? Number(s) : s));
  const P = Float32Array.from(tl.P), idx = Uint32Array.from(tl.idx);
  const mx = (ix + 0.5) * TILE, mz = (iz + 0.5) * TILE;
  const outside = mx < B.minX - TILE * 0.5 || mx > B.maxX + TILE * 0.5 || mz < B.minZ - TILE * 0.5 || mz > B.maxZ + TILE * 0.5;
  const dFar = Math.hypot(mx - ccx, mz - ccz) > 62;
  const err = mat === "glass" ? 0 : outside || dFar ? ERR_FAR : ERR_NEAR;
  let simp = idx;
  if (err > 0 && idx.length > 600) {
    const attrs = Float32Array.from(tl.U);
    [simp] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, attrs, 2, [12, 12], null, 0, err, ["Permissive"]);
  }
  // compacta os vértices usados
  const used = new Map(), vs = []; const re = Uint32Array.from(simp, (i) => { let k = used.get(i); if (k === undefined) { k = vs.length; used.set(i, k); vs.push(i); } return k; });
  const n = vs.length;
  let mn = [Infinity, Infinity, Infinity], mxx = [-Infinity, -Infinity, -Infinity];
  vs.forEach((i) => { for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i * 3 + c]); mxx[c] = Math.max(mxx[c], P[i * 3 + c]); } });
  const ctr = mn.map((v, c) => (v + mxx[c]) / 2), half = mn.map((v, c) => Math.max((mxx[c] - v) / 2, 0.001));
  const pP = new Int16Array(n * 4), pU = new Uint16Array(n * 2); // posição normalizada no bloco (com 1 de folga para alinhar a 8 bytes) e UV 16 bits
  vs.forEach((i, k) => { for (let c = 0; c < 3; c++) pP[k * 4 + c] = Math.round(((P[i * 3 + c] - ctr[c]) / half[c]) * 32767); pU[k * 2] = Math.round(Math.max(0, Math.min(1, tl.U[i * 2])) * 65535); pU[k * 2 + 1] = Math.round(Math.max(0, Math.min(1, tl.U[i * 2 + 1])) * 65535); });
  prims.push({ name: `fruzer_${ix}_${iz}_${mat}`, mat, P: pP, U: pU, idx: n > 65535 ? re : Uint16Array.from(re), wide: n > 65535, n, ctr, half, mn, mxx });
  trisOut += re.length / 3; vertsOut += n;
}
// ---- GLB ----
const atlas = fs.readFileSync("/tmp/claude-0/s/733204915483/scratchpad/mapa/x/textures/LowPolyFPS_Texture.png");
const chunks = []; let off = 0; const views = [], accs = [];
const addView = (buf, target) => { const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}) }); chunks.push(buf); off += buf.length; return views.length - 1; };
const addAcc = (arr, type, comp, count, target, extra = {}) => { accs.push({ bufferView: addView(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), target), componentType: comp, count, type, ...extra }); return accs.length - 1; };
const nodes = [], meshes = [];
for (const p of prims) {
  const aP = addAcc(p.P, "VEC3", 5122, p.n, 34962, { normalized: true, min: [-1, -1, -1], max: [1, 1, 1] }), aU = addAcc(p.U, "VEC2", 5123, p.n, 34962, { normalized: true });
  views[accs[aP].bufferView].byteStride = 8; // x, y, z em int16 e um de enchimento
  const aI = addAcc(p.idx, "SCALAR", p.wide ? 5125 : 5123, p.idx.length, 34963);
  meshes.push({ name: p.name, primitives: [{ attributes: { POSITION: aP, TEXCOORD_0: aU }, indices: aI, material: p.mat === "glass" ? 1 : 0, mode: 4 }] });
  nodes.push({ name: p.name, mesh: meshes.length - 1, translation: p.ctr, scale: p.half });
}
const imgView = addView(atlas);
const json = {
  asset: { version: "2.0", generator: "tools/mapa/convert.mjs" }, extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"], scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes,
  materials: [
    { name: "LowPolyFPS_MAIN", doubleSided: false, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 } },
    { name: "LowPolyFPS_Glass", doubleSided: true, alphaMode: "BLEND", pbrMetallicRoughness: { baseColorFactor: [0.45, 0.68, 0.88, 0.4], metallicFactor: 0, roughnessFactor: 0.2 } },
  ],
  textures: [{ source: 0, sampler: 0 }], images: [{ bufferView: imgView, mimeType: "image/png" }], samplers: [{ magFilter: 9728, minFilter: 9984, wrapS: 33071, wrapT: 33071 }],
  accessors: accs, bufferViews: views, buffers: [{ byteLength: 0 }],
};
const bin = Buffer.concat(chunks), binAll = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]); json.buffers[0].byteLength = binAll.length;
let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12); head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binAll.length, 8);
const h1 = Buffer.alloc(8); h1.writeUInt32LE(js.length, 0); h1.write("JSON", 4); const h2 = Buffer.alloc(8); h2.writeUInt32LE(binAll.length, 0); h2.write("BIN\0", 4);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([head, h1, js, h2, binAll]));
console.log(`removidas ${dropped} peças (Shrek, zumbi, memes e fotos); triângulos ${trisIn} (-${trisInterior} de miolo de cômodo) -> ${trisOut}; vértices ${vertsOut}; blocos ${prims.length} (${prims.filter((p) => p.mat === "main").length} opacos + ${prims.filter((p) => p.mat === "glass").length} de vidro); GLB ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
