// Harness de gravação do trailer: Chromium sem GPU (SwiftShader) com relógio virtual, para quadros 100% determinísticos.
// O relógio (performance.now + requestAnimationFrame) só anda quando chamamos __step(ms); cada quadro gravado = um passo de 1/30 s.
const fs = require("fs");
const path = require("path");
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require("/opt/node-tools/node_modules/playwright")); }

const PORT = process.env.TRAILER_PORT || "3200";
const FPS = 30;
exports.FPS = FPS;

const placeholder = (r) => {
  const n = (r.request().url().length * 37) % 360;
  return r.fulfill({ status: 200, contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${n},70%,45%)"/><stop offset="1" stop-color="hsl(${n + 60},60%,20%)"/></linearGradient></defs><rect width="300" height="400" fill="url(#g)"/><circle cx="150" cy="140" r="60" fill="#0006"/><rect x="70" y="220" width="160" height="180" rx="60" fill="#0006"/></svg>` });
};

/** Abre a Arena em modo Diretor com o relógio virtual instalado. */
exports.open = async ({ hero = "armadura", mode = "duelo", difficulty = "medio", mapa = "", w = 1920, h = 1080, lobby = false } = {}) => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 300)); });
  await page.route(/cdn\.jsdelivr\.net|image\.tmdb\.org/, placeholder);
  await page.addInitScript(() => {
    window.__arenaNoLock = true;
    // relógio virtual: o jogo só avança quando o script chama __step
    let vnow = 1000, id = 0; const cbs = new Map();
    performance.now = () => vnow;
    window.requestAnimationFrame = (cb) => { cbs.set(++id, cb); return id; };
    window.cancelAnimationFrame = (i) => { cbs.delete(i); };
    window.__step = (ms) => { vnow += ms; const run = [...cbs]; cbs.clear(); for (const [, cb] of run) cb(vnow); };
    // Math.random com semente: tremor e partículas iguais a cada gravação
    let s = 0x9e3779b9; Math.random = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  await page.addInitScript((p) => localStorage.setItem("cronoverso:arena:v1", JSON.stringify(p)), { hero, mode, difficulty });
  await page.goto(`http://localhost:${PORT}/arena?director=1${mapa ? `&mapa=${mapa}` : ""}`, { waitUntil: "domcontentloaded" });
  await page.addStyleTag({ content: "nextjs-portal,.ar-toast,.ar-toast-x{display:none!important}" });
  // carrega modelos (tempo real) enquanto o relógio gira
  const t0 = Date.now();
  while (!(await page.evaluate(() => !!document.querySelector(".ar-play")))) {
    await page.evaluate(() => window.__step && window.__step(33));
    await page.waitForTimeout(40);
    if (Date.now() - t0 > 240000) throw new Error("lobby não carregou");
  }
  for (let i = 0; i < 20; i++) { await page.evaluate(() => window.__step(33)); await page.waitForTimeout(30); }
  return { browser, page, errs };
};

exports.step = (page, ms = 1000 / FPS) => page.evaluate((m) => window.__step(m), ms);

/** Do lobby para a partida: clica em Jogar e roda até o jogo expor __arenaGame. */
exports.start = async (page) => {
  await page.evaluate(() => document.querySelector(".ar-play").click());
  const t0 = Date.now();
  while (!(await page.evaluate(() => !!window.__arenaGame))) {
    await page.evaluate(() => window.__step(33)); await page.waitForTimeout(40);
    if (Date.now() - t0 > 120000) throw new Error("partida não iniciou");
  }
  // espera os modelos dos combatentes (carregam por promessa, em tempo real)
  for (let i = 0; i < 40; i++) { await page.evaluate(() => window.__step(33)); await page.waitForTimeout(40); }
};

/** Roda n quadros da simulação sem gravar (aquecimento / posicionamento). */
exports.run = async (page, n, onFrame) => { for (let i = 0; i < n; i++) { if (onFrame) await onFrame(i); await exports.step(page); } };

/**
 * Grava `frames` quadros em outDir (f00000.jpg...). onFrame(i) roda antes de cada passo: é onde a tomada dá comandos.
 * ms = quanto tempo de relógio cada quadro avança (33.33 = 30 fps normal).
 */
exports.capture = async ({ page, outDir, frames, onFrame, ms = 1000 / FPS, quality = 93 }) => {
  fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true });
  const t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    if (onFrame) await onFrame(i);
    await page.evaluate((m) => window.__step(m), ms);
    await page.screenshot({ path: path.join(outDir, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality });
    if (i % 30 === 29) console.log(`  ${path.basename(outDir)} ${i + 1}/${frames} (${((Date.now() - t0) / (i + 1) / 1000).toFixed(2)} s/quadro)`);
  }
};
