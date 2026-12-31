// Fatia um clipe já convertido em clips.json: node tools/anims/fatiar.mjs origem nome=ini:fim[:vaiavolta] ...
// (tempos em segundos; "vaiavolta" faz um laço sem pulo: vai até o fim e volta). Usado nas poses do balanço do Aranha.
import fs from "node:fs";
const OUT = "public/models/arena/anims/clips.json";
const j = JSON.parse(fs.readFileSync(OUT, "utf8"));
const [origem, ...pedidos] = process.argv.slice(2), c = j.clips[origem];
if (!c) throw new Error("clipe não existe: " + origem);
const K = j.ossos.length * 4;
const dq = Buffer.from(c.q, "base64"), q = new Int16Array(dq.buffer, dq.byteOffset, dq.length / 2);
const dh = Buffer.from(c.hy, "base64"), hy = new Int16Array(dh.buffer, dh.byteOffset, dh.length / 2);
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
for (const p of pedidos) {
  const [nome, spec] = p.split("="), [a, b, pp] = spec.split(":");
  const i0 = Math.round(+a * c.fps), i1 = Math.min(c.n - 1, Math.round(+b * c.fps));
  const idx = []; for (let i = i0; i <= i1; i++) idx.push(i);
  if (pp) for (let i = i1 - 1; i > i0; i--) idx.push(i);
  const nq = new Int16Array(idx.length * K), nh = new Int16Array(idx.length);
  idx.forEach((s, d) => { nq.set(q.subarray(s * K, (s + 1) * K), d * K); nh[d] = hy[s]; });
  j.clips[nome] = { dur: +(pp ? idx.length / c.fps : (idx.length - 1) / c.fps).toFixed(3), n: idx.length, fps: c.fps, loop: !!pp, speed: 0, q: b64(nq), hy: b64(nh) };
  console.log(nome, idx.length, "quadros", j.clips[nome].dur, "s", pp ? "laço" : "");
}
fs.writeFileSync(OUT, JSON.stringify(j));
