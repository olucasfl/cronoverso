// Colisão exata da Cidade Fruzer: voxeliza a SUPERFÍCIE dos triângulos (colunas de 0,25 m, 1/16 m na vertical) e junta as colunas
// iguais em caixas alinhadas aos eixos, o mesmo formato (`Box`) que a física do jogo já usa. O resultado é um dado estático:
// servidor, cliente e testes enxergam o mesmo mundo, sem ler o GLB em tempo de execução.
//
// Por coluna, cada triângulo é recortado (Sutherland-Hodgman) pelo quadrado da coluna e só o intervalo de altura da parte recortada
// vira sólido. Assim parede fina, escada, telhado inclinado e piso plano saem com a altura certa (erro < 1/16 m em y), sem voxelizar em 3D.
export const HX = 0.25, HV = 0.0625;
/** Teto físico do mapa (m). Acima disso ninguém sobe. */
const MAX_Y_CELLS = 800;

/** Recorta o polígono [x,y,z]* pelo semiplano `axis` (0=x, 2=z) mantendo o lado `keep>0` ? >= v : <= v. */
function clip(poly, axis, v, ge) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = ge ? a[axis] - v : v - a[axis], db = ge ? b[axis] - v : v - b[axis];
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}

export function makeGrid(minX, minZ, maxX, maxZ, maxY) {
  const ox = Math.floor(minX / HX) * HX - 2 * HX, oz = Math.floor(minZ / HX) * HX - 2 * HX;
  const nx = Math.ceil((maxX - ox) / HX) + 2, nz = Math.ceil((maxZ - oz) / HX) + 2;
  const levels = Math.min(MAX_Y_CELLS, Math.ceil(maxY / HV) + 4), words = Math.ceil(levels / 32);
  return { ox, oz, nx, nz, levels, words, bits: new Uint32Array(nx * nz * words) };
}

function mark(g, col, lo, hi) {
  lo = Math.max(0, lo); hi = Math.min(g.levels - 1, hi);
  const base = col * g.words;
  for (let l = lo; l <= hi; l++) g.bits[base + (l >> 5)] |= 1 << (l & 31);
}

/** Voxeliza um triângulo (3 pontos [x,y,z] em metros) na grade. `maxTop` limita a altura marcada (copas de árvore). */
export function voxelizeTri(g, A, B, C, maxTop = Infinity, fromGround = false) {
  const minx = Math.min(A[0], B[0], C[0]), maxx = Math.max(A[0], B[0], C[0]), minz = Math.min(A[2], B[2], C[2]), maxz = Math.max(A[2], B[2], C[2]);
  const ix0 = Math.max(0, Math.floor((minx - g.ox) / HX)), ix1 = Math.min(g.nx - 1, Math.floor((maxx - g.ox) / HX));
  const iz0 = Math.max(0, Math.floor((minz - g.oz) / HX)), iz1 = Math.min(g.nz - 1, Math.floor((maxz - g.oz) / HX));
  const poly0 = [A, B, C];
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
    const x0 = g.ox + ix * HX, z0 = g.oz + iz * HX;
    let p = clip(poly0, 0, x0, true); if (p.length < 3) continue;
    p = clip(p, 0, x0 + HX, false); if (p.length < 3) continue;
    p = clip(p, 2, z0, true); if (p.length < 3) continue;
    p = clip(p, 2, z0 + HX, false); if (p.length < 3) continue;
    let ymin = Infinity, ymax = -Infinity; for (const q of p) { if (q[1] < ymin) ymin = q[1]; if (q[1] > ymax) ymax = q[1]; }
    if (ymin > maxTop) continue;
    ymax = Math.min(ymax, maxTop);
    const lo = Math.floor(ymin / HV - 1e-6), hi = Math.max(lo, Math.ceil(ymax / HV - 1e-6) - 1);
    mark(g, iz * g.nx + ix, fromGround ? 0 : lo, hi);
  }
}

/** Intervalos sólidos [lo,hi] (índices de nível, inclusivos) de uma coluna. */
export function intervals(g, col) {
  const out = []; const base = col * g.words; let start = -1;
  for (let l = 0; l < g.levels; l++) {
    const on = (g.bits[base + (l >> 5)] >>> (l & 31)) & 1;
    if (on && start < 0) start = l; else if (!on && start >= 0) { out.push([start, l - 1]); start = -1; }
  }
  if (start >= 0) out.push([start, g.levels - 1]);
  return out;
}

/** Junta colunas com o mesmo intervalo em retângulos (guloso: corridas em x, depois fusão entre linhas). Devolve caixas em unidades inteiras da grade. */
export function toBoxes(g) {
  const byKey = new Map();
  for (let iz = 0; iz < g.nz; iz++) for (let ix = 0; ix < g.nx; ix++) {
    for (const [lo, hi] of intervals(g, iz * g.nx + ix)) {
      const k = lo * 1024 + hi; let m = byKey.get(k); if (!m) byKey.set(k, m = { lo, hi, rows: new Map() });
      let r = m.rows.get(iz); if (!r) m.rows.set(iz, r = []); r.push(ix);
    }
  }
  const boxes = [];
  for (const { lo, hi, rows } of byKey.values()) {
    const izs = [...rows.keys()].sort((a, b) => a - b);
    let open = new Map();
    let prevIz = -2;
    for (const iz of izs) {
      const xs = rows.get(iz).sort((a, b) => a - b), runs = [];
      for (let i = 0; i < xs.length;) { let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++; runs.push([xs[i], xs[j]]); i = j + 1; }
      const next = new Map();
      for (const [a, b] of runs) {
        const key = a * 4096 + b, prev = iz === prevIz + 1 ? open.get(key) : undefined;
        if (prev) { prev.z1 = iz; next.set(key, prev); open.delete(key); } else next.set(key, { x0: a, x1: b, z0: iz, z1: iz, lo, hi });
      }
      for (const r of open.values()) boxes.push(r);
      open = next; prevIz = iz;
    }
    for (const r of open.values()) boxes.push(r);
  }
  return boxes;
}

/** Caixa da grade -> caixa do jogo (centro, meia-largura, y0 e topo em metros). */
export function toWorld(g, b) {
  return { x: g.ox + ((b.x0 + b.x1 + 1) / 2) * HX, z: g.oz + ((b.z0 + b.z1 + 1) / 2) * HX, hx: ((b.x1 - b.x0 + 1) / 2) * HX, hz: ((b.z1 - b.z0 + 1) / 2) * HX, y0: b.lo * HV, top: (b.hi + 1) * HV };
}

export const markRange = (g, col, lo, hi) => mark(g, col, lo, hi);
export const columnBounds = (g, col) => { const iv = intervals(g, col); return iv.length ? { lo: iv[0][0], hi: iv[iv.length - 1][1] } : null; };

const BAND_LO = 0.55, BAND_HI = 1.8; // faixa de altura que o corpo de pé ocupa (acima do degrau, abaixo da cabeça)
const R_BODY = 2; // 0,5 m em células de 0,25: raio do corpo (0,42) mais folga

function label(n, mask, w, h, conn8 = false) {
  const lab = new Int32Array(n).fill(-1), sizes = [], q = [];
  const nb = conn8 ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let s = 0; s < n; s++) {
    if (!mask[s] || lab[s] >= 0) continue;
    const id = sizes.length; lab[s] = id; q.length = 0; q.push(s);
    for (let i = 0; i < q.length; i++) {
      const c = q[i], x = c % w, z = (c / w) | 0;
      for (const [dx, dz] of nb) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= w || zz >= h) continue; const k = zz * w + xx; if (mask[k] && lab[k] < 0) { lab[k] = id; q.push(k); } }
    }
    sizes.push(q.length);
  }
  return { lab, sizes };
}
function dilate(n, mask, w, h, r) {
  const out = new Uint8Array(n);
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    if (!mask[z * w + x]) continue;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dz * dz > r * r + 1) continue; const xx = x + dx, zz = z + dz; if (xx >= 0 && zz >= 0 && xx < w && zz < h) out[zz * w + xx] = 1; }
  }
  return out;
}

/**
 * Fecha o que ninguém alcança: interior de prédio (as portas do modelo são fixas, fechadas), vãos estreitos demais para o corpo e todo o
 * terreno fora da cidade, que sobe até o teto do mapa e vira o limite invisível. Devolve diagnósticos e a máscara da cidade.
 */
export function sealWorld(g, maxY) {
  const { nx: w, nz: h } = g, n = w * h, topLevel = Math.floor(maxY / HV);
  const blocked = new Uint8Array(n);
  for (let c = 0; c < n; c++) for (const [lo, hi] of intervals(g, c)) if (lo * HV < BAND_HI && (hi + 1) * HV > BAND_LO) { blocked[c] = 1; break; }
  const free = new Uint8Array(n); for (let c = 0; c < n; c++) free[c] = blocked[c] ? 0 : 1;
  const eroded = new Uint8Array(n);
  const blockedD = dilate(n, blocked, w, h, R_BODY);
  for (let c = 0; c < n; c++) eroded[c] = free[c] && !blockedD[c] ? 1 : 0;
  // a borda da grade conta como parede, senão a cidade vazaria pelo contorno
  const { lab, sizes } = label(n, eroded, w, h);
  let city = -1, best = 0;
  for (let id = 0; id < sizes.length; id++) { let touches = false; if (sizes[id] * HX * HX > best) { for (let c = 0; c < n && !touches; c++) if (lab[c] === id) { const x = c % w, z = (c / w) | 0; touches = x < 3 || z < 3 || x >= w - 3 || z >= h - 3; } if (!touches) { best = sizes[id] * HX * HX; city = id; } } }
  if (city < 0) throw new Error("região da cidade não encontrada");
  const cityEro = new Uint8Array(n); for (let c = 0; c < n; c++) cityEro[c] = lab[c] === city ? 1 : 0;
  const cityNear = dilate(n, cityEro, w, h, R_BODY + 1); for (let c = 0; c < n; c++) if (blocked[c]) cityNear[c] = 0;
  // chão livre que não é cidade: fora do mapa (toca a borda) ou câmara/vão fechado
  const dead = new Uint8Array(n); for (let c = 0; c < n; c++) dead[c] = free[c] && !cityNear[c] ? 1 : 0;
  const dl = label(n, dead, w, h);
  const outsideId = new Set();
  for (let c = 0; c < n; c++) { const x = c % w, z = (c / w) | 0; if (dead[c] && (x < 2 || z < 2 || x >= w - 2 || z >= h - 2)) outsideId.add(dl.lab[c]); }
  const outside = new Uint8Array(n), sealed = new Uint8Array(n);
  for (let c = 0; c < n; c++) if (dead[c]) { if (outsideId.has(dl.lab[c])) outside[c] = 1; else sealed[c] = 1; }
  // prédios: componentes (8 vizinhos) de colunas bloqueadas + câmaras fechadas; só os que encostam na cidade são jogáveis
  const solidish = new Uint8Array(n); for (let c = 0; c < n; c++) solidish[c] = blocked[c] || sealed[c] ? 1 : 0;
  const bl = label(n, solidish, w, h, true);
  const allowed = new Set();
  for (let c = 0; c < n; c++) {
    if (!solidish[c]) continue;
    const x = c % w, z = (c / w) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, zz = z + dz; if (xx >= 0 && zz >= 0 && xx < w && zz < h && cityNear[zz * w + xx]) allowed.add(bl.lab[c]); }
  }
  let filledOut = 0, filledSealed = 0, hollowClosed = 0, forbiddenBld = 0;
  const sealComp = label(n, sealed, w, h); // câmaras separadas, cada uma com o seu teto
  const compTop = new Array(sealComp.sizes.length).fill(-1);
  for (let c = 0; c < n; c++) if (sealed[c]) { const b = columnBounds(g, c); if (b) compTop[sealComp.lab[c]] = Math.max(compTop[sealComp.lab[c]], b.hi); }
  for (let c = 0; c < n; c++) {
    if (outside[c]) { markRange(g, c, 0, topLevel); filledOut++; continue; }
    if (blocked[c] && !allowed.has(bl.lab[c])) { markRange(g, c, 0, topLevel); forbiddenBld++; continue; }
    if (sealed[c]) {
      const b = columnBounds(g, c); let top = b ? b.hi : compTop[sealComp.lab[c]];
      if (top < 0) { // câmara sem nenhum teto: sobe até o muro mais alto que a cerca
        const x = c % w, z = (c / w) | 0; let m = 0;
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, zz = z + dz; if (xx >= 0 && zz >= 0 && xx < w && zz < h) { const bb = columnBounds(g, zz * w + xx); if (bb) m = Math.max(m, bb.hi); } }
        top = m;
      }
      markRange(g, c, 0, top); filledSealed++; continue;
    }
    if (blocked[c]) { const b = columnBounds(g, c); if (b && b.lo * HV < 0.6 && b.lo > 0) { markRange(g, c, 0, b.lo); hollowClosed++; } }
  }
  // colunas sólidas baixas (barril, caixa): o interior oco fecha até o chão
  for (let c = 0; c < n; c++) { if (blocked[c] || outside[c] || sealed[c]) continue; const b = columnBounds(g, c); if (b && b.lo > 0 && b.lo * HV < 0.6) { markRange(g, c, 0, b.lo); hollowClosed++; } }
  return { cityArea: best, outsideCols: filledOut, sealedCols: filledSealed, forbiddenCols: forbiddenBld, hollowClosed, cityMask: cityEro, allowedBuildings: allowed.size, buildings: bl.sizes.length, blocked, sealed, outside };
}

/** Cercas e grades: o desenho são ripas soltas a alturas diferentes; para o jogo cada coluna é parede inteira do chão ao topo (nada de subir nas ripas nem ficar entre elas). */
export const SOLID_COLUMN = new Set(["Fence", "Tree"]);

/**
 * Árvore: só o tronco colide. O eixo do tronco é o centro dos vértices rente ao chão; o que passa de 0,5 m dele (a copa baixa,
 * que começa a 70 cm) vira ar, senão cada árvore saía como um monte de caixinhas soltas onde o corpo encalha.
 */
export function trunkTest(p) {
  let sx = 0, sz = 0, n = 0;
  for (let i = 0; i < p.P.length; i += 3) if (p.P[i + 1] < 0.35) { sx += p.P[i]; sz += p.P[i + 2]; n++; }
  if (!n) return () => false;
  const cx = sx / n, cz = sz / n;
  return (A, B, C) => [A, B, C].every((q) => Math.hypot(q[0] - cx, q[2] - cz) <= 0.5) && Math.min(A[1], B[1], C[1]) <= 1.6;
}

/**
 * Fecha toda folga vertical menor que o corpo (1,8 m + margem): sob toldos, beirais, degraus de escada de incêndio, mesas, entre uma
 * mureta e a laje de cima. Ninguém cabe ali, mas o empurrão horizontal e o teto brigavam nesses vãos e o corpo encalhava.
 * Devolve quantos vãos foram fechados.
 */
export function closeNarrowGaps(g, gapM = 1.9) {
  const need = Math.ceil(gapM / HV); let closed = 0;
  for (let c = 0; c < g.nx * g.nz; c++) {
    const iv = intervals(g, c); if (!iv.length) continue;
    if (iv[0][0] > 0 && iv[0][0] < need) { mark(g, c, 0, iv[0][0] - 1); closed++; }
    for (let k = 0; k + 1 < iv.length; k++) if (iv[k + 1][0] - iv[k][1] - 1 < need) { mark(g, c, iv[k][1] + 1, iv[k + 1][0] - 1); closed++; }
  }
  return closed;
}

/**
 * Fecha frestas horizontais mais estreitas que o corpo (menos de ~1 m entre dois sólidos que passam do degrau de 55 cm). O corpo
 * entra nelas pela quina, não cabe, e fica entalado ou, pior, flutuando sobre a mureta ao lado. Fechamento morfológico (dilata e erode)
 * da máscara de colunas ocupadas entre 0,55 e 1,8 m; o que o fechamento preenche vira pilar até 1,9 m.
 */
export function closeNarrowSlots(g, r = 2, lo = 0.55, hi = 1.8, fillTo = 1.9) {
  const n = g.nx * g.nz, l0 = Math.ceil(lo / HV), l1 = Math.floor(hi / HV);
  const solid = new Uint8Array(n);
  for (let c = 0; c < n; c++) for (const [a, b] of intervals(g, c)) if (a <= l1 && b >= l0) { solid[c] = 1; break; }
  const off = []; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r) off.push([dx, dz]);
  const pass = (src, grow) => {
    const out = new Uint8Array(n);
    for (let z = 0; z < g.nz; z++) for (let x = 0; x < g.nx; x++) {
      let any = 0, all = 1;
      for (const [dx, dz] of off) { const xx = x + dx, zz = z + dz; const v = xx < 0 || zz < 0 || xx >= g.nx || zz >= g.nz ? (grow ? 0 : 1) : src[zz * g.nx + xx]; if (v) any = 1; else all = 0; }
      out[z * g.nx + x] = grow ? any : all;
    }
    return out;
  };
  const closed = pass(pass(solid, true), false);
  let filled = 0;
  for (let c = 0; c < n; c++) if (closed[c] && !solid[c]) { mark(g, c, 0, Math.ceil(fillTo / HV)); filled++; }
  return filled;
}

/** Voxeliza todas as peças que colidem e fecha o mundo (compartilhado pelo gerador de colisão e pelo conversor visual). */
export function buildCollisionGrid(parts, NO_COLLIDE, TREE, maxYWorld) {
  let minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9, maxY = 0;
  for (const p of parts) for (let i = 0; i < p.P.length; i += 3) { minX = Math.min(minX, p.P[i]); maxX = Math.max(maxX, p.P[i]); minZ = Math.min(minZ, p.P[i + 2]); maxZ = Math.max(maxZ, p.P[i + 2]); maxY = Math.max(maxY, p.P[i + 1]); }
  const g = makeGrid(minX, minZ, maxX, maxZ, maxY);
  let used = 0, skipped = 0;
  for (const p of parts) {
    if (NO_COLLIDE.has(p.base)) { skipped++; continue; }
    const tree = TREE.has(p.base), trunk = tree ? trunkTest(p) : null;
    for (let t = 0; t < p.ids.length; t += 3) {
      const a = p.ids[t] * 3, b = p.ids[t + 1] * 3, c = p.ids[t + 2] * 3;
      const A = [p.P[a], p.P[a + 1], p.P[a + 2]], B = [p.P[b], p.P[b + 1], p.P[b + 2]], C = [p.P[c], p.P[c + 1], p.P[c + 2]];
      const top = Math.max(A[1], B[1], C[1]), bot = Math.min(A[1], B[1], C[1]);
      if (top <= 0.12) continue;            // piso (rua, calçada, terra): o chão do mundo já é y=0
      if (trunk && !trunk(A, B, C)) continue; // copa e galhos
      voxelizeTri(g, A, B, C, tree ? 3.2 : Infinity, SOLID_COLUMN.has(p.base)); used++;
    }
  }
  const shell = new Uint32Array(g.bits); // a casca antes de fechar: serve para separar parede e telhado do que é miolo
  const seal = sealWorld(g, maxYWorld);
  const gaps = closeNarrowGaps(g), slots = closeNarrowSlots(g);
  return { g, seal, shell, used, skipped, gaps, slots, bounds: { minX, maxX, minZ, maxZ, maxY } };
}
