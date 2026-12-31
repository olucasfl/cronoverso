// Gera a colisão estática da Cidade Fruzer. Uso: node tools/mapa/gerar-colisao.mjs [pasta de diagnóstico]
import fs from "node:fs";
import sharp from "sharp";
import { loadCity } from "./load.mjs";
import { HV, HX, intervals, makeGrid, sealWorld, toBoxes, toWorld, voxelizeTri } from "./colisao.mjs";

const diag = process.argv[2];
const { parts, dropped, NO_COLLIDE, TREE } = loadCity();
console.log("peças:", parts.length, "removidas (Shrek/zumbi/memes/pele):", dropped);
let minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9, maxY = 0;
for (const p of parts) for (let i = 0; i < p.P.length; i += 3) { minX = Math.min(minX, p.P[i]); maxX = Math.max(maxX, p.P[i]); minZ = Math.min(minZ, p.P[i + 2]); maxZ = Math.max(maxZ, p.P[i + 2]); maxY = Math.max(maxY, p.P[i + 1]); }
console.log(`limites visuais: x ${minX.toFixed(1)}..${maxX.toFixed(1)}  z ${minZ.toFixed(1)}..${maxZ.toFixed(1)}  altura máx ${maxY.toFixed(1)} m`);
const g = makeGrid(minX, minZ, maxX, maxZ, maxY);
console.log("grade:", g.nx, "x", g.nz, "colunas,", g.levels, "níveis,", (g.bits.length * 4 / 1e6).toFixed(0), "MB");
let used = 0, skipped = 0;
for (const p of parts) {
  if (NO_COLLIDE.has(p.base) || p.material.endsWith("Glass") && false) { skipped++; continue; }
  const tree = TREE.has(p.base);
  for (let t = 0; t < p.ids.length; t += 3) {
    const a = p.ids[t] * 3, b = p.ids[t + 1] * 3, c = p.ids[t + 2] * 3;
    const A = [p.P[a], p.P[a + 1], p.P[a + 2]], B = [p.P[b], p.P[b + 1], p.P[b + 2]], C = [p.P[c], p.P[c + 1], p.P[c + 2]];
    const top = Math.max(A[1], B[1], C[1]), bot = Math.min(A[1], B[1], C[1]);
    if (top <= 0.12) continue;            // piso (rua, calçada, terra): o chão do mundo já é y=0
    if (tree && bot > 1.6) continue;      // copa
    voxelizeTri(g, A, B, C, tree ? 3.2 : Infinity); used++;
  }
}
console.log("triângulos voxelizados:", used, "peças sem colisão:", skipped);
const MAXY = 34;
const seal = sealWorld(g, MAXY + 4);
console.log("cidade (área livre central):", seal.cityArea.toFixed(0), "m2; colunas fora:", seal.outsideCols, "câmaras fechadas:", seal.sealedCols, "prédios proibidos:", seal.forbiddenCols, "ocos fechados:", seal.hollowClosed, "prédios jogáveis", seal.allowedBuildings, "de", seal.buildings);
const t0 = Date.now(); const boxes = toBoxes(g).map((b) => toWorld(g, b));
console.log("caixas:", boxes.length, `(${Date.now() - t0} ms)`);
let vol = 0, maxTop = 0; for (const b of boxes) { vol += 4 * b.hx * b.hz * (b.top - b.y0); maxTop = Math.max(maxTop, b.top); }
console.log("volume sólido:", vol.toFixed(0), "m3, topo mais alto", maxTop.toFixed(2));
// retângulo jogável: colunas que não viraram muro até o céu. Centro da cidade = média das células livres alcançáveis.
let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9, sx = 0, sz = 0, sn = 0, far = 0;
for (let c = 0; c < g.nx * g.nz; c++) {
  const x = g.ox + ((c % g.nx) + 0.5) * HX, z = g.oz + (((c / g.nx) | 0) + 0.5) * HX, iv = intervals(g, c);
  if (seal.cityMask[c]) { sx += x; sz += z; sn++; }
  if (iv.length && (iv[iv.length - 1][1] + 1) * HV > 36) continue;
  if (!iv.length && !seal.cityMask[c]) continue;
  bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z);
}
const cxCity = sx / sn, czCity = sz / sn;
for (let c = 0; c < g.nx * g.nz; c++) if (seal.cityMask[c]) far = Math.max(far, Math.hypot(g.ox + ((c % g.nx) + 0.5) * HX - cxCity, g.oz + (((c / g.nx) | 0) + 0.5) * HX - czCity));
console.log(`retângulo jogável x ${bx0.toFixed(1)}..${bx1.toFixed(1)} z ${bz0.toFixed(1)}..${bz1.toFixed(1)}; centro da cidade (${cxCity.toFixed(2)}, ${czCity.toFixed(2)}); célula mais longe ${far.toFixed(1)} m`);
const origemPath = new URL("./origem.json", import.meta.url);
const origem = fs.existsSync(origemPath) ? JSON.parse(fs.readFileSync(origemPath, "utf8")) : { dx: 0, dz: 0 };
if (Math.hypot(cxCity, czCity) > 0.5) { fs.writeFileSync(origemPath, JSON.stringify({ dx: +(origem.dx + cxCity).toFixed(3), dz: +(origem.dz + czCity).toFixed(3) }) + "\n"); console.log("ORIGEM recalibrada: rode de novo para aplicar (centro da cidade em 0,0)."); process.exit(0); }
const MAXY_WORLD = MAXY;
const flat = [];
for (const b of boxes) flat.push(Math.round((b.x - b.hx - g.ox) / HX), Math.round((b.z - b.hz - g.oz) / HX), Math.round((b.x + b.hx - g.ox) / HX), Math.round((b.z + b.hz - g.oz) / HX), Math.round(b.y0 / HV), Math.round(b.top / HV));
const R4 = (v) => +v.toFixed(2);
const out = `// GERADO por tools/mapa/gerar-colisao.mjs a partir do FBX da Cidade Fruzer. Não edite à mão: rode o gerador.
// Cada caixa são 6 inteiros na grade de ${HX} m (x0, z0, x1, z1 inclusivos) e ${HV} m na vertical (nível baixo, nível alto inclusivo).
export const FRUZER = {
  cell: ${HX}, vcell: ${HV}, ox: ${R4(g.ox)}, oz: ${R4(g.oz)},
  bounds: { minX: ${R4(bx0)}, maxX: ${R4(bx1 + HX)}, minZ: ${R4(bz0)}, maxZ: ${R4(bz1 + HX)}, maxY: ${MAXY_WORLD} },
  cityRadius: ${R4(far)},
  boxes: [${flat.join(",")}] as readonly number[],
} as const;
`;
fs.writeFileSync(new URL("../../lib/arena/core/mapas/fruzer.data.ts", import.meta.url), out);
console.log("fruzer.data.ts:", (out.length / 1024).toFixed(0), "KB", boxes.length, "caixas");
if (diag) {
  fs.mkdirSync(diag, { recursive: true });
  // mapa de altura (cinza = topo mais alto da coluna), e cortes horizontais a 0,9 m e 4 m
  const hm = Buffer.alloc(g.nx * g.nz * 3), s1 = Buffer.alloc(g.nx * g.nz * 3), s2 = Buffer.alloc(g.nx * g.nz * 3);
  const at = (col, y) => { const l = Math.floor(y / HV); return (g.bits[col * g.words + (l >> 5)] >>> (l & 31)) & 1; };
  for (let iz = 0; iz < g.nz; iz++) for (let ix = 0; ix < g.nx; ix++) {
    const col = iz * g.nx + ix, iv = intervals(g, col), o = (iz * g.nx + ix) * 3;
    const top = iv.length ? (iv[iv.length - 1][1] + 1) * HV : 0, v = Math.min(255, Math.round((top / 20) * 255));
    hm[o] = v; hm[o + 1] = iv.length ? Math.min(255, 60 + v) : 20; hm[o + 2] = iv.length ? 40 : 30;
    const w1 = at(col, 0.9), w2 = at(col, 4);
    s1[o] = w1 ? 255 : 25; s1[o + 1] = w1 ? 255 : 25; s1[o + 2] = w1 ? 255 : 25; s2[o] = w2 ? 255 : 25; s2[o + 1] = w2 ? 255 : 25; s2[o + 2] = w2 ? 255 : 25;
  }
  const save = async (buf, name) => sharp(buf, { raw: { width: g.nx, height: g.nz, channels: 3 } }).resize(g.nx * 2, g.nz * 2, { kernel: "nearest" }).png().toFile(`${diag}/${name}.png`);
  await save(hm, "altura"); await save(s1, "corte-0.9m"); await save(s2, "corte-4m");
  console.log("diagnóstico em", diag);
}
