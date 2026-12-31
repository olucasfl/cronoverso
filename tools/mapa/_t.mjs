import { fruzerTerrain } from "../../lib/arena/core/mapas/fruzer.ts";
import { NavGrid } from "../../lib/arena/core/nav.ts";
import { FRUZER } from "../../lib/arena/core/mapas/fruzer.data.ts";
let t0 = performance.now(); const t = fruzerTerrain(); console.log("decode", (performance.now() - t0).toFixed(0), "ms", t.boxes.length);
t0 = performance.now(); const b = FRUZER.bounds; const nav = new NavGrid(t, [], 60, 0.45, 1, b); console.log("nav build", (performance.now() - t0).toFixed(0), "ms", nav.n);
t0 = performance.now(); for (let i = 0; i < 20; i++) nav.flow([{ x: -6 + i, z: 40 }]); console.log("flow", ((performance.now() - t0) / 20).toFixed(2), "ms");
