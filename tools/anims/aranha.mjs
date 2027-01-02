// Corrida natural do Homem-Aranha: os `mv_*` compartilhados vêm do pacote "magic" (braços levantados de mago). Aqui ele ganha os próprios,
// feitos das corridas normais do Mixamo que já estão em clips.json (`walk`, `run`, `strafe_*`); para trás vale a corrida de frente tocada ao contrário.
// Uso (de dentro de cronoverso/): node tools/anims/aranha.mjs   — rode depois do converter.mjs
import fs from "node:fs";
const F = "public/models/arena/anims/clips.json";
const d = JSON.parse(fs.readFileSync(F, "utf8"));
const K = d.ossos.length, C = d.clips;
const i16 = (s) => { const b = Buffer.from(s, "base64"); return new Int16Array(b.buffer, b.byteOffset, b.length / 2); };
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
/** Mesma passada tocada de trás para a frente. */
function inverso(c) {
  const q = i16(c.q), hy = i16(c.hy), n = c.n, oq = new Int16Array(q.length), oh = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const s = n - 1 - i;
    oq.set(q.subarray(s * K * 4, (s + 1) * K * 4), i * K * 4); oh[i] = hy[s];
    // o sinal de cada quaternion segue o quadro anterior (evita giro longo na interpolação)
    if (i > 0) for (let k = 0; k < K; k++) { const p = (i - 1) * K * 4 + k * 4, r = i * K * 4 + k * 4; if (oq[r] * oq[p] + oq[r + 1] * oq[p + 1] + oq[r + 2] * oq[p + 2] + oq[r + 3] * oq[p + 3] < 0) for (let e = 0; e < 4; e++) oq[r + e] = -oq[r + e]; }
  }
  return { ...c, q: b64(oq), hy: b64(oh) };
}
const set = { mv_walk_f: C.walk, mv_walk_l: C.strafe_left_walk, mv_walk_r: C.strafe_right_walk, mv_walk_b: inverso(C.walk),
  mv_run_f: C.run, mv_run_l: C.strafe_left, mv_run_r: C.strafe_right, mv_run_b: inverso(C.run), mv_sprint_f: C.run };
for (const [k, c] of Object.entries(set)) C[`tecelao/${k}`] = { ...c, loop: true };
fs.writeFileSync(F, JSON.stringify(d));
console.log("corrida natural aplicada ao tecelao:", Object.keys(set).join(" "));
