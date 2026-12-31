// Escolhe pontos de nascimento e pedestais da Cidade Fruzer a partir da colisão real e do caminho a pé.
// Uso: node tools/mapa/spawns.mjs [saida.json]   (a decisão final vai para lib/arena/core/mapas/fruzer.ts e os testes a validam)
import fs from "node:fs";
import { fruzerTerrain, FRUZER_BOUNDS } from "../../lib/arena/core/mapas/fruzer.ts";
import { NavGrid } from "../../lib/arena/core/nav.ts";
import { ceilingAt, lineClear } from "../../lib/arena/core/terrain.ts";
import { yawOf } from "../../lib/arena/core/math.ts";

const T = fruzerTerrain(), B = FRUZER_BOUNDS;
const nav = new NavGrid(T, [], 60, 0.45, 1, B);
const N = nav.n, cell = nav.cell;
const cx = (i) => B.minX + (i + 0.5) * cell, cz = (j) => B.minZ + (j + 0.5) * cell;
const nx = Math.ceil((B.maxX - B.minX) / cell), nz = Math.ceil((B.maxZ - B.minZ) / cell);
const free = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && !nav.isBlocked(cx(i), cz(j));
// distância até o bloqueio mais próximo (em células) por varredura multi-origem
const clr = new Float32Array(nx * nz).fill(1e9); const q = [];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (!free(i, j)) { clr[j * nx + i] = 0; q.push(j * nx + i); }
for (let h = 0; h < q.length; h++) { const k = q[h], i = k % nx, j = (k / nx) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const kk = b * nx + a; if (clr[kk] > clr[k] + 1) { clr[kk] = clr[k] + 1; q.push(kk); } } }
const seed = { x: 0, z: 20 }; nav.flow([seed]);
const reach = (x, z) => Number.isFinite(nav.cost(x, z));
const cand = []; for (let j = 0; j < nz; j += 1) for (let i = 0; i < nx; i += 1) { const x = cx(i), z = cz(j); if (free(i, j) && reach(x, z) && clr[j * nx + i] >= 3 && ceilingAt(T, x, z, 1.4, 0.5, 40) === undefined) cand.push({ x, z, c: clr[j * nx + i] }); }
console.log("células candidatas (folga >= 3 m, alcançáveis):", cand.length);
const see = (a, b, ya = 1.6, yb = 1.6) => lineClear(T, a.x, ya, a.z, b.x, yb, b.z);
const seeAny = (a, b) => see(a, b, 1.6, 1.6) || see(a, b, 0.4, 0.4) || see(a, b, 1.6, 0.4) || see(a, b, 0.4, 1.6) || see(a, b, 3, 1.6) || see(a, b, 1.6, 3);

const R2 = (n) => Math.round(n * 2) / 2; // pontos em múltiplos de 0,5 m
const cellOf = (p) => ({ x: p.x, z: p.z });
const costFrom = (p) => { nav.flow([p]); const c = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) c[j * nx + i] = nav.cost(cx(i), cz(j)); return c; };
const at = (c, x, z) => c[Math.min(nz - 1, Math.max(0, Math.floor((z - B.minZ) / cell))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((x - B.minX) / cell)))];
const A0 = { x: Number(process.env.AX ?? -4.1), z: Number(process.env.AZ ?? 35.4) }, B0 = { x: Number(process.env.BX ?? 11.9), z: Number(process.env.BZ ?? -19.6) };
const seeB = (p, q) => seeAny(p, q);
const dA = costFrom(A0), dB = costFrom(B0);
console.log("A0->B0 a pé:", at(dB, A0.x, A0.z).toFixed(1), "m; reta:", Math.hypot(A0.x - B0.x, A0.z - B0.z).toFixed(1));
// trio de cada time: o ponto-líder e dois ao lado (3 a 5 m do líder, 2,6 m entre si, folga 2,5 m, sem ver o time rival)
const trio = (L, other) => {
  const near = cand.filter((p) => p.c >= 2.5 && Math.hypot(p.x - L.x, p.z - L.z) >= 2.5 && Math.hypot(p.x - L.x, p.z - L.z) <= 5 && !seeB(p, other) && !seeB(p, { x: other.x + 3, z: other.z }));
  let bestT = null;
  for (const a of near) for (const b of near) { const dab = Math.hypot(a.x - b.x, a.z - b.z); if (dab < 2.6) continue; const dd = Math.abs(at(dA, a.x, a.z) - at(dA, b.x, b.z)); const sc = dab - dd * 0.2 + a.c + b.c; if (!bestT || sc > bestT.sc) bestT = { a, b, sc }; }
  return bestT;
};
const tA = trio(A0, B0), tB = trio(B0, A0);
const sA = [A0, tA.a, tA.b].map((p) => ({ x: R2(p.x), z: R2(p.z) })), sB = [B0, tB.a, tB.b].map((p) => ({ x: R2(p.x), z: R2(p.z) }));
// FFA: 8 pontos pelo mais longe primeiro (caminho a pé), com folga e sem ver o ponto já escolhido quando possível
const ffa = [A0, B0];
const dists = [dA, dB];
while (ffa.length < 8) {
  let bp = null, bs = -1;
  for (const p of cand) {
    if (p.c < 3) continue;
    let m = Infinity, vis = 0; for (let k = 0; k < ffa.length; k++) { m = Math.min(m, at(dists[k], p.x, p.z)); if (seeB(p, ffa[k])) vis++; }
    const sc = m - vis * 6; if (sc > bs) { bs = sc; bp = p; }
  }
  ffa.push(bp); dists.push(costFrom(bp));
}
// pedestais: o de Ultimate no ponto mais disputado (mesma distância dos dois times, mais perto do meio); curas em pares espelhados
const cont = cand.filter((p) => p.c >= 2.5 && Math.abs(at(dA, p.x, p.z) - at(dB, p.x, p.z)) <= 1.5).sort((u, v) => (at(dA, u.x, u.z) + at(dB, u.x, u.z)) - (at(dA, v.x, v.z) + at(dB, v.x, v.z)));
const ult = cont[0];
let heal = null;
for (const p of cand) { if (p.c < 2.5) continue; const a = at(dA, p.x, p.z); if (a < 18 || a > 30) continue; for (const q of cand) { if (q.c < 2.5) continue; const e = Math.abs(at(dA, q.x, q.z) - at(dB, p.x, p.z)) + Math.abs(at(dB, q.x, q.z) - at(dA, p.x, p.z)); if (Math.hypot(p.x - q.x, p.z - q.z) < 25) continue; const sc = e - Math.min(p.c, q.c) * 0.5 - Math.abs(Math.hypot(p.x - ult.x, p.z - ult.z) - 22) * 0.05; if (!heal || sc < heal.sc) heal = { p, q, sc }; } }
let cdr = null;
const far = (p) => [ult, heal.p, heal.q].every((o) => Math.hypot(p.x - o.x, p.z - o.z) >= 12);
for (const p of cand) { if (p.c < 2.5 || !far(p)) continue; const a = at(dA, p.x, p.z); if (a < 30 || a > 48) continue; for (const q of cand) { if (q.c < 2.5 || !far(q)) continue; if (Math.hypot(p.x - q.x, p.z - q.z) < 20) continue; const e = Math.abs(at(dA, q.x, q.z) - at(dB, p.x, p.z)) + Math.abs(at(dB, q.x, q.z) - at(dA, p.x, p.z)); const sc = e - Math.min(p.c, q.c) * 0.5; if (!cdr || sc < cdr.sc) cdr = { p, q, sc }; } }
console.log("ult", JSON.stringify(ult), "cura", JSON.stringify(heal), "cdr", JSON.stringify(cdr));
const yawTo = (pt, goal) => { nav.flow([goal]); let x = pt.x, z = pt.z; for (let k = 0; k < 8; k++) { const d = nav.dir(x, z); if (!d) break; x += d.x; z += d.z; } return Math.hypot(x - pt.x, z - pt.z) < 1 ? 0 : +yawOf({ x: x - pt.x, y: 0, z: z - pt.z }).toFixed(2); };
const out = {
  A: sA.map((p) => ({ ...p, yaw: yawTo(p, B0) })), B: sB.map((p) => ({ ...p, yaw: yawTo(p, A0) })),
  ffa: ffa.map((p) => ({ x: R2(p.x), z: R2(p.z), yaw: yawTo(p, ult) })),
  ult: { x: R2(ult.x), z: R2(ult.z) }, heal: [{ x: R2(heal.p.x), z: R2(heal.p.z) }, { x: R2(heal.q.x), z: R2(heal.q.z) }], cdr: [{ x: R2(cdr.p.x), z: R2(cdr.p.z) }, { x: R2(cdr.q.x), z: R2(cdr.q.z) }],
};
console.log(JSON.stringify(out));
fs.writeFileSync("/tmp/claude-0/s/733204915483/scratchpad/mapa/diag/spawns.json", JSON.stringify(out));
const marks = [...out.A.map((p, i) => ({ x: p.x, z: p.z, c: "#3af", t: "A" + i })), ...out.B.map((p, i) => ({ x: p.x, z: p.z, c: "#f63", t: "B" + i })), ...out.ffa.map((p, i) => ({ x: p.x, z: p.z, c: "#fff", t: "F" + i, r: 0.5 })), { ...out.ult, c: "#c3f", t: "ULT", r: 1 }, { ...out.heal[0], c: "#3f6", t: "H1", r: 1 }, { ...out.heal[1], c: "#3f6", t: "H2", r: 1 }];
fs.writeFileSync("/tmp/claude-0/s/733204915483/scratchpad/mapa/diag/marks.json", JSON.stringify(marks));
