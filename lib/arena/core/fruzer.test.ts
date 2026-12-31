import test from "node:test";
import assert from "node:assert/strict";
import { layoutFor, DEFAULT_MAP, MAP_ORDER } from "./maps.ts";
import { fruzerTerrain, FRUZER_BOUNDS, FRUZER_SPOTS } from "./mapas/fruzer.ts";
import { FRUZER } from "./mapas/fruzer.data.ts";
import { bodyBlocked, groundAt, isIndexed, lineClear, pushOut, segmentBlocked, solidAt, STEP, type Box, type Terrain } from "./terrain.ts";
import { NavGrid } from "./nav.ts";
import { BODY } from "./constants.ts";
import { SimWorld, makeCombatant } from "./world.ts";
import { emptyInput } from "./kit.ts";
import { v } from "./math.ts";
import type { GameModeId } from "./types";

const T = fruzerTerrain(), B = FRUZER_BOUNDS;
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- referência linear (a física antiga, sem índice)
const inBox = (b: Box, x: number, z: number) => Math.abs(x - b.x) <= b.hx && Math.abs(z - b.z) <= b.hz;
function refGround(t: Terrain, x: number, z: number, feetY: number) { let g = 0; for (const b of t.boxes) if (inBox(b, x, z) && b.top <= feetY + STEP && b.top > g && feetY >= b.y0 - STEP) g = b.top; return g; }
function refSolid(t: Terrain, x: number, y: number, z: number) { for (const b of t.boxes) if (inBox(b, x, z) && y >= b.y0 && y <= b.top) return true; return false; }
function refPush(t: Terrain, pos: { x: number; y: number; z: number }, rad: number, h: number) {
  for (const b of t.boxes) {
    if (pos.y + h <= b.y0 + 0.01 || pos.y >= b.top - STEP) continue;
    const nx = Math.max(b.x - b.hx, Math.min(pos.x, b.x + b.hx)), nz = Math.max(b.z - b.hz, Math.min(pos.z, b.z + b.hz));
    const dx = pos.x - nx, dz = pos.z - nz, d = Math.hypot(dx, dz);
    if (d >= rad) continue;
    if (d > 1e-6) { pos.x = nx + (dx / d) * rad; pos.z = nz + (dz / d) * rad; }
    else { const ex = b.hx - Math.abs(pos.x - b.x), ez = b.hz - Math.abs(pos.z - b.z); if (ex < ez) pos.x = b.x + Math.sign(pos.x - b.x || 1) * (b.hx + rad); else pos.z = b.z + Math.sign(pos.z - b.z || 1) * (b.hz + rad); }
  }
}

test("Cidade Fruzer: duelo, 2v2 e todos contra todos usam a mesma cidade; treino, dominação e horda não mudam", () => {
  const f = (m: GameModeId) => layoutFor(m, DEFAULT_MAP[m]);
  for (const m of ["duelo", "arena2v2", "caos"] as const) { const L = f(m); assert.equal(L.nome, "Cidade Fruzer"); assert.equal(L.terrain, T, `${m}: mesma colisão`); assert.ok(L.bounds && L.bounds.maxY === FRUZER.bounds.maxY); assert.equal(L.scenery, "fruzer"); }
  for (const m of ["treino", "dominacao", "horda"] as const) { const L = f(m); assert.notEqual(L.nome, "Cidade Fruzer"); assert.notEqual(L.terrain, T); assert.equal(L.bounds, undefined); }
  assert.ok(MAP_ORDER.length >= 5);
});

test("Cidade Fruzer: dados gerados são finitos, dentro dos limites e com o índice espacial ligado", () => {
  assert.ok(T.boxes.length > 3000 && T.boxes.length < 40000, `${T.boxes.length} caixas`);
  assert.ok(isIndexed(T));
  let maxTop = 0;
  for (const b of T.boxes) {
    assert.ok([b.x, b.z, b.hx, b.hz, b.y0, b.top].every(Number.isFinite) && b.hx > 0 && b.hz > 0 && b.top > b.y0 && b.y0 >= 0, `caixa inválida ${JSON.stringify(b)}`);
    maxTop = Math.max(maxTop, b.top);
  }
  assert.ok(maxTop <= 40, `topo mais alto ${maxTop}`);
  assert.ok(B.maxX - B.minX > 100 && B.maxZ - B.minZ > 100 && B.maxY >= 30);
});

test("terreno com índice: groundAt, solidAt e pushOut dão exatamente o mesmo resultado da varredura linear", () => {
  const r = rng(7);
  const rx = () => B.minX - 3 + r() * (B.maxX - B.minX + 6), rz = () => B.minZ - 3 + r() * (B.maxZ - B.minZ + 6);
  let comPush = 0;
  for (let i = 0; i < 6000; i++) {
    const x = rx(), z = rz(), y = [0, 0.3, 1.2, 4, 9.7, 19.5, 27][Math.floor(r() * 7)] + r() * 0.4;
    assert.equal(groundAt(T, x, z, y), refGround(T, x, z, y), `groundAt ${x},${z},${y}`);
    assert.equal(solidAt(T, x, y, z), refSolid(T, x, y, z), `solidAt ${x},${y},${z}`);
    if (Array.from({ length: 37 }, (_, k) => k * 0.05).some((dy) => refSolid(T, x, y + dy, z))) continue; // começar dentro de um sólido é caso da rede de segurança, não do empurrão
    const p1 = { x, y, z }, p2 = { x, y, z };
    pushOut(T, p1, BODY.radius, BODY.height); refPush(T, p2, BODY.radius, BODY.height);
    assert.deepEqual(p1, p2, `pushOut ${x},${y},${z}`);
    if (p1.x !== x || p1.z !== z) comPush++;
  }
  assert.ok(comPush > 60, `o teste de pushOut precisa exercitar paredes (${comPush})`);
});

test("segmento: nunca atravessa sólido sem acusar (varredura fina de 3 cm como referência) e quase não acusa à toa", () => {
  const r = rng(21);
  let falsoPositivo = 0, bloqueados = 0, n = 0;
  for (let i = 0; i < 2500; i++) {
    const ax = B.minX + r() * (B.maxX - B.minX), az = B.minZ + r() * (B.maxZ - B.minZ), ay = r() * 6;
    const a = r() * Math.PI * 2, len = 3 + r() * 40, bx = ax + Math.cos(a) * len, bz = az + Math.sin(a) * len, by = Math.max(0, ay + (r() - 0.5) * 12);
    let fino = false; const steps = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 0.03);
    for (let s = 1; s < steps && !fino; s++) { const k = s / steps; if (refSolid(T, ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k)) fino = true; }
    const seg = segmentBlocked(T, ax, ay, az, bx, by, bz);
    n++; if (seg) bloqueados++;
    if (fino) assert.ok(seg, `segmento atravessou sólido: (${ax.toFixed(2)},${ay.toFixed(2)},${az.toFixed(2)}) -> (${bx.toFixed(2)},${by.toFixed(2)},${bz.toFixed(2)})`);
    else if (seg) falsoPositivo++;
    assert.equal(lineClear(T, ax, ay, az, bx, by, bz), !seg, "lineClear usa o mesmo teste exato");
  }
  assert.ok(bloqueados > 300 && bloqueados < n, `amostra equilibrada: ${bloqueados}/${n}`);
  assert.ok(falsoPositivo <= n * 0.01, `falsos positivos ${falsoPositivo}`);
});

// ---------------------------------------------------------------- pontos de nascimento
const L = (m: "duelo" | "arena2v2" | "caos") => layoutFor(m, DEFAULT_MAP[m]);
const SPAWNS = () => [...L("duelo").spawnsA.map((p, i) => ({ p, n: `A${i}` })), ...L("duelo").spawnsB.map((p, i) => ({ p, n: `B${i}` })), ...L("caos").ffa.map((p, i) => ({ p, n: `F${i}` }))];

test("nascimento: todo ponto está em chão livre, com 1,5 m de folga, sem teto, dentro do mapa e olhando para um caminho aberto", () => {
  for (const { p, n } of SPAWNS()) {
    assert.ok(Number.isFinite(p.x + p.z) && p.y === 0, `${n} inválido`);
    assert.ok(p.x > B.minX + 3 && p.x < B.maxX - 3 && p.z > B.minZ + 3 && p.z < B.maxZ - 3, `${n} perto da borda`);
    assert.equal(groundAt(T, p.x, p.z, 0), 0, `${n} em cima de algo`);
    for (let k = 0; k < 16; k++) for (const rad of [0, 1, 1.5]) {
      const q = { x: p.x + Math.cos((k / 16) * Math.PI * 2) * rad, y: 0, z: p.z + Math.sin((k / 16) * Math.PI * 2) * rad };
      assert.ok(!bodyBlocked(T, q, BODY.radius, BODY.height), `${n}: sem folga de ${rad} m`);
    }
    for (let y = 0; y < B.maxY; y += 0.5) assert.ok(!solidAt(T, p.x, y, p.z), `${n}: sólido a ${y} m`);
    assert.ok(!bodyBlocked(T, { x: p.x, y: 0, z: p.z }, 1.4, 40), `${n}: teto sobre o ponto`);
    assert.ok(typeof p.yaw === "number" && Number.isFinite(p.yaw), `${n} sem guinada`);
  }
});

test("nascimento: os times não se veem no começo, nascem longe e a pé a distância é parecida; 2v2 nasce em dupla", () => {
  const A = L("duelo").spawnsA, Bs = L("duelo").spawnsB;
  const nav = NavGrid.forMap(L("duelo"));
  nav.flow([{ x: A[0].x, z: A[0].z }]);
  const walk = nav.cost(Bs[0].x, Bs[0].z);
  assert.ok(Number.isFinite(walk) && walk >= 55 && walk <= 90, `caminho a pé ${walk}`);
  for (const a of A) for (const b of Bs) {
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 40, "times perto demais");
    for (const [ya, yb] of [[1.6, 1.6], [0.4, 0.4], [1.6, 0.4], [0.4, 1.6], [3, 1.6], [1.6, 3]]) assert.ok(!lineClear(T, a.x, ya, a.z, b.x, yb, b.z), `os times se veem (${a.x},${a.z}) -> (${b.x},${b.z})`);
  }
  for (const team of [A, Bs]) for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) { const d = Math.hypot(team[i].x - team[j].x, team[i].z - team[j].z); assert.ok(d >= 2.5 && d <= 9, `colegas a ${d} m`); }
  assert.deepEqual(L("duelo").spawnsA, L("arena2v2").spawnsA); assert.deepEqual(L("duelo").spawnsB, L("arena2v2").spawnsB);
});

test("nascimento: todos contra todos espalha os 8 pontos (qualquer prefixo bem espaçado) e todos alcançam o centro a pé", () => {
  const F = L("caos").ffa, nav = NavGrid.forMap(L("caos"));
  assert.equal(F.length, 8);
  for (let n = 2; n <= 8; n++) {
    let min = Infinity; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) min = Math.min(min, Math.hypot(F[i].x - F[j].x, F[i].z - F[j].z));
    assert.ok(min >= (n <= 4 ? 30 : 10), `com ${n} jogadores o par mais perto fica a ${min.toFixed(1)} m`);
  }
  nav.flow([{ x: FRUZER_SPOTS.ult.x, z: FRUZER_SPOTS.ult.z }]);
  for (const p of F) assert.ok(Number.isFinite(nav.cost(p.x, p.z)) && nav.cost(p.x, p.z) < 90, `ponto sem caminho ${p.x},${p.z}`);
});

test("pedestais: em chão livre, alcançáveis e justos (mesma distância a pé para os dois times, curas e recargas em pares espelhados)", () => {
  const A = L("duelo").spawnsA[0], Bp = L("duelo").spawnsB[0];
  const from = (p: { x: number; z: number }) => { const nav = NavGrid.forMap(L("duelo")); nav.flow([{ x: p.x, z: p.z }]); return (q: { x: number; z: number }) => nav.cost(q.x, q.z); };
  const dA = from(A), dB = from(Bp);
  for (const m of ["duelo", "arena2v2", "caos"] as const) for (const o of L(m).pedestals) {
    assert.equal(groundAt(T, o.x, o.z, 0), 0, `${m}/${o.kind} em cima de algo`);
    assert.ok(!bodyBlocked(T, { x: o.x, y: 0, z: o.z }, 1.2, BODY.height), `${m}/${o.kind} encostado na parede`);
    assert.ok(Number.isFinite(dA(o)) && Number.isFinite(dB(o)), `${m}/${o.kind} sem caminho`);
  }
  assert.ok(Math.abs(dA(FRUZER_SPOTS.ult) - dB(FRUZER_SPOTS.ult)) <= 3, "ultimate longe de um dos times");
  for (const [p, q] of [[FRUZER_SPOTS.heal[0], FRUZER_SPOTS.heal[1]], [FRUZER_SPOTS.cdr[0], FRUZER_SPOTS.cdr[1]]]) {
    assert.ok(Math.abs(dA(p) - dB(q)) <= 3 && Math.abs(dB(p) - dA(q)) <= 3, `par espelhado fora do prumo: ${dA(p)}/${dB(p)} x ${dA(q)}/${dB(q)}`);
  }
});

// ---------------------------------------------------------------- física em terreno de malha (cenários sintéticos com o mesmo motor)
const wb = { minX: -40, maxX: 40, minZ: -40, maxZ: 40, maxY: 20 };
/** Terreno sintético com o índice ligado (caixas distantes de enchimento) e a mesma física dos mapas de malha. */
function mundo(boxes: Box[]) {
  const fill: Box[] = Array.from({ length: 120 }, (_, i) => ({ x: 200 + i * 3, z: 200, hx: 1, hz: 1, y0: 0, top: 1 }));
  const w = new SimWorld(3); w.terrain = { boxes: [...boxes, ...fill], ramps: [], pads: [] }; w.bounds = { ...wb }; w.arenaRadius = Infinity; w.fallbackSpawn = v(0, 0, 0);
  const c = makeCombatant("p", "bastiao", "a", 1000, v(0, 0, 0), "player"); w.add(c);
  return { w, c };
}
const box = (x: number, z: number, hx: number, hz: number, top: number, y0 = 0): Box => ({ x, z, hx, hz, y0, top });
const go = (w: SimWorld, c: ReturnType<typeof makeCombatant>, steps: number, f: (i: number) => Partial<ReturnType<typeof emptyInput>>) => { for (let i = 0; i < steps; i++) { w.setInput(c.id, { ...emptyInput(), ...f(i) }); w.step(); } };
const ok = (w: SimWorld, c: ReturnType<typeof makeCombatant>, why: string) => {
  assert.ok([c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z].every(Number.isFinite), `${why}: valor inválido`);
  assert.ok(!bodyBlocked(w.terrain, c.pos, c.radius, c.height), `${why}: enterrado em ${c.pos.x.toFixed(2)},${c.pos.y.toFixed(2)},${c.pos.z.toFixed(2)}`);
  assert.ok(c.pos.y >= -0.001 && c.pos.y + c.height <= wb.maxY + 0.001 && c.pos.x >= wb.minX && c.pos.x <= wb.maxX && c.pos.z >= wb.minZ && c.pos.z <= wb.maxZ, `${why}: fora do mundo`);
};

test("física: parede fina de 25 cm não vaza com investida, empurrão de 80 m/s nem corrida em qualquer ângulo", () => {
  for (let k = 0; k < 24; k++) {
    const { w, c } = mundo([box(8, 0, 0.125, 30, 3)]); // parede de 25 cm, 60 m de largura (não dá para contornar)
    const a = ((k / 24) * Math.PI) - Math.PI / 2 + 0.01; // todos os ângulos que vão de frente para a parede
    c.pos = v(2, 0, 0);
    go(w, c, 180, () => ({ move: { x: Math.cos(a), z: Math.sin(a) }, aim: { x: Math.cos(a), y: 0, z: Math.sin(a) } }));
    ok(w, c, `corrida ${k}`); assert.ok(c.pos.x < 8 - 0.125 - c.radius + 0.01, `atravessou a parede no ângulo ${k}: x=${c.pos.x}`);
  }
  for (const sp of [30, 60, 80, 120]) {
    const { w, c } = mundo([box(8, 0, 0.125, 30, 3)]); c.pos = v(1, 0, 0); c.vel = v(sp, 0, 0); c.moveLock = true; c.gravityScale = 0;
    go(w, c, 30, () => ({}));
    ok(w, c, `empurrão ${sp}`); assert.ok(c.pos.x <= 8 - 0.125 - c.radius + 0.01, `empurrão de ${sp} m/s atravessou: x=${c.pos.x}`);
  }
});

test("física: degraus de até 55 cm sobem andando, descem, e a queda pousa na laje fina sem atravessar", () => {
  const stairs: Box[] = [...Array.from({ length: 8 }, (_, i) => box(4 + i * 0.5, 0, 0.25, 2, 0.5 * (i + 1))), box(11, 0, 3.25, 2, 4)]; // 8 degraus de 50 cm e um patamar
  const { w, c } = mundo(stairs); c.pos = v(1, 0, 0);
  go(w, c, 80, () => ({ move: { x: 1, z: 0 }, aim: { x: 1, y: 0, z: 0 } }));
  ok(w, c, "escada"); assert.ok(c.pos.y >= 3.9 && c.grounded, `não subiu a escada: y=${c.pos.y}`);
  go(w, c, 120, () => ({ move: { x: -1, z: 0 }, aim: { x: -1, y: 0, z: 0 } }));
  ok(w, c, "descida"); assert.ok(c.pos.y < 0.01 && c.grounded, `não desceu: y=${c.pos.y}`);
  // laje fina (6 cm) a 6 m: queda a 80 m/s para baixo precisa parar em cima
  for (const vy of [-10, -40, -80, -150]) {
    const m = mundo([box(0, 0, 3, 3, 6.06, 6)]); m.c.pos = v(0.5, 12, 0.5); m.c.vel = v(0, vy, 0); m.c.moveLock = true; m.c.gravityScale = 0;
    go(m.w, m.c, 30, () => ({})); ok(m.w, m.c, `queda ${vy}`); assert.ok(m.c.pos.y >= 6.0, `atravessou a laje fina (vy=${vy}): y=${m.c.pos.y}`);
  }
});

test("física: teto sobre a cabeça segura o pulo e o voo sem jogar o corpo para o lado; sair por baixo da laje continua livre", () => {
  const { w, c } = mundo([box(0, 0, 4, 4, 2.6, 2.5)]); // marquise de 10 cm a 2,5 m
  c.pos = v(0, 0, 0);
  go(w, c, 90, (i) => ({ jump: i % 20 === 0, jumpPressed: i % 20 === 0 }));
  ok(w, c, "pulo sob o teto"); assert.ok(Math.hypot(c.pos.x, c.pos.z) < 0.01, `pulo sob o teto empurrou para o lado: ${c.pos.x},${c.pos.z}`);
  c.vel = v(0, 40, 0); c.gravityScale = 0; c.moveLock = true; go(w, c, 20, () => ({}));
  assert.ok(c.pos.y + c.height <= 2.5, `a cabeça passou do teto: ${c.pos.y + c.height}`); ok(w, c, "voo sob o teto");
  c.moveLock = false; c.gravityScale = 1; go(w, c, 120, () => ({ move: { x: 1, z: 0 }, aim: { x: 1, y: 0, z: 0 } }));
  assert.ok(c.pos.x > 5, `não saiu de baixo da marquise: x=${c.pos.x}`);
});

test("física: teto do mapa e limites laterais seguram o voo, a corrida e o empurrão", () => {
  const { w, c } = mundo([]);
  c.pos = v(0, 1, 0); c.vel = v(0, 50, 0); c.moveLock = true; c.gravityScale = 0; go(w, c, 120, () => ({}));
  assert.ok(Math.abs(c.pos.y + c.height - wb.maxY) < 1e-6, `teto: ${c.pos.y + c.height}`);
  for (const [vx, vz] of [[70, 0], [-70, 0], [0, 70], [0, -70], [50, 50]]) { c.vel = v(vx, 0, vz); go(w, c, 240, () => ({})); ok(w, c, `limite ${vx},${vz}`); }
});

test("física: corpo enterrado por teleporte volta a um ponto livre (rede de segurança) e valores inválidos são recolocados", () => {
  const { w, c } = mundo([box(0, 0, 6, 6, 12)]);
  c.pos = v(0, 0, 0); go(w, c, 2, () => ({})); ok(w, c, "dentro do prédio");
  // cômodo de 70 cm: não cabe um corpo de 84 cm, o empurrão sozinho não resolve e a rede de segurança tem de agir
  const m = mundo([box(0, -0.85, 1.5, 0.5, 9), box(0, 0.85, 1.5, 0.5, 9), box(-0.85, 0, 0.5, 0.35, 9), box(0.85, 0, 0.5, 0.35, 9)]);
  m.c.pos = v(0, 0, 0); go(m.w, m.c, 3, () => ({})); ok(m.w, m.c, "cômodo apertado"); assert.ok(m.w.rescues >= 1, "a rede de segurança não foi usada");
  c.pos = v(NaN, 3, 1); c.vel = v(Infinity, 0, 0); go(w, c, 2, () => ({})); ok(w, c, "NaN");
});
