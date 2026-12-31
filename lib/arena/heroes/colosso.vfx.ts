import * as THREE from "three";
import { HITSTOP_MS } from "../core/constants.ts";
import { contarParticulas } from "../vfxBudget.ts";
import type { Combatant, FxEvent } from "../core/kit";
import type { HeroVisual, VisualCtx, VisualPose } from "../render/visual";
import type { ColossoState } from "./colosso.ts";

/**
 * Camada visual do Hulk: guarda cruzada procedural (não existe clipe), círculo de aviso do Salto Esmagador, poeira, anéis de
 * choque no chão, faíscas verdes e o brilho da Fúria. Tudo em pools, nada é alocado por quadro. O corpo (golpes, corrida,
 * agarrão) vem dos clipes `colosso/*`, escolhidos em `render/locoBrain.ts`.
 *
 * Hitstop: como nos outros heróis, a simulação segue e este visual congela o próprio relógio por `ms`.
 */

type V3 = [number, number, number];
// guarda cruzada: os dois antebraços sobem em X diante do peito (+x esquerda, +y cima, +z frente)
const GUARD_UAL: V3 = [0.55, -0.55, 0.62], GUARD_FAL: V3 = [-0.62, 0.55, 0.56];
const GUARD_UAR: V3 = [-0.55, -0.55, 0.62], GUARD_FAR: V3 = [0.62, 0.55, 0.56];
const set3 = (o: V3, a: V3) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; };

const SPARKS = 64, RINGS = 12, WARNS = 2, DUST = 40;
const GREEN = new THREE.Color(0x4cff62), LIME = new THREE.Color(0xc4ff3a), BONE = new THREE.Color(0xd6c9a6), DARK = new THREE.Color(0x7a6a4a), WHITE = new THREE.Color(0xf4fff0), PURPLE = new THREE.Color(0x9a4dff);

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createColossoVisualImpl(ctx: VisualCtx): HeroVisual {
  const { inst, fxRoot } = ctx;
  const tex = glowTexture();
  let vt = 0, freeze = 0, guardW = 0, rageW = 0, shakeSkin = 0;

  const out: VisualPose & { upperArmL: V3; foreArmL: V3; upperArmR: V3; foreArmR: V3 } = { upperArmL: [0, 0, 0], foreArmL: [0, 0, 0], upperArmR: [0, 0, 0], foreArmR: [0, 0, 0], arms: 0 };
  let last: VisualPose | null = null;

  // ---- faíscas e poeira (sprites) ----
  const sparks: THREE.Sprite[] = [];
  const sv = new Float32Array(SPARKS * 3), slife = new Float32Array(SPARKS), smax = new Float32Array(SPARKS), ssize = new Float32Array(SPARKS), sgrav = new Float32Array(SPARKS), sgrow = new Float32Array(SPARKS);
  for (let i = 0; i < SPARKS + DUST; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, color: GREEN, depthWrite: false, transparent: true, toneMapped: false });
    const sp = new THREE.Sprite(mat); sp.visible = false; sp.frustumCulled = false; fxRoot.add(sp); sparks.push(sp);
  }
  let sparkCursor = 0, dustCursor = 0;
  function spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color, grav = 9, grow = 0) {
    const i = sparkCursor; sparkCursor = (sparkCursor + 1) % SPARKS; put(i, x, y, z, vx, vy, vz, life, size, color, grav, grow);
  }
  /** Poeira: pool próprio (para um tremor não apagar as faíscas), sobe devagar e cresce. */
  function dust(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color) {
    const i = SPARKS + dustCursor; dustCursor = (dustCursor + 1) % DUST; put(i, x, y, z, vx, vy, vz, life, size, color, -0.4, size * 2.2);
  }
  function put(i: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color, grav: number, grow: number) {
    const sp = sparks[i]; sp.position.set(x, y, z); sp.visible = true; (sp.material as THREE.SpriteMaterial).color.copy(color);
    sv[i * 3] = vx; sv[i * 3 + 1] = vy; sv[i * 3 + 2] = vz; slife[i] = life; smax[i] = life; ssize[i] = size; sgrav[i] = grav; sgrow[i] = grow;
    sp.scale.setScalar(size);
  }
  function burst(x: number, y: number, z: number, n: number, speed: number, color = GREEN) {
    n = contarParticulas(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + i * 0.7, up = 0.3 + ((i * 37) % 10) / 10;
      spark(x, y, z, Math.cos(a) * speed * (0.5 + ((i * 13) % 10) / 14), up * speed * 0.7, Math.sin(a) * speed * (0.5 + ((i * 7) % 10) / 14), 0.35 + ((i * 11) % 5) * 0.05, 0.3, i % 2 ? LIME : color);
    }
    spark(x, y, z, 0, 0, 0, 0.18, 1.5, WHITE, 0, 2.6);
  }
  /** Anel de poeira rente ao chão: o que faz o salto e a pisada "pesarem". */
  function dustRing(x: number, y: number, z: number, radius: number, n: number) {
    n = contarParticulas(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (i % 3) * 0.2, r = radius * (0.25 + ((i * 7) % 5) / 12);
      dust(x + Math.cos(a) * r * 0.3, y + 0.2, z + Math.sin(a) * r * 0.3, Math.cos(a) * radius * 1.7, 0.7 + ((i * 3) % 4) * 0.25, Math.sin(a) * radius * 1.7, 0.65 + ((i * 5) % 4) * 0.1, 0.9 + ((i * 11) % 5) * 0.2, i % 2 ? BONE : DARK);
    }
  }

  // ---- anéis no chão (choques) e círculos de aviso ----
  const geoFull = new THREE.RingGeometry(0.72, 1, 72, 1, 0, Math.PI * 2);
  const geoCone = new THREE.RingGeometry(0.4, 1, 40, 1, -0.75, 1.5);
  const geoDisc = new THREE.CircleGeometry(1, 48);
  const rings: THREE.Mesh[] = [];
  const rage = new Float32Array(RINGS), rdur = new Float32Array(RINGS), rr0 = new Float32Array(RINGS), rr1 = new Float32Array(RINGS), rop = new Float32Array(RINGS);
  for (let i = 0; i < RINGS; i++) {
    const m = new THREE.Mesh(geoFull, new THREE.MeshBasicMaterial({ color: GREEN, depthWrite: false, transparent: true, side: THREE.DoubleSide, toneMapped: false }));
    m.rotation.order = "YXZ"; m.rotation.x = -Math.PI / 2; m.visible = false; m.frustumCulled = false; fxRoot.add(m); rings.push(m);
  }
  let ringCursor = 0;
  function ring(cone: boolean, color: THREE.Color, x: number, y: number, z: number, yaw: number, r0: number, r1: number, dur: number, op: number) {
    const i = ringCursor; ringCursor = (ringCursor + 1) % RINGS;
    const m = rings[i]; m.geometry = cone ? geoCone : geoFull; (m.material as THREE.MeshBasicMaterial).color.copy(color);
    m.position.set(x, y + 0.06, z); m.rotation.y = yaw + Math.PI / 2; m.visible = true;
    rage[i] = 0; rdur[i] = dur; rr0[i] = r0; rr1[i] = r1; rop[i] = op; m.scale.set(r0, r0, 1);
  }
  // aviso do Salto: disco que enche e anel de borda, até o impacto
  const warnDisc: THREE.Mesh[] = [], warnRim: THREE.Mesh[] = [];
  const wT = new Float32Array(WARNS), wDur = new Float32Array(WARNS);
  for (let i = 0; i < WARNS; i++) {
    const d = new THREE.Mesh(geoDisc, new THREE.MeshBasicMaterial({ color: LIME, depthWrite: false, transparent: true, opacity: 0.18, side: THREE.DoubleSide, toneMapped: false }));
    const r = new THREE.Mesh(geoFull, new THREE.MeshBasicMaterial({ color: LIME, depthWrite: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false }));
    for (const m of [d, r]) { m.rotation.x = -Math.PI / 2; m.visible = false; m.frustumCulled = false; fxRoot.add(m); }
    warnDisc.push(d); warnRim.push(r); wT[i] = -1;
  }
  let warnCursor = 0;
  const warnPos: { x: number; y: number; z: number; r: number }[] = [{ x: 0, y: 0, z: 0, r: 1 }, { x: 0, y: 0, z: 0, r: 1 }];
  function warn(x: number, y: number, z: number, r: number, dur: number) {
    const i = warnCursor; warnCursor = (warnCursor + 1) % WARNS;
    warnPos[i] = { x, y, z, r }; wT[i] = 0; wDur[i] = dur;
    for (const m of [warnDisc[i], warnRim[i]]) { m.position.set(x, y + 0.08, z); m.scale.set(r, r, 1); m.visible = true; }
  }

  // ---- brilho da Fúria: halo verde atrás do peito, só no modo Fúria Total ----
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: GREEN, depthWrite: false, transparent: true, opacity: 0, toneMapped: false, blending: THREE.AdditiveBlending }));
  aura.visible = false; aura.frustumCulled = false; fxRoot.add(aura);

  // ---- aura verde: casca de brilho colada ao corpo (mesma malha com pele, empurrada para fora, com borda luminosa), anéis no chão e fios de energia subindo ----
  const AURA_VERT = `
    #include <common>
    #include <skinning_pars_vertex>
    uniform float uShell;
    varying vec3 vN; varying vec3 vV; varying float vH;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      transformed += normalize(objectNormal) * uShell;
      vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
      vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz); vH = transformed.y;
      gl_Position = projectionMatrix * mv;
    }`;
  const AURA_FRAG = `
    uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
    varying vec3 vN; varying vec3 vV; varying float vH;
    void main() {
      float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
      float wave = 0.65 + 0.35 * sin(vH * 5.0 - uTime * 6.0);   // ondas de energia subindo pelo corpo
      float a = (0.12 + f * 1.05) * wave * uOpacity;
      gl_FragColor = vec4(uColor * (0.7 + f * 1.3), clamp(a, 0.0, 1.0));
    }`;
  const shells: THREE.SkinnedMesh[] = [];
  const shellUni = { uShell: { value: 0.045 }, uColor: { value: new THREE.Color(0x58ff6a) }, uOpacity: { value: 0 }, uTime: { value: 0 } };
  let shellMat: THREE.ShaderMaterial | null = null;
  function ensureShell() {
    if (shells.length || !inst.skinned.length) return;
    shellMat = new THREE.ShaderMaterial({ uniforms: shellUni, vertexShader: AURA_VERT, fragmentShader: AURA_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    for (const sm of inst.skinned) {
      if (!sm.parent) continue;
      const sh = new THREE.SkinnedMesh(sm.geometry, shellMat);
      sh.bind(sm.skeleton, sm.bindMatrix); sh.frustumCulled = false; sh.castShadow = false; sh.receiveShadow = false; sh.renderOrder = 5; sh.visible = false;
      sm.parent.add(sh); sh.position.copy(sm.position); sh.quaternion.copy(sm.quaternion); sh.scale.copy(sm.scale); shells.push(sh);
    }
  }
  // anéis no chão debaixo dos pés, em fase trocada: respiram o tempo todo enquanto a aura está acesa
  const auraRings = [0, 1].map(() => {
    const m = new THREE.Mesh(geoFull, new THREE.MeshBasicMaterial({ color: GREEN, depthWrite: false, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.frustumCulled = false; fxRoot.add(m); return m;
  });
  let wispT = 0;

  function pose(self: Combatant, t: number, dt: number): VisualPose | null {
    void t;
    if (freeze > 0) return last;
    const s = self.kit as unknown as ColossoState;
    guardW += ((s.guard ? 1 : 0) - guardW) * (1 - Math.exp(-18 * dt));
    if (guardW < 0.02) { last = null; return null; }
    // a guarda precisa dos braços procedurais por cima do clipe: sem clipe de guarda, é a única forma de cruzá-los
    set3(out.upperArmL, GUARD_UAL); set3(out.foreArmL, GUARD_FAL); set3(out.upperArmR, GUARD_UAR); set3(out.foreArmR, GUARD_FAR);
    out.arms = guardW; out.pitch = 0.1 * guardW;
    last = out;
    return out;
  }

  function handle(self: Combatant, e: FxEvent) {
    const d = e.data;
    const at = d.at as { x: number; y: number; z: number } | undefined;
    const y = self.pos.y;
    switch (e.kind) {
      case "hitstop": freeze = Math.max(freeze, ((d.ms as number) ?? HITSTOP_MS) / 1000); break;
      case "colosso_swing_hit": if (at) {
        const yaw = d.yaw as number, step = d.step as number, f = Math.min(1, ((d.n as number) ?? 0));
        const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
        if (f > 0) burst(at.x + dx * 2.4, at.y + 1.5, at.z + dz * 2.4, 6 + step * 3, 5 + step);
        ring(true, step === 2 ? LIME : GREEN, at.x, at.y, at.z, yaw, 0.6, d.range as number, 0.22, 0.5 + 0.1 * step);
      } break;
      case "colosso_finisher": if (at) {
        const r = d.radius as number;
        ring(false, LIME, at.x, y, at.z, 0, 0.5, r * 1.1, 0.45, 1); ring(false, GREEN, at.x, y + 0.02, at.z, 0, 0.3, r * 0.7, 0.35, 0.9);
        burst(at.x, y + 0.6, at.z, 22, 8); dustRing(at.x, y, at.z, r * 0.8, 14);
        shakeSkin = 1;
      } break;
      case "colosso_clap": {
        const yaw = d.yaw as number, r = d.range as number;
        ring(true, WHITE, self.pos.x, y + 1.1, self.pos.z, yaw, 0.8, r, 0.35, 0.95); ring(true, GREEN, self.pos.x, y + 0.2, self.pos.z, yaw, 0.6, r * 0.9, 0.5, 0.85);
        burst(self.pos.x - Math.sin(yaw) * 1.6, y + 1.5, self.pos.z - Math.cos(yaw) * 1.6, 14, 8, WHITE);
        break;
      }
      case "colosso_leap": {
        const tg = d.target as { x: number; y: number; z: number }, r = d.radius as number;
        warn(tg.x, tg.y, tg.z, r, (d.wind as number) + (d.T as number));
        dustRing(self.pos.x, y, self.pos.z, 2.2, 8);
        break;
      }
      case "colosso_leap_go": dustRing(self.pos.x, y, self.pos.z, 3, 12); burst(self.pos.x, y + 0.4, self.pos.z, 10, 6); break;
      case "colosso_slam": if (at) {
        const r = d.radius as number;
        // pancada pesada: três anéis, o maior passa da área de dano; poeira e faíscas em coluna
        ring(false, LIME, at.x, at.y, at.z, 0, 0.8, r * 1.25, 0.65, 1); ring(false, GREEN, at.x, at.y + 0.02, at.z, 0, 0.4, r * 0.9, 0.5, 0.95); ring(false, WHITE, at.x, at.y + 0.04, at.z, 0, 0.3, r * 0.5, 0.3, 0.85);
        burst(at.x, at.y + 0.6, at.z, 44, 13); dustRing(at.x, at.y, at.z, r * 1.05, 32);
        for (let i = 0; i < 8; i++) spark(at.x + Math.cos(i) * 0.6, at.y + 0.3, at.z + Math.sin(i) * 0.6, Math.cos(i * 2.1) * 2, 11 + (i % 3) * 2.5, Math.sin(i * 2.1) * 2, 0.7, 0.45, i % 2 ? LIME : WHITE, 14);
        spark(at.x, at.y + 0.5, at.z, 0, 0, 0, 0.3, 2.4, WHITE, 0, 5);
        shakeSkin = 1;
        for (let i = 0; i < WARNS; i++) if (wT[i] >= 0) { wT[i] = -1; warnDisc[i].visible = false; warnRim[i].visible = false; } // some o aviso no impacto
      } break;
      case "colosso_charge": dustRing(self.pos.x, y, self.pos.z, 2, 8); break;
      case "colosso_charge_hit": if (at) burst(at.x, at.y, at.z, 10, 7); break;
      case "colosso_wall": if (at) { burst(at.x, at.y + 1, at.z, 24, 9, WHITE); dustRing(at.x, y, at.z, 3, 14); ring(false, BONE, at.x, y, at.z, 0, 0.5, 4, 0.4, 0.9); shakeSkin = 1; } break;
      case "colosso_grab": burst(self.pos.x, y + 1.4, self.pos.z, 6, 4); break;
      case "colosso_throw": burst(self.pos.x, y + 1.6, self.pos.z, 12, 8, LIME); break;
      case "colosso_throw_land": if (at) { burst(at.x, at.y + 0.3, at.z, 12, 6); dustRing(at.x, at.y, at.z, 2.5, 10); } break;
      case "colosso_vslam": if (at) {
        const r = d.radius as number;
        ring(false, LIME, at.x, y, at.z, 0, 0.5, r, 0.45, 1); burst(at.x, y + 0.5, at.z, 20, 9); dustRing(at.x, y, at.z, r * 0.8, 16);
      } break;
      case "colosso_block": if (at) burst(at.x, at.y, at.z, 6, 4, WHITE); break;
      case "colosso_roar": {
        const r = d.radius as number;
        ring(false, LIME, self.pos.x, y, self.pos.z, 0, 0.8, r, 0.7, 1); ring(false, GREEN, self.pos.x, y + 0.02, self.pos.z, 0, 0.5, r * 0.7, 0.9, 0.9); ring(false, WHITE, self.pos.x, y + 1.4, self.pos.z, 0, 0.5, r * 0.5, 0.5, 0.7);
        burst(self.pos.x, y + 1.6, self.pos.z, 32, 10, LIME); dustRing(self.pos.x, y, self.pos.z, r * 0.6, 20);
        break;
      }
      case "hit": if (at) burst(at.x, at.y + 1, at.z, 5, 4); break;
      default: break;
    }
  }

  function update(self: Combatant, events: FxEvent[], dt: number, t: number) {
    void t;
    for (const e of events) if (e.owner === self.id) handle(self, e);
    if (freeze > 0) { freeze = Math.max(0, freeze - dt); dt = 0; }
    vt += dt;
    const s = self.kit as unknown as ColossoState;
    // aura da Fúria: com a barra cheia fica leve; na Fúria Total é a aura completa (casca de brilho, anéis no chão, fios subindo e halo)
    const raging = s.rageUntil > 0 && s.fury >= 100, sc = self.scale ?? 1;
    rageW += ((raging ? 1 : s.fury / 100 * 0.3) - rageW) * (1 - Math.exp(-(raging ? 6 : 3) * dt));
    const on = rageW > 0.03 && self.alive;
    if (on) ensureShell();
    const pulse = raging ? 0.82 + 0.18 * Math.sin(vt * 9) : 1;
    shellUni.uOpacity.value = rageW * pulse; shellUni.uTime.value = vt; shellUni.uShell.value = 0.035 + 0.02 * rageW;
    shellUni.uColor.value.copy(raging ? LIME : GREEN).lerp(GREEN, raging ? 0.35 : 0);
    for (const sh of shells) sh.visible = on;
    if (on) {
      aura.visible = true; aura.position.set(self.pos.x, self.pos.y + 1.4 * sc, self.pos.z);
      aura.scale.setScalar((4.6 + (raging ? Math.sin(vt * 9) * 0.4 : 0)) * sc); (aura.material as THREE.SpriteMaterial).opacity = 0.3 * rageW;
      (aura.material as THREE.SpriteMaterial).color.copy(raging ? LIME : GREEN);
      auraRings.forEach((m, i) => {
        const ph = (vt * 0.9 + i * 0.5) % 1, r = (1.1 + ph * 1.5) * sc;
        m.visible = true; m.position.set(self.pos.x, self.pos.y + 0.07, self.pos.z); m.scale.set(r, r, 1);
        (m.material as THREE.MeshBasicMaterial).opacity = rageW * 0.4 * (1 - ph) * (raging ? 1 : 0.5);
      });
      // fios de energia: sobem do corpo, mais densos na Fúria Total
      wispT -= dt;
      if (wispT <= 0) {
        wispT = raging ? 0.035 : 0.14;
        for (let k = 0; k < (raging ? 2 : 1); k++) {
          const a = Math.random() * Math.PI * 2, rr = (0.45 + Math.random() * 0.35) * sc;
          spark(self.pos.x + Math.cos(a) * rr, self.pos.y + (0.15 + Math.random() * 1.9) * sc, self.pos.z + Math.sin(a) * rr, Math.cos(a) * 0.25, 1.5 + Math.random() * 1.2, Math.sin(a) * 0.25, 0.8, 0.4 * sc, Math.random() < 0.5 ? LIME : GREEN, -1.2);
        }
      }
    } else { aura.visible = false; for (const m of auraRings) m.visible = false; }
    void PURPLE;

    // aviso do Salto: o disco enche até a borda no ritmo do tempo que falta
    for (let i = 0; i < WARNS; i++) {
      if (wT[i] < 0) continue;
      wT[i] += dt;
      const k = Math.min(1, wT[i] / wDur[i]), p = warnPos[i];
      if (wT[i] > wDur[i] + 0.6) { wT[i] = -1; warnDisc[i].visible = false; warnRim[i].visible = false; continue; } // rede de segurança se o impacto não vier
      warnDisc[i].scale.set(p.r * k, p.r * k, 1);
      (warnDisc[i].material as THREE.MeshBasicMaterial).opacity = 0.14 + 0.2 * k;
      (warnRim[i].material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.45 * Math.abs(Math.sin(vt * 14));
    }

    // faíscas e poeira
    for (let i = 0; i < SPARKS + DUST; i++) {
      const sp = sparks[i]; if (!sp.visible) continue;
      slife[i] -= dt;
      if (slife[i] <= 0) { sp.visible = false; continue; }
      const f = slife[i] / smax[i];
      sv[i * 3 + 1] -= sgrav[i] * dt;
      sp.position.x += sv[i * 3] * dt; sp.position.y += sv[i * 3 + 1] * dt; sp.position.z += sv[i * 3 + 2] * dt;
      if (i >= SPARKS) { const dr = Math.exp(-3 * dt); sv[i * 3] *= dr; sv[i * 3 + 2] *= dr; }
      sp.scale.setScalar(ssize[i] * (f * 0.8 + 0.2) + sgrow[i] * (1 - f));
      (sp.material as THREE.SpriteMaterial).opacity = i >= SPARKS ? Math.min(0.55, f * 0.9) : Math.min(0.9, f * 1.6);
    }
    for (let i = 0; i < RINGS; i++) {
      const m = rings[i]; if (!m.visible) continue;
      rage[i] += dt;
      const k = rage[i] / rdur[i];
      if (k >= 1) { m.visible = false; continue; }
      const r = rr0[i] + (rr1[i] - rr0[i]) * (1 - (1 - k) * (1 - k));
      m.scale.set(r, r, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = rop[i] * Math.pow(1 - k, 1.2);
    }
    shakeSkin = Math.max(0, shakeSkin - dt * 4);
    void inst;
  }

  return {
    pose,
    update,
    dispose() {
      for (const sp of sparks) { fxRoot.remove(sp); (sp.material as THREE.Material).dispose(); }
      for (const m of [...rings, ...warnDisc, ...warnRim]) { fxRoot.remove(m); (m.material as THREE.Material).dispose(); }
      fxRoot.remove(aura); (aura.material as THREE.Material).dispose();
      for (const sh of shells) sh.parent?.remove(sh);
      shellMat?.dispose();
      for (const m of auraRings) { fxRoot.remove(m); (m.material as THREE.Material).dispose(); }
      geoFull.dispose(); geoCone.dispose(); geoDisc.dispose(); tex.dispose();
    },
  };
}
