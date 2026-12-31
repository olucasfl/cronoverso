import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import type { Combatant } from "../core/kit";
import { MINION, sizeOf, variantOf, VARIANTS, type Variant } from "../core/horde.ts";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loadClipLib, Retargeter, type ClipLib } from "./Animator.ts";
import type { HeroInstance } from "./AssetPipeline";

/**
 * Multidão de personagens com pele (Mixamo) para os inimigos corpo a corpo da Horda.
 *
 * Por que não pesa:
 *  - cada personagem tem ~3,2 a 4,2 mil triângulos, 22 ossos e uma textura de 512 px (tools/horda/convert.mjs); os seis somam 1,8 MB;
 *  - geometria, texturas e clipes são compartilhados por todos os inimigos da mesma variante; cada inimigo só leva o esqueleto
 *    e uma cópia do material (para o tom de vida e o clarão do golpe);
 *  - os clipes vêm do `clips.json` dos heróis, religados ao esqueleto de cada personagem (mesmo `Retargeter` dos heróis);
 *  - o `AnimationMixer` de quem está longe roda de 2 em 2, 3 em 3 ou 4 em 4 quadros, e o de quem está fora da tela não roda;
 *  - só os ~10 mais próximos projetam sombra;
 *  - as instâncias saem de um reservatório e voltam para ele (nada de criar/destruir durante a partida).
 * Enquanto o arquivo de uma variante não carrega, o inimigo continua sendo desenhado pelo robô de `Minions`.
 */

type State = "idle" | "walk" | "run" | "sprint" | "back" | "left" | "right" | "atk" | "hit" | "death" | "jump" | "fall" | "tell";
/** Clipe de cada estado quando a variante não define o seu (então vale o dos heróis). */
const CLIP_KEY: Record<State, string> = { idle: "idle", walk: "walk", run: "run", sprint: "sprint", back: "walk", left: "walk", right: "walk", atk: "melee_punch", hit: "hit_react", death: "death", jump: "jump", fall: "fall", tell: "idle" };
/** Instante (s) em que cada golpe acerta dentro do clipe: a animação começa perto dele, para o dano e o movimento coincidirem. */
const IMPACT: Record<string, number> = { "horda/zombie_attack": 1.2, "horda/zombie_punch": 0.63, "horda/mutant_punch": 0.3, "horda/bite": 1.0, melee_punch: 0.5 };
const keyOf = (v: Variant, st: State) => {
  if (st === "jump" || st === "fall") return v.anim.leap ?? CLIP_KEY[st];
  const o = (v.anim as unknown as Record<string, string | number | undefined>)[st];
  return typeof o === "string" ? o : CLIP_KEY[st];
};
const LOOPS = new Set<State>(["idle", "walk", "run", "sprint", "back", "left", "right", "fall"]);
const LOCO = new Set<State>(["idle", "walk", "run", "sprint", "back", "left", "right"]);

/** Armas dos humanos (o pacote vem sem arma): uma malha só por arma, compartilhada por todos, presa à mão direita. */
const ARMA = {
  fuzil: { len: 0.8, pos: [0, 0.06, 0.02] as const, rot: [0, 0, 0] as const },
  sniper: { len: 1.15, pos: [0, 0.06, 0.02] as const, rot: [0, 0, 0] as const },
};
const gunCache = new Map<string, THREE.Mesh>();
function makeGun(kind: "fuzil" | "sniper"): THREE.Mesh {
  let m = gunCache.get(kind);
  if (!m) {
    const L = ARMA[kind].len, parts: THREE.BufferGeometry[] = [];
    const box = (x: number, y: number, z: number, px: number, py: number, pz: number) => { const g = new THREE.BoxGeometry(x, y, z); g.translate(px, py, pz); parts.push(g); };
    const cyl = (r: number, l: number, pz: number, py = 0) => { const g = new THREE.CylinderGeometry(r, r, l, 8); g.rotateX(Math.PI / 2); g.translate(0, py, pz); parts.push(g); };
    box(0.06, 0.1, L * 0.4, 0, 0, L * 0.1);        // corpo
    box(0.05, 0.1, 0.07, 0, -0.1, 0.02);           // empunhadura
    box(0.055, 0.13, L * 0.3, 0, -0.02, -L * 0.3); // coronha
    cyl(0.018, L * 0.45, L * 0.5);                 // cano
    if (kind === "sniper") cyl(0.03, 0.26, L * 0.14, 0.09); else box(0.04, 0.05, 0.12, 0, 0.075, L * 0.1);  // luneta / mira
    m = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ color: "#2a2d33", roughness: 0.45, metalness: 0.7 }));
    for (const g of parts) g.dispose();
    gunCache.set(kind, m);
  }
  const c = m.clone(); const a = ARMA[kind]; c.position.set(...a.pos); c.rotation.set(...a.rot); c.castShadow = false; c.name = "arma";
  return c;
}
const SHADOW_MAX = 10;
const URL = (id: string) => `/models/arena/horda/${id}.glb`;

interface Asset {
  v: Variant; tpl: THREE.Object3D; clips: Map<State, THREE.AnimationClip>; speeds: Map<State, number>; atkKey: string;
  h: number; // altura do modelo em metros (tamanho 1)
  free: Inst[];
}
interface Inst {
  a: Asset; root: THREE.Group; mesh: THREE.SkinnedMesh; mats: THREE.MeshStandardMaterial[];
  mixer: THREE.AnimationMixer; acts: Map<State, THREE.AnimationAction>;
  state: State | ""; lock: number; acc: number; k: number; phase: number;
  lastHp: number; lastNext: number; lastWind: boolean; lastAir: boolean; hitCool: number; flash: number; tint: number; scale: number; fireIn: number; locT: number;
}

const decI16 = (s: string) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Int16Array(u.buffer); };
const boneKey = (canon: string) => "mixamorig" + canon.toLowerCase();

export class Crowd {
  /** Ids que este desenhista assumiu neste quadro: `Minions` não desenha o robô deles. */
  readonly owned = new Set<string>();
  private assets = new Map<string, Asset | "loading" | "failed">();
  private live = new Map<string, Inst>();
  private lib: ClipLib | null = null;
  private libP: Promise<void> | null = null;
  private lastT = 0; private frame = 0;
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sph = new THREE.Sphere(); private ctr = new THREE.Vector3();
  private group = new THREE.Group();
  private seen = new Set<string>();
  private near: { i: Inst; d: number }[] = [];
  /** Tempo médio gasto no último `update`, em ms (para a sonda de desempenho). */
  lastMs = 0;
  /** Desligado: tudo volta a ser robô (qualidade mínima ou diagnóstico). */
  enabled = true;

  constructor(private parent: THREE.Object3D) { parent.add(this.group); this.group.name = "crowd"; }

  /** Começa a baixar os arquivos (todos, ou só os das classes pedidas) para não aparecer robô no meio da onda. */
  warm(classes: readonly string[] = ["scout", "leaper", "tank", "gunner", "sniper"]) {
    this.ensureLib();
    for (const v of VARIANTS) if (classes.includes(v.cls)) this.load(v);
  }

  private ensureLib() {
    this.libP ??= loadClipLib().then((l) => { this.lib = l; }).catch(() => { this.libP = null; });
    return this.libP;
  }

  private load(v: Variant) {
    if (this.assets.has(v.id)) return;
    this.assets.set(v.id, "loading");
    void Promise.all([new GLTFLoader().loadAsync(URL(v.id)), this.ensureLib()]).then(([gltf]) => {
      if (!this.lib) throw new Error("clips");
      this.assets.set(v.id, this.build(v, gltf.scene, this.lib));
    }).catch((e) => { console.warn("[crowd] modelo não carregou:", v.id, e); this.assets.set(v.id, "failed"); });
  }

  private build(v: Variant, tpl: THREE.Object3D, lib: ClipLib): Asset {
    const bones = new Map<string, THREE.Bone>(); let skinned: THREE.SkinnedMesh | null = null;
    tpl.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone); if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = o as THREE.SkinnedMesh; });
    if (!skinned) throw new Error("sem malha");
    const sm = skinned as THREE.SkinnedMesh;
    sm.geometry.computeBoundingBox(); sm.geometry.computeBoundingSphere();
    const bb = sm.geometry.boundingBox!;
    const h = Math.max(0.5, bb.max.y - bb.min.y);
    const hips = bones.get(boneKey("Hips"))!;
    const hipsRest = hips.position.clone();
    const rt = new Retargeter({ def: { id: "bastiao" }, pivot: tpl, bones } as unknown as HeroInstance, lib);
    const clips = new Map<State, THREE.AnimationClip>(), speeds = new Map<State, number>();
    const kHips = hipsRest.y / lib.raw.src.hipsH; // a queda do quadril do clipe, na proporção deste corpo
    for (const st of Object.keys(CLIP_KEY) as State[]) {
      const key = keyOf(v, st), rc = lib.raw.clips[key]; if (!rc) continue;
      const clip = rt.clip(st, key); if (!clip) continue;
      for (const t of clip.tracks) t.name = t.name.replace(/^([A-Za-z0-9]+)\./, (_, c: string) => boneKey(c) + ".");
      if (rc.hy) {
        const hy = decI16(rc.hy), n = rc.n, times = new Float32Array(n), vals = new Float32Array(n * 3);
        for (let f = 0; f < n; f++) { times[f] = f / rc.fps; vals[f * 3] = hipsRest.x; vals[f * 3 + 1] = hipsRest.y + (hy[f] / 1000) * kHips; vals[f * 3 + 2] = hipsRest.z; }
        clip.tracks.push(new THREE.VectorKeyframeTrack(boneKey("Hips") + ".position", times as unknown as number[], vals as unknown as number[]));
      }
      clips.set(st, clip); speeds.set(st, rc.speed);
    }
    if (clips.size < 6) throw new Error("clipes");
    // a textura entra em sRGB e o material nunca pede a lista de ossos de novo
    sm.frustumCulled = true;
    const hand = bones.get(boneKey("RightHand"));
    if (v.arma && hand) hand.add(makeGun(v.arma));
    return { v, tpl, clips, speeds, atkKey: v.anim.atk, h, free: [] };
  }

  private asset(o: Combatant): Asset | null {
    const v = variantOf(o.cls, o.id); if (!v) return null;
    const a = this.assets.get(v.id);
    if (a === undefined) { this.load(v); return null; }
    return typeof a === "string" ? null : a;
  }

  private spawn(a: Asset): Inst {
    const reuse = a.free.pop(); if (reuse) { reuse.root.visible = true; return reuse; }
    const root = new THREE.Group(), model = cloneSkinned(a.tpl);
    root.add(model); this.group.add(root);
    let mesh: THREE.SkinnedMesh | null = null; model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
    const m = mesh as unknown as THREE.SkinnedMesh;
    const src = Array.isArray(m.material) ? m.material : [m.material];
    const mats = src.map((x) => (x as THREE.MeshStandardMaterial).clone());
    m.material = Array.isArray(m.material) ? mats : mats[0];
    m.castShadow = false; m.receiveShadow = true;
    for (const x of mats) { x.emissive = new THREE.Color(0, 0, 0); x.roughness = Math.max(0.6, x.roughness); x.metalness = 0; }
    const mixer = new THREE.AnimationMixer(model);
    return { a, root, mesh: m, mats, mixer, acts: new Map(), state: "", lock: 0, acc: 0, k: 0, phase: 0, lastHp: 1, lastNext: 0, lastWind: false, lastAir: false, hitCool: 0, flash: 0, tint: -1, scale: 1, fireIn: 0, locT: 0 };
  }

  private release(id: string, i: Inst) {
    this.live.delete(id);
    i.mixer.stopAllAction(); i.acts.clear(); i.state = ""; i.root.visible = false;
    for (const x of i.mats) x.emissive.setRGB(0, 0, 0);
    if (i.a.free.length < 16) i.a.free.push(i); else this.disposeInst(i);
  }
  private disposeInst(i: Inst) { this.group.remove(i.root); i.mixer.uncacheRoot(i.mixer.getRoot()); for (const x of i.mats) x.dispose(); i.mesh.skeleton.dispose(); }

  private play(i: Inst, st: State, fade: number, rate: number, from = 0) {
    const clip = i.a.clips.get(st); if (!clip) return;
    let act = i.acts.get(st);
    if (!act) {
      act = i.mixer.clipAction(clip); i.acts.set(st, act);
      if (!LOOPS.has(st)) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; }
    }
    if (i.state === st) { act.timeScale = rate; if (!LOOPS.has(st)) { act.reset(); if (from > 0) act.time = from; act.play(); } return; }
    const prev = i.state ? i.acts.get(i.state) : undefined;
    act.enabled = true; act.timeScale = rate; act.setEffectiveWeight(1);
    if (!LOOPS.has(st) || !i.state) act.reset(); // golpe e morte começam do zero; os ciclos entram na fase em que o corpo estava
    if (from > 0 && !LOOPS.has(st)) act.time = from;
    if (LOOPS.has(st) && !prev) act.time = i.phase * clip.duration;
    if (prev && prev !== act) act.crossFadeFrom(prev, fade, false);
    act.play(); i.state = st;
  }

  update(list: Combatant[], t: number, sim: number, cam?: THREE.Camera) {
    const t0 = performance.now();
    if (!this.enabled) { if (this.live.size) for (const [id, i] of this.live) this.release(id, i); this.owned.clear(); this.lastMs = 0; return; }
    const dt = Math.min(0.1, Math.max(0, t - this.lastT)); this.lastT = t; this.frame++;
    this.owned.clear(); this.seen.clear(); this.near.length = 0;
    if (cam) { cam.updateMatrixWorld(); this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm); }
    for (const o of list) {
      if (!o.cls) continue;
      const a = this.asset(o); if (!a) continue;
      let i = this.live.get(o.id);
      if (!i) {
        i = this.spawn(a); this.live.set(o.id, i);
        const h = (o.id.length * 131 + Math.floor(o.pos.x * 7) * 17) >>> 0;
        i.phase = (h % 1000) / 1000; i.k = h % 4; i.lastHp = o.hp; i.lastNext = ((o.kit as { next?: number })?.next ?? 0); i.state = ""; i.lock = 0; i.hitCool = 0; i.flash = 0; i.tint = -1; i.fireIn = 0; i.locT = 0;
        const sz = o.scale ?? sizeOf(a.v, o.id); i.scale = sz * (a.v.alt / a.h); i.root.scale.setScalar(i.scale);
      }
      this.owned.add(o.id); this.seen.add(o.id);
      this.drive(i, o, dt, sim);
      // pose no mundo
      i.root.position.set(o.pos.x, o.pos.y, o.pos.z); i.root.rotation.y = o.yaw + Math.PI;
      // visibilidade e custo da animação
      const cx = o.pos.x, cy = o.pos.y + a.v.alt * 0.5 * (o.scale ?? 1), cz = o.pos.z;
      let inView = true, d = 0;
      if (cam) {
        this.sph.center.set(cx, cy, cz); this.sph.radius = a.v.alt * 0.9 * (o.scale ?? 1);
        inView = this.fr.intersectsSphere(this.sph);
        const p = cam.position; d = Math.hypot(p.x - cx, p.z - cz);
      }
      i.acc += dt;
      const step = d < 14 ? 1 : d < 30 ? 2 : d < 55 ? 3 : 4;
      if (inView && (step === 1 || (this.frame + i.k) % step === 0)) { i.mixer.update(i.acc); i.acc = 0; } else if (!inView) i.acc = Math.min(i.acc, 0.3);
      if (inView && o.alive) this.near.push({ i, d });
      else i.mesh.castShadow = false;
    }
    // só os mais próximos projetam sombra
    this.near.sort((p, q) => p.d - q.d);
    for (let n = 0; n < this.near.length; n++) this.near[n].i.mesh.castShadow = n < SHADOW_MAX;
    // inimigos que saíram do mundo voltam ao reservatório
    if (this.live.size > this.seen.size) for (const [id, i] of this.live) if (!this.seen.has(id)) this.release(id, i);
    this.lastMs = performance.now() - t0;
  }

  /** Escolhe o clipe (morte > golpe > reação > locomoção) e ajusta o tom de vida e o clarão do dano. */
  private drive(i: Inst, o: Combatant, dt: number, sim: number) {
    const k = (o.kit ?? {}) as { next?: number; winding?: boolean; air?: boolean };
    const a = i.a, vis = i.scale;
    i.lock = Math.max(0, i.lock - dt); i.hitCool = Math.max(0, i.hitCool - dt); i.locT = Math.max(0, i.locT - dt);
    const hit = o.hp < i.lastHp - 0.001 && o.alive; const big = i.lastHp - o.hp >= o.maxHp * 0.14;
    if (hit) i.flash = 1; i.lastHp = o.hp;
    i.flash = Math.max(0, i.flash - dt * 7);
    if (!o.alive) { if (i.state !== "death") this.play(i, "death", 0.1, 1.5); this.paint(i, 0.45, 0); return; }
    const speed = Math.hypot(o.vel.x, o.vel.z);
    const next = k.next ?? 0, swung = next > i.lastNext + 0.05 && next - sim > 0.2 && o.cls !== "tank"; i.lastNext = next;
    const wind = !!k.winding, air = !!k.air;
    const ranged = o.cls === "gunner" || o.cls === "sniper";
    if (ranged) {
      // mira durante o aviso e dispara quando o tiro sai (atirador: 0,5 s depois; franco-atirador: ao fim da mira)
      if (wind && !i.lastWind) i.fireIn = o.cls === "sniper" ? MINION.sniper.wind : 0.5;
      if (i.fireIn > 0) { i.fireIn -= dt; if (i.fireIn <= 0) { this.play(i, "atk", 0.05, 1.7); i.lock = 0.4; } }
    } else if (o.cls === "tank" ? wind && !i.lastWind : swung) {
      // o golpe do blindado acerta 0,7 s depois do aviso; o dos outros, na hora: a animação começa já perto do impacto
      const imp = IMPACT[a.atkKey] ?? 0.5, dur = a.clips.get("atk")?.duration ?? 1, D = o.cls === "tank" ? 0.7 : 0.14;
      const rate = o.cls === "tank" ? Math.min(1.3, Math.max(0.45, imp / D)) : a.v.anim.golpe, from = Math.max(0, imp - D * rate);
      this.play(i, "atk", 0.08, rate, from); i.lock = Math.min(1.2, Math.max(0.4, (dur - from) / rate));
    }
    else if (hit && big && i.hitCool <= 0 && i.lock <= 0 && o.cls !== "tank") { this.play(i, "hit", 0.06, 1.7); i.lock = 0.38; i.hitCool = 1.2; }
    i.lastWind = wind; i.lastAir = air;
    if (i.lock <= 0) {
      let st: State, rate = 1;
      if (air) st = a.v.anim.leap || o.vel.y > 0 ? "jump" : "fall";
      else if (o.cls === "leaper" && wind && a.clips.has("tell")) st = "tell";
      else if (speed < 0.35) st = "idle";
      else {
        st = speed < 1.8 ? "walk" : speed < 5.2 ? "run" : "sprint";
        if (ranged) {
          // o atirador olha para o alvo e anda para os lados e para trás: escolhe o clipe pela direção do corpo
          const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw), fwd = o.vel.x * fx + o.vel.z * fz, side = -o.vel.x * fz + o.vel.z * fx;
          if (Math.abs(side) > 0.6 && Math.abs(side) > Math.abs(fwd) * 0.8) st = side > 0 ? "right" : "left";
          else if (fwd < -0.4 * speed) st = "back";
        }
      }
      if (LOCO.has(st) && st !== i.state && LOCO.has(i.state as State) && i.locT > 0) st = i.state as State; // sem tremer entre dois clipes
      if (st !== i.state && LOCO.has(st)) i.locT = 0.25;
      if (st !== "idle" && LOCO.has(st)) { const cs = a.speeds.get(st) || 1; rate = Math.min(st === "sprint" ? 3 : 2.4, Math.max(0.5, speed / (cs * vis))); }
      if (st === "tell") rate = 2.2;
      if (st !== i.state || LOOPS.has(st)) this.play(i, st, st === "idle" ? 0.25 : st === "tell" ? 0.08 : 0.18, rate, st === "tell" ? 0.6 : 0);
    }
    const hp = Math.max(0, Math.min(1, o.hp / o.maxHp));
    this.paint(i, 0.55 + 0.45 * hp, i.flash);
  }

  private paint(i: Inst, tint: number, flash: number) {
    const q = Math.round(tint * 50) + flash * 10;
    if (q === i.tint) return; i.tint = q;
    for (const m of i.mats) { m.color.setScalar(tint); m.emissive.setRGB(flash * 0.7, flash * 0.12, flash * 0.1); }
  }

  /** Número de personagens vivos na cena (sonda de desempenho). */
  count() { return this.live.size; }

  dispose() {
    for (const i of this.live.values()) this.disposeInst(i);
    for (const a of this.assets.values()) {
      if (typeof a === "string") continue;
      for (const i of a.free) this.disposeInst(i);
      a.tpl.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        m.geometry.dispose();
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) { const s = mat as THREE.MeshStandardMaterial; s.map?.dispose(); s.normalMap?.dispose(); s.dispose(); }
      });
    }
    this.live.clear(); this.assets.clear(); this.parent.remove(this.group);
  }
}
