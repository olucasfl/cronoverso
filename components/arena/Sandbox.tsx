"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { emptyInput, type Combatant, type Input } from "@/lib/arena/core/kit";
import { clamp, flat, v, yawDir } from "@/lib/arena/core/math";
import { SimWorld, makeCombatant } from "@/lib/arena/core/world";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { KITS, VISUALS } from "@/lib/arena/kits";
import { instantiateHero } from "@/lib/arena/render/AssetPipeline";
import { HeroPoser, type PoseSpec } from "@/lib/arena/render/Rig";
import { buildStage } from "@/lib/arena/render/StageScene";
import type { HeroVisual, VisualPose } from "@/lib/arena/render/visual";
import "./arena.css";

/** Pose padrão de andar/parar (braços soltos). Cada herói pode trocar por uma própria em `HeroVisual.pose`. */
function locoPose(c: Combatant, t: number): VisualPose {
  const sp = Math.hypot(c.vel.x, c.vel.z);
  const k = clamp(sp / 7, 0, 1);
  if (!c.grounded) return { thighL: [0.08, -1, 0.3], calfL: [0.05, -0.8, -0.5], thighR: [-0.08, -1, 0.1], calfR: [-0.05, -0.9, -0.4], upperArmL: [0.4, -0.85, 0.2], foreArmL: [0.2, -0.6, 0.7], upperArmR: [-0.4, -0.85, 0.2], foreArmR: [-0.2, -0.6, 0.7] };
  const s = Math.sin(t * (4 + sp * 0.9)) * k;
  const a = s * 0.7, b = -s * 0.7;
  const bend = (x: number) => Math.max(0, -x) * 0.9;
  return {
    thighL: [0.08, -Math.cos(a), Math.sin(a)], calfL: [0.05, -Math.cos(a - bend(a)), Math.sin(a - bend(a))],
    thighR: [-0.08, -Math.cos(b), Math.sin(b)], calfR: [-0.05, -Math.cos(b - bend(b)), Math.sin(b - bend(b))],
    upperArmL: [0.26, -0.95, -b * 0.5], foreArmL: [0.14, -0.62, 0.78 - b * 0.3],
    upperArmR: [-0.26, -0.95, -a * 0.5], foreArmR: [-0.14, -0.62, 0.78 - a * 0.3],
  };
}

const KEYS: Record<string, AbilityKey> = { KeyQ: "Q", KeyE: "E", ShiftLeft: "SHIFT", ShiftRight: "SHIFT", KeyV: "V", KeyR: "R" };

/** Campo de testes: um herói jogável com bonecos de treino. Serve para ver e depurar cada herói isolado (e para os prints). */
export default function Sandbox() {
  const host = useRef<HTMLDivElement>(null);
  const hud = useRef<HTMLPreElement>(null);
  const [hero, setHero] = useState<HeroId>(() => {
    const h = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("hero") : null;
    return (HERO_ORDER as string[]).includes(h ?? "") ? (h as HeroId) : "armadura";
  });

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "ar-canvas";
    el.appendChild(renderer.domElement);

    const stage = buildStage(renderer, 30);
    stage.title.visible = false;
    const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
    const fxRoot = new THREE.Group();
    stage.scene.add(fxRoot);
    const nc = document.createElement("canvas"); nc.width = nc.height = 64;
    const nx = nc.getContext("2d")!; const id = nx.createImageData(64, 64);
    for (let i = 0; i < id.data.length; i += 4) { const r = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = r; id.data[i + 3] = 255; }
    nx.putImageData(id, 0, 0);
    const noise = new THREE.CanvasTexture(nc); noise.wrapS = noise.wrapT = THREE.RepeatWrapping;

    const world = new SimWorld(7);
    const player = world.add(makeCombatant("player", hero, "a", HEROES[hero].hp, v(0, 0, 8), "player"), KITS[hero]);
    const dummies: Combatant[] = [v(0, 0, -6), v(-5, 0, -9), v(5, 0, -9), v(10, 0, -4)].map((p, i) => world.add(makeCombatant(`d${i}`, "dummy", "b", 600, p)));
    const dummyMeshes = dummies.map((d) => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(d.radius, d.height - d.radius * 2, 6, 12), new THREE.MeshStandardMaterial({ color: 0xc23a3a, roughness: 0.6 }));
      m.castShadow = true; stage.scene.add(m); return m;
    });

    const input: Input = emptyInput();
    let yaw = 0, pitch = -0.12;
    const down = new Set<string>();
    const pressedQ: Partial<Record<AbilityKey, boolean>> = {};
    let lmbDown = false, lmbPressed = false, jumpPressed = false, doubleJump = false, lastJump = -9;
    const onKey = (e: KeyboardEvent, d: boolean) => {
      if (e.repeat) return;
      if (d) down.add(e.code); else down.delete(e.code);
      const k = KEYS[e.code];
      if (k && d) pressedQ[k] = true;
      if (e.code === "Space" && d) { jumpPressed = true; const n = performance.now(); if (n - lastJump < 280) doubleJump = true; lastJump = n; }
      if (e.code === "Space") e.preventDefault();
    };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    const md = (e: MouseEvent) => { if (e.button === 0) { lmbDown = true; lmbPressed = true; } if (document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock?.(); };
    const mu = (e: MouseEvent) => { if (e.button === 0) lmbDown = false; };
    const mm = (e: MouseEvent) => { if (document.pointerLockElement === renderer.domElement) { yaw -= e.movementX * 0.0025; pitch = clamp(pitch - e.movementY * 0.0025, -1.1, 1.1); } };
    renderer.domElement.addEventListener("mousedown", md); window.addEventListener("mouseup", mu); window.addEventListener("mousemove", mm);

    // Interface para automação (prints e testes no navegador).
    const script: { at: number; fn: () => void }[] = [];
    const api = {
      world, player,
      press: (k: AbilityKey) => { pressedQ[k] = true; },
      hold: (k: string, on: boolean) => { if (on) down.add(k); else down.delete(k); },
      lmb: (on: boolean) => { if (on && !lmbDown) lmbPressed = true; lmbDown = on; },
      jump: (double = false) => { jumpPressed = true; if (double) doubleJump = true; },
      look: (y: number, p: number) => { yaw = y; pitch = p; },
      fillUlt: () => { player.ult = 100; },
      resetCd: () => { for (const k of Object.keys(player.cd) as AbilityKey[]) player.cd[k] = 0; },
      at: (seconds: number, fn: () => void) => { script.push({ at: world.time + seconds, fn }); },
      state: () => ({ t: world.time, hp: player.hp, ult: player.ult, pos: { ...player.pos }, vel: { ...player.vel }, cd: { ...player.cd }, status: Object.keys(player.status).filter((s) => world.hasStatus(player, s)), dummies: dummies.map((d) => Math.round(d.hp)), log: world.damageLog.slice(-8) }),
    };
    (window as unknown as { __arena: typeof api }).__arena = api;

    let visual: HeroVisual | null = null;
    let poser: HeroPoser | null = null;
    let inst: Awaited<ReturnType<typeof instantiateHero>> | null = null;
    let alive = true;
    instantiateHero(hero, renderer.capabilities.getMaxAnisotropy()).then((i) => {
      if (!alive) { i.dispose(); return; }
      inst = i; stage.scene.add(i.pivot); poser = new HeroPoser(i);
      i.pivot.rotation.order = "YXZ";
      visual = VISUALS[hero]({ inst: i, fxRoot, camera, world, noise });
    });

    const fit = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();

    let raf = 0, last = performance.now(), acc = 0, t = 0, frames = 0, fpsT = 0, fps = 0, fov = 65;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; acc += dt;
      while (acc >= world.dt) {
        acc -= world.dt;
        for (let i = script.length - 1; i >= 0; i--) if (script[i].at <= world.time) { script[i].fn(); script.splice(i, 1); }
        const fwd = flat(yawDir(yaw)); const right = { x: -fwd.z, y: 0, z: fwd.x };
        const f = (down.has("KeyW") ? 1 : 0) - (down.has("KeyS") ? 1 : 0), r = (down.has("KeyD") ? 1 : 0) - (down.has("KeyA") ? 1 : 0);
        const m = Math.hypot(f, r) || 1;
        input.move.x = (fwd.x * f + right.x * r) / m * (f || r ? 1 : 0); input.move.z = (fwd.z * f + right.z * r) / m * (f || r ? 1 : 0);
        const cp = Math.cos(pitch);
        input.aim = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
        input.jump = down.has("Space"); input.jumpPressed = jumpPressed; input.doubleJump = doubleJump;
        input.lmb = lmbDown; input.lmbPressed = lmbPressed;
        input.pressed = { ...pressedQ }; input.held = { Q: down.has("KeyQ"), E: down.has("KeyE"), SHIFT: down.has("ShiftLeft") || down.has("ShiftRight"), V: down.has("KeyV"), R: down.has("KeyR") };
        jumpPressed = false; doubleJump = false; lmbPressed = false; for (const k of Object.keys(pressedQ)) delete pressedQ[k as AbilityKey];
        world.setInput("player", { ...input, move: { ...input.move }, aim: { ...input.aim }, pressed: { ...input.pressed }, held: { ...input.held } });
        world.step();
        for (const d of dummies) if (!d.alive && world.time % 3 < world.dt) { d.alive = true; d.hp = d.maxHp; }
      }
      const events = world.drainEvents();

      // câmera por cima do ombro
      const kfov = KITS[hero].fov?.(player) ?? 65;
      fov += (kfov - fov) * (1 - Math.exp(-8 * dt));
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      const fwdA = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
      const fl = flat(yawDir(yaw)); const rt = { x: -fl.z, z: fl.x };
      const head = { x: player.pos.x, y: player.pos.y + 1.6, z: player.pos.z };
      camera.position.set(head.x - fwdA.x * 4.4 + rt.x * 0.8, Math.max(0.4, head.y - fwdA.y * 4.4 + 0.2), head.z - fwdA.z * 4.4 + rt.z * 0.8);
      camera.lookAt(head.x + fwdA.x * 14 + rt.x * 0.8, head.y + fwdA.y * 14, head.z + fwdA.z * 14 + rt.z * 0.8);

      if (inst && poser && visual) {
        inst.pivot.position.set(player.pos.x, player.pos.y, player.pos.z);
        const p = visual.pose?.(player, t, dt) ?? null;
        const base = p ?? locoPose(player, t);
        const { pitch: pp = 0, roll = 0, spin = 0, flip = 0, ...spec } = base;
        inst.pivot.rotation.set(pp + flip, player.yaw + Math.PI + spin, roll);
        poser.pose(spec as PoseSpec, dt, Math.sin(t * 1.7));
        visual.update(player, events, dt, t);
      }
      dummies.forEach((d, i) => { const m = dummyMeshes[i]; m.visible = d.alive; m.position.set(d.pos.x, d.pos.y + d.height / 2, d.pos.z); (m.material as THREE.MeshStandardMaterial).emissive.setScalar(clamp(1 - d.hp / d.maxHp, 0, 1) * 0.0); });
      stage.update(dt, t);
      renderer.render(stage.scene, camera);
      frames++; fpsT += dt;
      if (fpsT >= 0.5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
      if (hud.current) {
        const hd = KITS[hero].hud?.(player);
        hud.current.textContent = `${HEROES[hero].nome}  ${fps} FPS\nHP ${Math.round(player.hp)}/${player.maxHp}  ULT ${Math.round(player.ult)}\n` +
          (["Q", "E", "SHIFT", "V", "R"] as AbilityKey[]).map((k) => `${k} ${player.cd[k].toFixed(1)}`).join("  ") + "\n" +
          (hd?.resources.map((x) => `${x.label} ${x.value.toFixed(1)}/${x.max}`).join("  ") ?? "") + "\n" +
          `bonecos ${dummies.map((d) => Math.round(d.hp)).join(" ")}`;
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      alive = false; cancelAnimationFrame(raf); ro.disconnect();
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku);
      renderer.domElement.removeEventListener("mousedown", md); window.removeEventListener("mouseup", mu); window.removeEventListener("mousemove", mm);
      visual?.dispose(); inst?.dispose(); stage.dispose(); renderer.dispose(); renderer.domElement.remove();
      delete (window as unknown as { __arena?: unknown }).__arena;
    };
  }, [hero]);

  return (
    <main className="ar-root" style={{ ["--cor" as string]: HEROES[hero].cor }}>
      <div className="ar-stage" ref={host} />
      <pre ref={hud} className="ar-sbx-hud" aria-live="off" />
      <div className="ar-sbx-pick">
        {HERO_ORDER.map((h) => <button key={h} type="button" aria-pressed={h === hero} onClick={() => setHero(h)}>{HEROES[h].nome}</button>)}
        <span>WASD, Espaço, mouse (clique para travar), Q E Shift V R</span>
      </div>
    </main>
  );
}
