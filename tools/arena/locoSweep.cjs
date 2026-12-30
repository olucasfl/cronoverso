/* eslint-disable @typescript-eslint/no-require-imports -- script de ferramenta: o Playwright global só resolve por require + NODE_PATH */
// Varredura de locomoção: anda em 16 direções e mede se o escudo (Capitão) ou o martelo (Thor) ficam no mesmo lugar da mão/antebraço.
// Uso (com o servidor de dev na porta 3100):  node tools/arena/locoSweep.cjs [bastiao|estrondo|all] [--shots pasta]
// Precisa do Playwright global (NODE_PATH=$(npm root -g)). Sai com código 1 se algum limite for estourado.
//   --shots pasta  também grava uma imagem por direção (câmera de frente em 3/4) para montar a folha de contato.
const { chromium } = require("playwright");
const fs = require("node:fs");
const arg = process.argv.slice(2);
const heroArg = arg.find((a) => !a.startsWith("--") && arg.indexOf(a) !== arg.indexOf("--shots") + 1) || "all";
const shots = arg.includes("--shots") ? arg[arg.indexOf("--shots") + 1] : null;
const LIMITE = { posM: 0.02, giroGraus: 8 }; // diferença máxima entre quaisquer duas direções
const PROP = { bastiao: "shield", estrondo: "hammer" };

async function varrer(hero) {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.__arenaNoLock = true; });
  await page.addInitScript((p) => localStorage.setItem("cronoverso:arena:v1", JSON.stringify(p)), { hero, mode: "treino", difficulty: "medio" });
  await page.goto("http://localhost:3100/arena", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".ar-play", { timeout: 120000 }); await page.waitForTimeout(1500);
  await page.click(".ar-play"); await page.waitForFunction(() => window.__arenaGame, null, { timeout: 120000 });
  await page.waitForTimeout(1200); await page.evaluate(() => window.__arenaGame.skip()); await page.waitForTimeout(2500);
  if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.evaluate(() => window.__arenaGame.orbit(2.4, 3.4)); }
  const prop = PROP[hero], medias = [];
  for (let k = 0; k < 16; k++) {
    const th = (k / 16) * Math.PI * 2;
    await page.evaluate(([f, r]) => window.__arenaGame.moveAxis(f, r), [Math.cos(th), Math.sin(th)]);
    await page.waitForTimeout(900);
    const amostras = [];
    for (let i = 0; i < 12; i++) { const o = await page.evaluate(() => window.__arenaGame.probe()); if (o?.[prop]) amostras.push(o[prop]); await page.waitForTimeout(70); }
    if (shots) await page.screenshot({ path: `${shots}/${hero}_${String(k).padStart(2, "0")}.png`, clip: { x: 200, y: 120, width: 500, height: 480 } });
    if (!amostras.length) throw new Error(`${hero}: o adereço não ficou visível na direção ${k}`);
    const n = amostras.length, p = [0, 1, 2].map((i) => amostras.reduce((s, a) => s + a.p[i], 0) / n);
    medias.push({ p, q: amostras[0].q });
  }
  await browser.close();
  let posMax = 0, giroMax = 0;
  for (const a of medias) for (const b of medias) {
    posMax = Math.max(posMax, Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]));
    giroMax = Math.max(giroMax, 2 * Math.acos(Math.min(1, Math.abs(a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3]))) * 180 / Math.PI);
  }
  const ok = posMax <= LIMITE.posM && giroMax <= LIMITE.giroGraus;
  console.log(`${ok ? "OK  " : "FALHOU"} ${hero.padEnd(9)} ${prop.padEnd(7)} maior diferença entre direções: ${posMax.toFixed(3)} m (limite ${LIMITE.posM}), ${giroMax.toFixed(1)}° (limite ${LIMITE.giroGraus})`);
  return ok;
}

(async () => {
  const lista = heroArg === "all" ? Object.keys(PROP) : [heroArg];
  let tudoOk = true;
  for (const h of lista) tudoOk = (await varrer(h)) && tudoOk;
  process.exit(tudoOk ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
