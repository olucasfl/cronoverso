// Leitura do FBX da Cidade Fruzer: devolve os triângulos do cenário em metros, com o chão em y=0 e o centro do mapa em x=z=0.
// Compartilhado pelo conversor visual (GLB) e pelo gerador de colisão, para os dois verem exatamente a mesma geometria.
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import * as THREE from "three";
import { FBXLoader } from "../anims/FBXLoaderTolerante.js";

export const FBX = process.env.FRUZER_FBX ?? "/tmp/claude-0/s/733204915483/scratchpad/mapa/x/source/city.fbx";
const CM = 0.01;
/** Chão do mapa no FBX (cm): a malha BG fica exatamente aí. */
const GROUND_CM = -1845;

/** Prefixo do nome da peça (sem sufixos "_01", "__3_") -> comportamento na colisão. */
const baseName = (n) => n.replace(/__\d+_$/, "").replace(/_\d+$/, "").replace(/\d+$/, "").replace(/_$/, "");
/** Não colidem: fios no alto, lâmpadas pendentes, ventoinhas de telhado, vegetação rasteira, canteiros e o próprio piso (ruas, vagas, terra). */
const NO_COLLIDE = new Set(["PowerLines", "Fan", "Grass", "FlowerBed", "Plant", "Mud", "Road", "RoadPart", "Parking", "ParkingBG", "BG", "Luke", "Rock", "Light"]);
/** Árvores: só o tronco colide (a copa fica alta e só atrapalharia). */
const TREE = new Set(["Tree"]);

export function loadCity() {
  const buf = fs.readFileSync(FBX);
  const root = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
  root.updateMatrixWorld(true);
  const meshes = [];
  let dropped = 0;
  root.traverse((m) => {
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    // fora do jogo: Shrek, zumbi, memes e fotos (qualquer material que não seja do pacote do cenário) e tudo que tem pele
    if (m.isSkinnedMesh || mats.some((x) => !/^LowPolyFPS_/.test(x.name))) { dropped++; return; }
    meshes.push(m);
  });
  // origem: centro do retângulo ocupado (x, z) e o chão em y=0
  const bb = new THREE.Box3(); for (const m of meshes) bb.union(new THREE.Box3().setFromObject(m));
  const og = fs.existsSync(new URL("./origem.json", import.meta.url)) ? JSON.parse(fs.readFileSync(new URL("./origem.json", import.meta.url), "utf8")) : { dx: 0, dz: 0 };
  const cx = (bb.min.x + bb.max.x) / 2 + og.dx / CM, cz = (bb.min.z + bb.max.z) / 2 + og.dz / CM;
  const out = [];
  const v = new THREE.Vector3();
  for (const m of meshes) {
    const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    const idx = g.index ? g.index.array : null, nTri = (idx ? idx.length : pos.count) / 3;
    const groups = g.groups?.length ? g.groups : [{ start: 0, count: nTri * 3, materialIndex: 0 }];
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const P = new Float32Array(pos.count * 3), N = new Float32Array(pos.count * 3), T = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      P[i * 3] = (v.x - cx) * CM; P[i * 3 + 1] = (v.y - GROUND_CM) * CM; P[i * 3 + 2] = (v.z - cz) * CM;
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z;
      if (uv) { T[i * 2] = uv.getX(i); T[i * 2 + 1] = uv.getY(i); }
    }
    const det = m.matrixWorld.determinant() < 0; // espelhada: inverte o sentido dos triângulos
    for (const grp of groups) {
      const ids = []; for (let k = grp.start; k < grp.start + grp.count; k++) ids.push(idx ? idx[k] : k);
      if (det) for (let k = 0; k < ids.length; k += 3) { const t = ids[k + 1]; ids[k + 1] = ids[k + 2]; ids[k + 2] = t; }
      out.push({ name: m.name, base: baseName(m.name), material: mats[grp.materialIndex ?? 0]?.name ?? mats[0].name, P, N, T, ids: Uint32Array.from(ids) });
    }
  }
  return { parts: out, dropped, origin: { cx, cz }, NO_COLLIDE, TREE };
}
