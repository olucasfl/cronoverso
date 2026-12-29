// Gravação das 6 tomadas do trailer. Uso: node takes.cjs <cena> [--lo]   (cenas: t1 t2a t2b t3a t3b t4a t4b t4c t4d t5a t5b t5c t6)
// Os quadros vão para $TRAILER_OUT (padrão /tmp/trailer-frames/<cena>); --lo grava em 960x540 para conferir enquadramento.
const L = require("./lib.cjs");
const OUT = process.env.TRAILER_OUT || "/tmp/trailer-frames";
const lo = process.argv.includes("--lo");
const RES = lo ? { w: 960, h: 540 } : { w: 1920, h: 1080 };

// utilitários executados dentro da página
const G = (page, fn, arg) => page.evaluate(fn, arg);
const shot = (page, s) => G(page, (x) => window.__director.setShot(x), s);
const queue = (page, ...s) => G(page, (x) => window.__director.queue(...x), s);
const aim = (page, tgt, dy = 1.2) => G(page, ({ tgt, dy }) => {
  const g = window.__arenaGame, p = g.player; let t = tgt;
  if (typeof tgt === "string") { const c = g.world.combatants.find((x) => x.id === tgt || x.hero === tgt) ; t = c && { x: c.pos.x, y: c.pos.y + c.height * 0.55, z: c.pos.z }; }
  if (!t) return;
  const dx = t.x - p.pos.x, dz = t.z - p.pos.z, dy2 = t.y - (p.pos.y + dy);
  g.look(Math.atan2(-dx, -dz), Math.atan2(dy2, Math.hypot(dx, dz)));
}, { tgt, dy });
const yawTo = (page, x, z, pitch = 0) => G(page, ({ x, z, pitch }) => { const g = window.__arenaGame, p = g.player; g.look(Math.atan2(-(x - p.pos.x), -(z - p.pos.z)), pitch); }, { x, z, pitch });
const press = (page, k) => G(page, (k) => window.__arenaGame.press(k), k);
const hold = (page, k, on = true) => G(page, ({ k, on }) => window.__arenaGame.hold(k, on), { k, on });
const lmb = (page, on) => G(page, (o) => window.__arenaGame.lmb(o), on);
const tp = (page, x, z) => G(page, ({ x, z }) => window.__arenaGame.teleport(x, z), { x, z });
const ult = async (page) => { await G(page, () => window.__arenaGame.fillUlt()); await press(page, "R"); };

async function session(opts, body) {
  const { browser, page, errs } = await L.open({ ...RES, ...opts });
  try {
    if (!opts.lobby) { await L.start(page); await G(page, () => window.__arenaGame.skip()); }
    await body(page);
  } finally {
    const real = errs.filter((e) => !/54321|ERR_CONNECTION_REFUSED|WebSocket/.test(e));
    if (real.length) console.log("erros:", real.slice(0, 5));
    await browser.close();
  }
}
const cap = (name) => (page, frames, onFrame) => L.capture({ page, outDir: `${OUT}/${name}`, frames, onFrame });

const SCENES = {
  // 1. Lobby 3D: câmera sobe do piso até o esquadrão nos pedestais, tags PRONTO
  async t1() {
    await session({ lobby: true }, async (page) => {
      await shot(page, { type: "crane", from: { x: 0.9, y: 0.18, z: 5.2 }, to: { x: 0.8, y: 1.5, z: 7.2 }, lookFrom: { x: 0.8, y: 0.45, z: 0 }, lookTo: { x: 0.75, y: 1.5, z: 0 }, duration: 5, fov: [38, 32], ease: "inOut" });
      await cap("t1")(page, 150);
    });
  },

  // 2a. Armadura em voo supersônico no Heliporto (voo em arco largo sobre a pista)
  async t2a() {
    await session({ hero: "armadura", mode: "treino", mapa: "heliporto" }, async (page) => {
      await tp(page, 0, 24); await yawTo(page, 0, -20, 0.0);
      await L.run(page, 20);
      await shot(page, { type: "chase", target: "player", duration: 1.6, radius: [6, 8], height: [3, 4.5], angle: [20, 40], fov: [58, 80], ease: "out" });
      await queue(page,
        { type: "track", target: "player", duration: 1.4, side: 10, back: 0, height: [4, 6], fov: 55, shake: 0.04 },
        { type: "orbit", target: "player", duration: 2.2, radius: [7, 9], height: [3, 6], angle: [60, 220], fov: 62 });
      let yaw = 0;
      await cap("t2a")(page, 150, async (i) => {
        if (i === 6) { await G(page, () => { const g = window.__arenaGame; g.look(0, 0.45); }); await press(page, "SHIFT"); }
        if (i > 6 && i < 28) await G(page, () => { const g = window.__arenaGame; }); 
        if (i >= 20 && i < 128) { yaw += 0.058; await G(page, (y) => { window.__arenaGame.look(y, 0.12); }, yaw); }
        if (i === 40) await lmb(page, true);
        if (i === 60) await lmb(page, false);
        if (i === 70) await press(page, "Q");
      });
    });
  },

  // 2b. Tecelão: mortal duplo e web-zip no Heliporto
  async t2b() {
    await session({ hero: "tecelao", mode: "treino", mapa: "heliporto" }, async (page) => {
      await tp(page, 4, 20); await yawTo(page, 0, -4, 0.0);
      await L.run(page, 20);
      await shot(page, { type: "track", target: "player", duration: 1.4, side: 4.5, height: [1.3, 2], fov: 50 });
      await queue(page,
        { type: "orbit", target: "player", duration: 1.6, radius: [4.5, 5.5], height: [1.4, 2.8], angle: [-90, 20], fov: 55 },
        { type: "chase", target: "player", duration: 2.2, radius: [4.5, 6], height: [2.4, 3.4], fov: [58, 72] });
      await cap("t2b")(page, 150, async (i) => {
        if (i === 4) await hold(page, "KeyW", true);
        if (i === 14) { await G(page, () => window.__arenaGame.jump(true)); }
        if (i === 40) { await hold(page, "KeyW", false); }
        if (i >= 36 && i < 75) await aim(page, "dummy1");
        if (i === 48) await press(page, "SHIFT");
        if (i === 85) { await yawTo(page, 8, -8, 0.15); await press(page, "SHIFT"); }
      });
    });
  },

  // 3a. Bastião: parry perfeito num míssil do rival (duelo, dificuldade alta)
  async t3a() {
    await session({ hero: "bastiao", mode: "duelo", difficulty: "dificil", mapa: "heliporto" }, async (page) => {
      await shot(page, { type: "orbit", target: "player", duration: 8, radius: [5.5, 4.5], height: [1.5, 2.2], angle: [-50, 30], fov: 52, lookHeight: 1.4 });
      let guard = 0, since = 0;
      await cap("t3a")(page, 270, async (i) => {
        const d = await G(page, () => { const g = window.__arenaGame, w = g.world, p = g.player; const e = w.combatants.find((c) => c.id !== p.id && c.hero !== "dummy");
          if (e) g.look(Math.atan2(-(e.pos.x - p.pos.x), -(e.pos.z - p.pos.z)), 0.05);
          const m = w.projectiles.filter((q) => q.tag === "V" && q.owner.id !== p.id).map((q) => Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z));
          return m.length ? Math.min(...m) : 99; });
        if (d < 9 && guard === 0) { guard = 1; since = i; await G(page, () => { const g = window.__arenaGame; g.hold("Mouse2", true); g.press("RMB"); }); }
        if (guard === 1 && i - since >= 14) { guard = 2; await G(page, () => window.__arenaGame.hold("Mouse2", false)); }
      });
      console.log("parry em quadro", since);
    });
  },

  // 3a2. Bastião: escudo ricocheteando em 3 alvos (treino)
  async t3a2() {
    await session({ hero: "bastiao", mode: "treino", mapa: "heliporto" }, async (page) => {
      await tp(page, -15, 11); await aim(page, "dummy0");
      await L.run(page, 20);
      await shot(page, { type: "orbit", target: "player", duration: 5, radius: [6.5, 7.5], height: [2.4, 3.2], angle: [-60, 20], fov: 58, lookHeight: 1.3 });
      await cap("t3a2")(page, 150, async (i) => {
        await aim(page, i < 40 ? "dummy0" : "dummy0");
        if (i === 12) await press(page, "Q");
      });
    });
  },

  // 3b. Estrondo: Mjölnir e raios (treino)
  async t3b() {
    await session({ hero: "estrondo", mode: "treino", mapa: "heliporto" }, async (page) => {
      await tp(page, 6, 11); await aim(page, "dummy1");
      await L.run(page, 20);
      await shot(page, { type: "orbit", target: "player", duration: 3, radius: [5, 6], height: [1.4, 2.4], angle: [-60, 10], fov: 54, lookHeight: 1.5 });
      await queue(page, { type: "chase", target: "player", duration: 3, radius: [5, 7], height: [2, 3], angle: [10, 40], fov: [58, 70] });
      await cap("t3b")(page, 180, async (i) => {
        await aim(page, "dummy1");
        if (i === 10) await press(page, "Q");
        if (i === 55) await press(page, "V");
        if (i === 95) await press(page, "E");
        if (i === 120) { await lmb(page, true); }
        if (i === 150) { await lmb(page, false); }
      });
    });
  },

  // 4a-d. Ultimates em câmera lenta (treino, Ultimate cheia)
  ...Object.fromEntries([["t4a", "armadura"], ["t4b", "tecelao"], ["t4c", "estrondo"], ["t4d", "bastiao"]].map(([name, hero]) => [name, async () => {
    await session({ hero, mode: "treino", mapa: "heliporto" }, async (page) => {
      await tp(page, 6, 12); await aim(page, "dummy1");
      await L.run(page, 20);
      await shot(page, { type: "dolly", target: "player", duration: 0.7, radius: [7, 3.2], height: 1.6, angle: 35, fov: 40, lookHeight: 1.4, ease: "inOut" });
      await queue(page, { type: "orbit", target: "player", duration: 5, radius: [4.2, 7.5], height: [1.5, 2.6], angle: [60, 175], fov: [54, 62], lookHeight: 1.4 });
      await cap(name)(page, 110, async (i) => {
        await aim(page, "dummy1");
        if (i === 20) await ult(page);
      });
    });
  }])),

  // 5a. Cruzamento Neon: duelo
  async t5a() {
    await session({ hero: "armadura", mode: "duelo", difficulty: "dificil", mapa: "neon" }, async (page) => {
      await shot(page, { type: "orbit", target: { hero: "armadura" }, duration: 3, radius: [5.5, 7], height: [2, 3.2], angle: [-30, 60], fov: 58 });
      await queue(page, { type: "track", target: { hero: "armadura" }, duration: 3, side: 6, height: [1.8, 2.6], fov: 55 }, { type: "orbit", target: { hero: "tecelao" }, duration: 4, radius: [5.5, 7], height: [2, 3.4], angle: [90, 220], fov: 58 });
      await cap("t5a")(page, 210, async (i) => {
        await G(page, () => { const g = window.__arenaGame, p = g.player; const e = g.world.combatants.find((c) => c.id !== p.id); if (e) g.look(Math.atan2(-(e.pos.x - p.pos.x), -(e.pos.z - p.pos.z)), Math.atan2(e.pos.y + 1 - p.pos.y - 1.2, Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z))); const k = window.__arenaGame; k.lmb(true); });
        if (i % 90 === 40) await press(page, "Q");
        if (i % 120 === 70) await press(page, "E");
      });
    });
  },

  // 5b. Ponte Bifrost: duelo
  async t5b() {
    await session({ hero: "estrondo", mode: "duelo", difficulty: "dificil", mapa: "bifrost" }, async (page) => {
      await shot(page, { type: "orbit", target: "player", duration: 3, radius: [5.5, 5], height: [1.8, 2.6], angle: [-40, 50], fov: 56 });
      await queue(page, { type: "dolly", target: "player", duration: 2, radius: [8, 4], height: 2, angle: [140], fov: 36 }, { type: "track", target: "player", duration: 4, side: 6, height: [1.6, 2.8], fov: 55 });
      await cap("t5b")(page, 210, async (i) => {
        await G(page, () => { const g = window.__arenaGame, p = g.player; const e = g.world.combatants.find((c) => c.id !== p.id); if (e) g.look(Math.atan2(-(e.pos.x - p.pos.x), -(e.pos.z - p.pos.z)), Math.atan2(e.pos.y + 1 - p.pos.y - 1.2, Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z))); g.lmb(true); });
        if (i % 100 === 30) await press(page, "Q");
        if (i % 100 === 70) await press(page, "V");
      });
    });
  },

  // 5c. Horda: chefe sombrio
  async t5c() {
    await session({ hero: "armadura", mode: "horda", difficulty: "medio", mapa: "neon" }, async (page) => {
      await G(page, () => window.__arenaGame.wave(5));
      await L.run(page, 60);
      await G(page, () => window.__arenaGame.fillUlt());
      const boss = await G(page, () => { const b = window.__arenaGame.world.combatants.find((c) => c.boss); return b && [b.hero, b.pos.x, b.pos.z]; });
      console.log("chefe:", JSON.stringify(boss));
      await shot(page, { type: "dolly", target: "boss", duration: 2, radius: [14, 6], height: [2.5, 2.2], angle: 160, fov: 34, lookHeight: 1.8 });
      await queue(page, { type: "orbit", target: "boss", duration: 5, radius: [9, 11], height: [2, 4], angle: [150, 300], fov: 55, lookHeight: 1.8 });
      await cap("t5c")(page, 100, async (i) => {
        await G(page, () => { const g = window.__arenaGame, p = g.player; const e = g.world.combatants.find((c) => c.boss && c.alive) || g.world.combatants.find((c) => c.cls && c.alive); if (e) g.look(Math.atan2(-(e.pos.x - p.pos.x), -(e.pos.z - p.pos.z)), Math.atan2(e.pos.y + 1 - p.pos.y - 1.2, Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z))); g.lmb(true); });
        if (i === 60) await press(page, "V");
      });
    });
  },

  // 6. Pódio de vitória (Caos: 4 heróis diferentes) com selo MVP
  async t6() {
    await session({ hero: "armadura", mode: "caos", difficulty: "medio", mapa: "neon" }, async (page) => {
      await L.run(page, 120);
      await cap("t6")(page, 240, async (i) => {
        if (i === 0) await G(page, () => window.__arenaGame.finish("win"));
        if (i === 86) {
          const cz = await G(page, () => window.__arenaGame.match.map.radius * 0.5);
          await shot(page, { type: "crane", from: { x: -2.2, y: 1.0, z: cz + 8.4 }, to: { x: 0.8, y: 1.7, z: cz + 7.4 }, lookFrom: { x: -0.6, y: 1.5, z: cz }, lookTo: { x: 0, y: 1.9, z: cz }, duration: 4, fov: [42, 36], ease: "inOut" });
          await queue(page, { type: "orbit", target: { x: 0, y: 0, z: cz }, duration: 3, radius: [7.4, 6.6], height: [1.7, 2.4], angle: [-10, 18], fov: 38, lookHeight: 1.9 });
        }
      });
    });
  },
};

(async () => {
  const name = process.argv[2];
  if (!SCENES[name]) { console.log("cenas:", Object.keys(SCENES).join(" ")); process.exit(1); }
  await SCENES[name]();
})();
