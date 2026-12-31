// Planta anotada da Cidade Fruzer (para escolher spawns e conferir a colisão). Uso: node tools/mapa/mapa-png.mjs saida.png [marcadores.json]
// Cores: preto = chão livre, cinza = sólido baixo (<2 m), verde = laje/telhado até 6 m, amarelo = mais alto. Grade a cada 10 m.
import fs from "node:fs";
import sharp from "sharp";
import { FRUZER } from "../../lib/arena/core/mapas/fruzer.data.ts";

const out = process.argv[2] ?? "planta.png", marks = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")) : [];
const { cell, vcell, ox, oz, boxes, bounds } = FRUZER, S = 6; // 6 px por célula de 0,25 m? usa 4 px por metro
const PX = 8; // px por metro
const W = Math.ceil((bounds.maxX - bounds.minX + 6) * PX), H = Math.ceil((bounds.maxZ - bounds.minZ + 6) * PX);
const X0 = bounds.minX - 3, Z0 = bounds.minZ - 3;
const img = Buffer.alloc(W * H * 3, 24);
const top = new Float32Array(W * H), low = new Float32Array(W * H).fill(1e9);
for (let i = 0; i < boxes.length; i += 6) {
  const x0 = ox + boxes[i] * cell, z0 = oz + boxes[i + 1] * cell, x1 = ox + (boxes[i + 2] + 1) * cell, z1 = oz + (boxes[i + 3] + 1) * cell, y0 = boxes[i + 4] * vcell, y1 = (boxes[i + 5] + 1) * vcell;
  const a = Math.max(0, Math.floor((x0 - X0) * PX)), b = Math.min(W, Math.ceil((x1 - X0) * PX)), c = Math.max(0, Math.floor((z0 - Z0) * PX)), d = Math.min(H, Math.ceil((z1 - Z0) * PX));
  for (let z = c; z < d; z++) for (let x = a; x < b; x++) { const k = z * W + x; if (y1 > top[k]) top[k] = y1; if (y0 < low[k]) low[k] = y0; }
}
for (let k = 0; k < W * H; k++) {
  const t = top[k]; if (t <= 0) continue; const o = k * 3;
  const [r, g, b] = t > 34 ? [20, 20, 30] : low[k] > 0.6 && t < 6 ? [60, 90, 170] : t < 2 ? [150, 150, 150] : t < 6 ? [60, 170, 90] : t < 14 ? [220, 200, 60] : [235, 140, 60];
  img[o] = r; img[o + 1] = g; img[o + 2] = b;
}
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`;
for (let x = Math.ceil(X0 / 10) * 10; x < X0 + W / PX; x += 10) svg += `<line x1="${(x - X0) * PX}" y1="0" x2="${(x - X0) * PX}" y2="${H}" stroke="#fff" stroke-opacity="${x === 0 ? 0.7 : 0.25}"/><text x="${(x - X0) * PX + 2}" y="12" fill="#fff" font-size="11">${x}</text>`;
for (let z = Math.ceil(Z0 / 10) * 10; z < Z0 + H / PX; z += 10) svg += `<line y1="${(z - Z0) * PX}" x1="0" y2="${(z - Z0) * PX}" x2="${W}" stroke="#fff" stroke-opacity="${z === 0 ? 0.7 : 0.25}"/><text y="${(z - Z0) * PX - 2}" x="2" fill="#fff" font-size="11">${z}</text>`;
for (const m of marks) svg += `<circle cx="${(m.x - X0) * PX}" cy="${(m.z - Z0) * PX}" r="${(m.r ?? 0.6) * PX}" fill="${m.c ?? "#f33"}" stroke="#000"/>${m.t ? `<text x="${(m.x - X0) * PX + 6}" y="${(m.z - Z0) * PX - 6}" fill="#ff0" font-size="13" font-weight="bold">${m.t}</text>` : ""}`;
svg += "</svg>";
await sharp(img, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toFile(out);
console.log(out, W, "x", H);
