import * as THREE from "three";
import { HITSTOP_MS } from "../core/constants.ts";
import { contarParticulas } from "../vfxBudget.ts";
import type { FxEvent } from "../core/kit";
import type { HeroVisual, VisualCtx } from "../render/visual";
import type { OptimusState } from "./optimus.ts";

/**
 * Camada visual do Optimus Prime: a transformação em caminhão (clipes do próprio modelo, com posição dos painéis e rodas),
 * a arma na mão (canhão ou machado) e os efeitos: clarão do cano, faíscas, anéis de choque, poeira do atropelo.
 * O corpo (andar, atirar, golpes) vem dos clipes `optimus/*`, escolhidos em `render/locoBrain.ts`. Tudo em pools.
 */
const SPARKS = 56, RINGS = 8;
const CYAN = new THREE.Color(0x58d8ff), WHITE = new THREE.Color(0xffffff), ORANGE = new THREE.Color(0xffb13a), RED = new THREE.Color(0xff4a3a), DUST = new THREE.Color(0xb8b09c);

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Duração dos clipes de transformação do GLB (s). */
const TRANSFORM_DUR = 1.0;

export function createOptimusVisualImpl(ctx: VisualCtx): HeroVisual {
  const { inst, fxRoot } = ctx;
  const tex = glowTexture();
  const gun = inst.model.getObjectByName("optimus_gun"), axe = inst.model.getObjectByName("optimus_axe");
  let vt = 0, freeze = 0, backUntil = -1, pendingOff = false, castT = -1;

  // ---- faíscas (sprites) ----
  const sparks: THREE.Sprite[] = [];
  const sv = new Float32Array(SPARKS * 3), slife = new Float32Array(SPARKS), smax = new Float32Array(SPARKS), ssize = new Float32Array(SPARKS), sgrav = new Float32Array(SPARKS), sgrow = new Float32Array(SPARKS);
  for (let i = 0; i < SPARKS; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: CYAN, depthWrite: false, transparent: true, toneMapped: false }));
    sp.visible = false; sp.frustumCulled = false; fxRoot.add(sp); sparks.push(sp);
  }
  let cursor = 0;
  function spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color, grav = 9, grow = 0) {
    const i = cursor; cursor = (cursor + 1) % SPARKS;
    const sp = sparks[i]; sp.position.set(x, y, z); sp.visible = true; (sp.material as THREE.SpriteMaterial).color.copy(color);
    sv[i * 3] = vx; sv[i * 3 + 1] = vy; sv[i * 3 + 2] = vz; slife[i] = life; smax[i] = life; ssize[i] = size; sgrav[i] = grav; sgrow[i] = grow; sp.scale.setScalar(size);
  }
  function burst(x: number, y: number, z: number, n: number, speed: number, color = CYAN) {
    n = contarParticulas(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + i * 0.7, up = 0.3 + ((i * 37) % 10) / 10;
      spark(x, y, z, Math.cos(a) * speed * (0.5 + ((i * 13) % 10) / 14), up * speed * 0.7, Math.sin(a) * speed * (0.5 + ((i * 7) % 10) / 14), 0.3 + ((i * 11) % 5) * 0.05, 0.28, i % 2 ? ORANGE : color);
    }
    spark(x, y, z, 0, 0, 0, 0.16, 1.4, WHITE, 0, 2.4);
  }

  // ---- anéis de choque no chão ----
  const geoRing = new THREE.RingGeometry(0.72, 1, 56).rotateX(-Math.PI / 2);
  const rings: THREE.Mesh[] = [], rt = new Float32Array(RINGS), rdur = new Float32Array(RINGS), rr1 = new Float32Array(RINGS), rop = new Float32Array(RINGS);
  for (let i = 0; i < RINGS; i++) {
    const m = new THREE.Mesh(geoRing, new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.visible = false; m.frustumCulled = false; fxRoot.add(m); rings.push(m);
  }
  let ringCursor = 0;
  function ring(x: number, y: number, z: number, r1: number, dur: number, color: THREE.Color, op = 0.7) {
    const i = ringCursor; ringCursor = (ringCursor + 1) % RINGS;
    const m = rings[i]; m.visible = true; m.position.set(x, y + 0.08, z); m.scale.set(0.3, 1, 0.3); (m.material as THREE.MeshBasicMaterial).color.copy(color);
    rt[i] = 0; rdur[i] = dur; rr1[i] = r1; rop[i] = op;
  }

  // ---- clarão do cano / carga do canhão ----
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: CYAN, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 }));
  flash.visible = false; flash.frustumCulled = false; fxRoot.add(flash);
  let flashT = 0, flashDur = 0.08, flashSize = 0.9;
  const muzzle = new THREE.Vector3();
  const wristPos = (self: { pos: { x: number; y: number; z: number } }) => {
    const b = inst.rig.handR; if (b) b.getWorldPosition(muzzle); else muzzle.set(self.pos.x, self.pos.y + 1.3, self.pos.z);
    return muzzle;
  };

  function play(name: string, speed: number) { if (inst.layer.has(name)) inst.layer.play(name, { speed, from: 0, fade: 0.04 }); }

  function handle(self: Parameters<HeroVisual["update"]>[0], e: FxEvent, t: number) {
    const d = e.data, sc = self.scale ?? 1;
    const at = d.at as { x: number; y: number; z: number } | undefined;
    switch (e.kind) {
      case "optimus_shot": { const p = wristPos(self); flashT = flashDur = 0.07; flashSize = 1.0; flash.position.copy(p); burst(p.x, p.y, p.z, 2, 2.5); break; }
      case "optimus_shot_hit": if (at) burst(at.x, at.y, at.z, 5, 4); break;
      case "optimus_cannon_start": castT = t; break;
      case "optimus_cannon": { const p = wristPos(self); flashT = flashDur = 0.16; flashSize = 2.4; flash.position.copy(p); burst(p.x, p.y, p.z, 10, 6); castT = -1; break; }
      case "optimus_cannon_hit": if (at) { burst(at.x, at.y, at.z, 16, 8, ORANGE); if ((d.radius as number) > 0) ring(at.x, at.y - 0.4, at.z, d.radius as number, 0.35, ORANGE); } break;
      case "optimus_axe_hit": if (at && (d.n as number) > 0) burst(at.x, at.y + 1, at.z, 8, 6, ORANGE); break;
      case "optimus_slam": if (at) { ring(at.x, at.y, at.z, d.radius as number, 0.5, ORANGE, 0.8); ring(at.x, at.y, at.z, (d.radius as number) * 0.6, 0.35, WHITE, 0.6); burst(at.x, at.y + 0.2, at.z, 22, 9, ORANGE); freeze = Math.max(freeze, HITSTOP_MS * 1.5 / 1000); } break;
      case "optimus_ram": { play("transform_to_alt", TRANSFORM_DUR / (d.wind as number)); backUntil = -1; burst(self.pos.x, self.pos.y + 0.5, self.pos.z, 8, 4, DUST); break; }
      case "optimus_ult": { play("transform_to_alt", TRANSFORM_DUR / (d.wind as number)); backUntil = -1; ring(self.pos.x, self.pos.y, self.pos.z, 6 * sc, 0.6, RED, 0.7); burst(self.pos.x, self.pos.y + 1, self.pos.z, 16, 7, RED); break; }
      case "optimus_truck_off": pendingOff = true; break;
      case "optimus_untransform": { pendingOff = false; play("transform_to_main", TRANSFORM_DUR / 0.5); backUntil = t + 0.55; break; }
      case "optimus_ram_hit": if (at) burst(at.x, at.y, at.z, 9, 7, ORANGE); break;
      case "optimus_wall": if (at) { burst(at.x, at.y + 0.6, at.z, 14, 7, ORANGE); ring(at.x, self.pos.y, at.z, 3, 0.4, DUST, 0.6); } break;
      case "optimus_dodge": burst(self.pos.x, self.pos.y + 0.3, self.pos.z, 5, 3, DUST); break;
      case "hitstop": freeze = Math.max(freeze, ((d.ms as number) || HITSTOP_MS) / 1000); break;
    }
  }

  const _v = new THREE.Vector3();
  function update(self: Parameters<HeroVisual["update"]>[0], events: FxEvent[], dt: number, t: number) {
    for (const e of events) if (e.owner === self.id) handle(self, e, t);
    if (freeze > 0) { freeze = Math.max(0, freeze - dt); dt = 0; }
    vt += dt;
    const s = self.kit as unknown as OptimusState;
    // quem saiu da forma de caminhão sem o evento (atordoado, morto) volta ao robô
    if (pendingOff || (!self.alive && inst.layer.playing)) { inst.layer.stop(0.12); pendingOff = false; }
    if (backUntil > 0 && t >= backUntil) { inst.layer.stop(0.12); backUntil = -1; }

    // arma na mão: só uma por vez; nenhuma durante a transformação e na forma de caminhão
    const tf = !!inst.layer.playing?.startsWith("transform_") || s.truck;
    if (gun) gun.visible = !tf && s.weapon === "gun";
    if (axe) axe.visible = !tf && s.weapon === "axe";

    // canhão carregando: o brilho cresce na boca do cano
    if (castT >= 0 && self.alive) {
      const k = Math.min(1, (t - castT) / 0.5), p = wristPos(self);
      flash.visible = true; flash.position.copy(p); flash.scale.setScalar(0.3 + k * 1.6); (flash.material as THREE.SpriteMaterial).opacity = 0.35 + 0.5 * k;
      if (t - castT > 1) castT = -1;
    } else if (flashT > 0) {
      flashT = Math.max(0, flashT - dt);
      flash.visible = flashT > 0; flash.scale.setScalar(flashSize * (0.6 + 0.4 * flashT / flashDur)); (flash.material as THREE.SpriteMaterial).opacity = flashT / flashDur;
    } else flash.visible = false;

    // poeira e faíscas atrás do caminhão em velocidade
    if (s.truck && self.grounded && self.alive) {
      const sp = Math.hypot(self.vel.x, self.vel.z);
      if (sp > 8 && vt - Math.floor(vt / 0.06) * 0.06 < dt + 1e-4) {
        _v.set(self.vel.x, 0, self.vel.z).normalize().multiplyScalar(-1.6);
        spark(self.pos.x + _v.x, self.pos.y + 0.15, self.pos.z + _v.z, -self.vel.x * 0.05, 1.2, -self.vel.z * 0.05, 0.5, 0.7, DUST, -0.4, 1.4);
      }
    }

    for (let i = 0; i < SPARKS; i++) {
      const sp = sparks[i]; if (!sp.visible) continue;
      slife[i] -= dt;
      if (slife[i] <= 0) { sp.visible = false; continue; }
      const f = slife[i] / smax[i];
      sv[i * 3 + 1] -= sgrav[i] * dt;
      sp.position.x += sv[i * 3] * dt; sp.position.y += sv[i * 3 + 1] * dt; sp.position.z += sv[i * 3 + 2] * dt;
      sp.scale.setScalar(ssize[i] * (f * 0.8 + 0.2) + sgrow[i] * (1 - f));
      (sp.material as THREE.SpriteMaterial).opacity = Math.min(0.9, f * 1.6);
    }
    for (let i = 0; i < RINGS; i++) {
      const m = rings[i]; if (!m.visible) continue;
      rt[i] += dt;
      const k = rt[i] / rdur[i];
      if (k >= 1) { m.visible = false; continue; }
      const r = 0.3 + (rr1[i] - 0.3) * (1 - (1 - k) * (1 - k));
      m.scale.set(r, 1, r);
      (m.material as THREE.MeshBasicMaterial).opacity = rop[i] * Math.pow(1 - k, 1.2);
    }
  }

  return {
    update,
    dispose() {
      for (const sp of sparks) { fxRoot.remove(sp); (sp.material as THREE.Material).dispose(); }
      for (const m of rings) { fxRoot.remove(m); (m.material as THREE.Material).dispose(); }
      fxRoot.remove(flash); (flash.material as THREE.Material).dispose();
      geoRing.dispose(); tex.dispose();
    },
  };
}
