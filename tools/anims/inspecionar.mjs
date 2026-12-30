// Lista nome, duração e trilhas de cada .fbx do Mixamo (sem pele) para escolher os clipes.
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { FBXLoader } from "./FBXLoaderTolerante.js";

const raiz = process.argv[2] ?? "public/models/arena/anims_raw";
const loader = new FBXLoader();
const linhas = [];
for (const pacote of fs.readdirSync(raiz)) {
  const dir = path.join(raiz, pacote);
  if (!fs.statSync(dir).isDirectory()) continue;
  for (const f of fs.readdirSync(dir).filter((x) => x.toLowerCase().endsWith(".fbx")).sort()) {
    const buf = fs.readFileSync(path.join(dir, f));
    const obj = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
    const c = obj.animations[0];
    if (!c) { linhas.push(`${pacote}\t${f}\t(sem clipe)`); continue; }
    const hips = c.tracks.find((t) => /hips\.position/i.test(t.name));
    let dy = 0, dxz = 0;
    if (hips) { const v = hips.values, n = v.length / 3; dy = Math.max(...Array.from({ length: n }, (_, i) => v[i * 3 + 1])) - Math.min(...Array.from({ length: n }, (_, i) => v[i * 3 + 1])); dxz = Math.hypot(v[(n - 1) * 3] - v[0], v[(n - 1) * 3 + 2] - v[2]); }
    linhas.push(`${pacote}\t${f}\t${c.duration.toFixed(2)}s\ttrilhas=${c.tracks.length}\thipsY=${dy.toFixed(0)}\tdeslocXZ=${dxz.toFixed(0)}`);
  }
}
console.log(linhas.join("\n"));
