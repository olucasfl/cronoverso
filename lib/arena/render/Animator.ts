import * as THREE from "three";
import type { HeroInstance } from "./AssetPipeline";
import type { HeroId } from "../core/types";
import { footContacts } from "../audio/mix.ts";
import { OVER_WINDOW, circMean, facingFix, facingTarget, isGaitClip, lowestPhase, type FacingFix, type Heading } from "./clipFacing.ts";
import { rampWeights } from "./gait.ts";

/**
 * Animações do Mixamo para os 4 heróis.
 *
 * - `clips.json` (gerado por tools/anims/converter.mjs) guarda só rotações de ~22 ossos do X Bot, por clipe.
 * - Na criação do herói os clipes são religados (retarget) ao esqueleto dele: tronco, cabeça e ombros por delta de mundo;
 *   braços e pernas pela DIREÇÃO de cada osso (assim a diferença entre T-pose e A-pose dos modelos não dobra o braço para dentro do corpo).
 * - O `AnimationMixer` real cuida de tempo, laço e `crossFadeTo`. Ele anima um esqueleto-sombra (só nós com o nome canônico do osso);
 *   `apply` copia o resultado para os ossos do herói com o peso certo. O PropertyMixer do three só escreve quando o valor muda,
 *   então animar o osso real direto falharia em poses paradas.
 */

const CLIPS_URL = "/models/arena/anims/clips.json";

interface RawClip { dur: number; n: number; fps: number; loop: boolean; speed: number; q: string; hy?: string }
interface RawLib {
  ossos: string[];
  src: { bones: string[]; parent: number[]; restQ: number[][]; restP: number[][]; hipsH: number };
  clips: Record<string, RawClip>;
}
export interface ClipLib { raw: RawLib; q: Map<string, Float32Array> }

let libP: Promise<ClipLib> | null = null;
let libV: ClipLib | null = null;

function b64i16(s: string): Float32Array {
  const bin = atob(s); const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const i16 = new Int16Array(u.buffer); const out = new Float32Array(i16.length);
  for (let i = 0; i < i16.length; i++) out[i] = i16[i] / 32767;
  return out;
}

export function loadClipLib(): Promise<ClipLib> {
  libP ??= fetch(CLIPS_URL).then((r) => { if (!r.ok) throw new Error("clips"); return r.json(); }).then((raw: RawLib) => {
    const q = new Map<string, Float32Array>();
    for (const [k, c] of Object.entries(raw.clips)) q.set(k, b64i16(c.q));
    libV = { raw, q }; return libV;
  });
  return libP;
}
export const clipLibSync = () => libV;

// ---- nomes dos ossos de cada herói (normalizados) ----
const TEC_SUFFIX: Record<string, string> = {
  Hips: "01", Spine: "02", Spine1: "103", Spine2: "204", Neck: "05", Head: "06",
  LeftShoulder: "010", LeftArm: "00", LeftForeArm: "011", LeftHand: "012", RightShoulder: "043", RightArm: "044", RightForeArm: "045", RightHand: "046",
  LeftUpLeg: "077", LeftLeg: "078", LeftFoot: "079", LeftToeBase: "080", RightUpLeg: "084", RightLeg: "085", RightFoot: "086", RightToeBase: "087",
};
const SIDE_PART: Record<string, string> = { Shoulder: "clavicle", Arm: "upperarm", ForeArm: "lowerarm", Hand: "hand", UpLeg: "thigh", Leg: "calf", Foot: "foot", ToeBase: "ball" };
const BIP_PART: Record<string, string> = { Shoulder: "clavicle", Arm: "upperarm", ForeArm: "forearm", Hand: "hand", UpLeg: "thigh", Leg: "calf", Foot: "foot", ToeBase: "toe0" };
const ARMA_CORE: Record<string, string> = { Hips: "pelvis", Spine: "spine01", Spine1: "spine03", Spine2: "spine05", Neck: "neck01", Head: "head" };
const BIP_CORE: Record<string, string> = { Hips: "bip001pelvis", Spine: "bip001spine", Spine1: "bip001spine1", Spine2: "bip001spine2", Neck: "bip001neck", Head: "bip001head" };

export function boneName(hero: HeroId, canon: string): string {
  const side = /^(Left|Right)(.+)$/.exec(canon);
  switch (hero) {
    case "bastiao": return "mixamorig" + canon.toLowerCase();
    case "tecelao": return "mixamorig" + canon.toLowerCase() + TEC_SUFFIX[canon];
    case "armadura": return side ? SIDE_PART[side[2]] + (side[1] === "Left" ? "l" : "r") : ARMA_CORE[canon];
    default: return side ? "bip001" + (side[1] === "Left" ? "l" : "r") + BIP_PART[side[2]] : BIP_CORE[canon];
  }
}
function findBone(bones: Map<string, THREE.Bone>, p: string) {
  const e = bones.get(p); if (e) return e;
  for (const [n, b] of bones) if (n.startsWith(p) && /^\d+$/.test(n.slice(p.length))) return b;
  return undefined;
}

const DIR: Record<string, string> = {};
for (const s of ["Left", "Right"]) { DIR[s + "Arm"] = s + "ForeArm"; DIR[s + "ForeArm"] = s + "Hand"; DIR[s + "UpLeg"] = s + "Leg"; DIR[s + "Leg"] = s + "Foot"; DIR[s + "Foot"] = s + "ToeBase"; }
const BASE_ONLY = new Set(["LeftHand", "RightHand", "LeftToeBase", "RightToeBase"]);

/** Quanto de cada correção (pelve, peito) cada osso recebe: a pelve gira tudo acima dela; o peito se reparte pela coluna. Pernas ficam de fora. */
const FIX_GROUP: Record<string, [number, number]> = {
  Hips: [1, 0], Spine: [1, 1 / 3], Spine1: [1, 2 / 3], Spine2: [1, 1], Neck: [1, 1], Head: [1, 1],
  LeftShoulder: [1, 1], LeftArm: [1, 1], LeftForeArm: [1, 1], LeftHand: [1, 1], RightShoulder: [1, 1], RightArm: [1, 1], RightForeArm: [1, 1], RightHand: [1, 1],
};
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
const va = new THREE.Vector3(), vb = new THREE.Vector3(), qP = new THREE.Quaternion();

interface TNode {
  bone: THREE.Object3D; canon?: string; parent: number;
  restLocal: THREE.Quaternion; restWorld: THREE.Quaternion; parentRestWorld: THREE.Quaternion;
  dirLocal?: THREE.Vector3;
}

/** Religa os clipes (X Bot) ao esqueleto de um herói. */
class Retargeter {
  nodes: TNode[] = [];
  mapped: { canon: string; node: number; k: number }[] = [];
  private sIdx: number[] = []; // índice de cada osso canônico na lista de origem
  private sWrest: THREE.Quaternion[] = [];
  private order: number[] = [];

  constructor(readonly inst: HeroInstance, readonly lib: ClipLib) {
    const raw = lib.raw, src = raw.src, hero = inst.def.id;
    // origem: mundo de repouso
    const nS = src.bones.length;
    const Wr: THREE.Quaternion[] = new Array(nS);
    for (let i = 0; i < nS; i++) {
      const q = new THREE.Quaternion(...(src.restQ[i] as [number, number, number, number]));
      const p = src.parent[i]; Wr[i] = p < 0 ? q : Wr[p].clone().multiply(q);
    }
    this.sWrest = Wr;
    this.sIdx = raw.ossos.map((c) => src.bones.indexOf(c));
    this.order = this.sIdx.map((_, k) => k).sort((a, b) => this.sIdx[a] - this.sIdx[b]);

    // destino
    inst.pivot.updateMatrixWorld(true);
    const pinv = inst.pivot.getWorldQuaternion(new THREE.Quaternion()).invert();
    const wq = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion()).premultiply(pinv);
    const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const found = new Map<string, THREE.Bone>();
    for (const c of raw.ossos) { const b = findBone(inst.bones, boneName(hero, c)); if (b) found.set(c, b); }
    const set = new Set<THREE.Object3D>();
    for (const b of found.values()) for (let o: THREE.Object3D | null = b; o && o !== inst.pivot; o = o.parent) set.add(o);
    const depth = (o: THREE.Object3D) => { let d = 0; for (let p = o.parent; p; p = p.parent) d++; return d; };
    const list = [...set].sort((a, b) => depth(a) - depth(b));
    const idx = new Map<THREE.Object3D, number>(); list.forEach((o, i) => idx.set(o, i));
    const canonOf = new Map<THREE.Object3D, string>(); for (const [c, b] of found) canonOf.set(b, c);
    this.nodes = list.map((o) => ({
      bone: o, canon: canonOf.get(o), parent: o.parent && idx.has(o.parent) ? idx.get(o.parent)! : -1,
      restLocal: o.quaternion.clone(), restWorld: wq(o), parentRestWorld: o.parent ? wq(o.parent) : new THREE.Quaternion(),
    }));
    this.hipsNode = this.nodes.findIndex((n) => n.canon === "Hips");
    for (const n of this.nodes) {
      if (!n.canon) continue;
      const k = raw.ossos.indexOf(n.canon);
      this.mapped.push({ canon: n.canon, node: this.nodes.indexOf(n), k });
      const ch = DIR[n.canon] && found.get(DIR[n.canon]);
      if (ch) n.dirLocal = wp(ch).sub(wp(n.bone)).applyQuaternion(n.restWorld.clone().invert()).normalize();
    }
  }

  // buffers de trabalho (um quadro por vez)
  private W: THREE.Quaternion[] = []; private Ws: THREE.Quaternion[] = []; private Ps: THREE.Vector3[] = []; private Wf: THREE.Quaternion[] = []; private Pf: THREE.Vector3[] = [];
  private Whu = new THREE.Quaternion();
  private hipsNode = -1;

  /**
   * Resolve um quadro: preenche `this.W` com a rotação de mundo de cada nó do herói. `fix` gira a pelve e o tronco em torno da vertical
   * (ver clipFacing.ts) mantendo as pernas onde o clipe as põe; sem `fix` o resultado é o do clipe puro.
   */
  private solveFrame(rc: RawClip, data: Float32Array, f: number, fix?: FacingFix) {
    const raw = this.lib.raw, src = raw.src, K = raw.ossos.length;
    const Ws = this.Ws, Ps = this.Ps, W = this.W;
    for (let i = 0; i < this.nodes.length; i++) if (!W[i]) W[i] = new THREE.Quaternion();
    for (const k of this.order) {
      const i = this.sIdx[k]; if (i < 0) continue;
      const o = (f * K + k) * 4; qa.set(data[o], data[o + 1], data[o + 2], data[o + 3]);
      const p = src.parent[i];
      if (p < 0) { (Ws[i] ??= new THREE.Quaternion()).copy(qa); (Ps[i] ??= new THREE.Vector3()).set(0, 0, 0); }
      else { (Ws[i] ??= new THREE.Quaternion()).copy(Ws[p]).multiply(qa); (Ps[i] ??= new THREE.Vector3()).set(...(src.restP[i] as [number, number, number])).applyQuaternion(Ws[p]).add(Ps[p]); }
    }
    let Wf = Ws, Pf = Ps;
    if (fix) {
      Wf = this.Wf; Pf = this.Pf;
      for (const k of this.order) {
        const i = this.sIdx[k]; if (i < 0) continue;
        const g = FIX_GROUP[raw.ossos[k]];
        const ang = g ? fix.pel * g[0] + fix.chest * g[1] : 0;
        (Wf[i] ??= new THREE.Quaternion()).copy(Ws[i]); (Pf[i] ??= new THREE.Vector3()).copy(Ps[i]);
        if (g) { qc.setFromAxisAngle(AXIS_Y, ang); Wf[i].premultiply(qc); Pf[i].applyQuaternion(qc); }
      }
    }
    for (let ni = 0; ni < this.nodes.length; ni++) {
      const nd = this.nodes[ni];
      let pw = nd.parent >= 0 ? W[nd.parent] : nd.parentRestWorld;
      // a coxa continua com a orientação do clipe: ela parte da pelve ORIGINAL, não da girada
      if (fix && nd.parent === this.hipsNode && (nd.canon === "LeftUpLeg" || nd.canon === "RightUpLeg")) pw = this.Whu;
      const base = qb.copy(pw).multiply(nd.restLocal); // pose de repouso sob o pai animado
      const res = W[ni];
      if (!nd.canon) { res.copy(base); continue; }
      const si = this.sIdx[raw.ossos.indexOf(nd.canon)];
      const childCanon = DIR[nd.canon];
      if (nd.dirLocal && childCanon && si >= 0 && this.sIdx[raw.ossos.indexOf(childCanon)] >= 0) {
        const ci = this.sIdx[raw.ossos.indexOf(childCanon)];
        vb.copy(Pf[ci]).sub(Pf[si]).normalize();                 // direção desejada (mundo)
        va.copy(nd.dirLocal).applyQuaternion(base);               // direção atual (mundo)
        res.copy(qa.setFromUnitVectors(va, vb)).multiply(base);
      } else if (BASE_ONLY.has(nd.canon) || si < 0) res.copy(base);
      else res.copy(Wf[si]).multiply(qc.copy(this.sWrest[si]).invert()).multiply(nd.restWorld); // delta de mundo
      if (res.lengthSq() === 0) res.copy(base);
      if (ni === this.hipsNode && fix) this.Whu.copy(Ws[si]).multiply(qc.copy(this.sWrest[si]).invert()).multiply(nd.restWorld);
    }
  }

  /** Rotação local de cada osso mapeado no quadro resolvido (`this.W`). */
  private localOf(m: { node: number }, out: THREE.Quaternion) {
    const nd = this.nodes[m.node];
    const pw = nd.parent >= 0 ? this.W[nd.parent] : nd.parentRestWorld;
    return out.copy(pw).invert().multiply(this.W[m.node]).normalize();
  }

  /**
   * Mede no esqueleto do herói para onde a pelve e o peito olham em média num clipe (usando as posições reais das coxas e dos ombros),
   * e em que fase do ciclo o pé esquerdo está mais baixo. `frames` limita a amostra.
   */
  measure(key: string, frames: number, withFoot: boolean, win?: [number, number]): { pel: number; chest: number; lf: number; hs: Heading } | null {
    const rc = this.lib.raw.clips[key], data = this.lib.q.get(key); if (!rc || !data) return null;
    const n = rc.n, inst = this.inst;
    const get = (c: string) => this.nodes.find((x) => x.canon === c)?.bone;
    const aL = get("LeftArm"), aR = get("RightArm"), tL = get("LeftUpLeg"), tR = get("RightUpLeg"), fL = get("LeftFoot");
    if (!aL || !aR || !tL || !tR) return null;
    const f0 = win ? Math.max(0, Math.floor(win[0] * rc.fps)) : 0, f1 = win ? Math.min(n - 1, Math.max(f0, Math.ceil(win[1] * rc.fps))) : n - 1;
    const step = withFoot ? 1 : Math.max(1, Math.floor((f1 - f0 + 1) / frames));
    const pel: number[] = [], che: number[] = [], foot: number[] = [], fr: number[] = [];
    const A = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Quaternion();
    const head = (l: THREE.Object3D, r: THREE.Object3D) => {
      l.getWorldPosition(A); r.getWorldPosition(B); inst.pivot.worldToLocal(A); inst.pivot.worldToLocal(B); A.sub(B);
      return Math.atan2(-A.z, A.x);
    };
    // o repouso do modelo pode ter ombros e quadris um pouco assimétricos: tudo é medido em relação a ele
    inst.pivot.updateMatrixWorld(true);
    const restPel = head(tL, tR), restChest = head(aL, aR);
    for (let f = f0; f <= f1; f += step) {
      this.solveFrame(rc, data, f);
      for (const m of this.mapped) this.nodes[m.node].bone.quaternion.copy(this.localOf(m, q));
      inst.pivot.updateMatrixWorld(true);
      pel.push(head(tL, tR)); che.push(head(aL, aR)); fr.push(f);
      if (withFoot && fL) { fL.getWorldPosition(A); inst.pivot.worldToLocal(A); foot.push(A.y); }
    }
    for (const nd of this.nodes) nd.bone.quaternion.copy(nd.restLocal); // volta ao repouso (é dele que sai o resto)
    inst.pivot.updateMatrixWorld(true);
    const wr = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    return {
      pel: wr(circMean(pel) - restPel), chest: wr(circMean(che) - restChest), lf: foot.length ? lowestPhase(foot) : 0,
      hs: { frames: fr, pel: pel.map((x) => wr(x - restPel)), chest: che.map((x) => wr(x - restChest)) },
    };
  }

  /** Um clipe -> THREE.AnimationClip com as rotações locais dos ossos do herói (trilhas pelo nome canônico). */
  clip(name: string, key: string, fix?: ((f: number) => FacingFix | null) | null): THREE.AnimationClip | null {
    const rc = this.lib.raw.clips[key], data = this.lib.q.get(key); if (!rc || !data) return null;
    const n = rc.n;
    const out = new Map<string, Float32Array>(); for (const m of this.mapped) out.set(m.canon, new Float32Array(n * 4));
    const times = new Float32Array(n);
    for (let f = 0; f < n; f++) {
      times[f] = f / rc.fps;
      this.solveFrame(rc, data, f, fix?.(f) ?? undefined);
      for (const m of this.mapped) {
        this.localOf(m, qa);
        const arr = out.get(m.canon)!, o = f * 4;
        if (f > 0 && qa.x * arr[o - 4] + qa.y * arr[o - 3] + qa.z * arr[o - 2] + qa.w * arr[o - 1] < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w);
        arr[o] = qa.x; arr[o + 1] = qa.y; arr[o + 2] = qa.z; arr[o + 3] = qa.w;
      }
    }
    const tracks = this.mapped.map((m) => new THREE.QuaternionKeyframeTrack(`${m.canon}.quaternion`, times as unknown as number[], out.get(m.canon)! as unknown as number[]));
    return new THREE.AnimationClip(name, rc.loop ? n / rc.fps : (n - 1) / rc.fps, tracks);
  }
}

// ---- Animator ----
const UPPER_MASK: Record<string, number> = {
  Spine: 0.45, Spine1: 0.8, Spine2: 1, Neck: 0.6, Head: 0.5,
  LeftShoulder: 1, LeftArm: 1, LeftForeArm: 1, LeftHand: 1, RightShoulder: 1, RightArm: 1, RightForeArm: 1, RightHand: 1,
};
const ARM_SET = new Set(["LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"]);
const TILT: [string, number][] = [["Spine", 0.22], ["Spine1", 0.22], ["Spine2", 0.22], ["Neck", 0.14], ["Head", 0.2]];

/** Medidas de onde cada clipe olha, por herói e clipe (o modelo é o mesmo em todas as instâncias: mede uma vez). */
const CAL = new Map<string, { pel: number; chest: number; lf: number; hs: Heading }>();

export interface OverOpts { mask?: "upper" | "all"; fadeIn?: number; fadeOut?: number; speed?: number; from?: number }

export class Animator {
  private baseMix: THREE.AnimationMixer; private overMix: THREE.AnimationMixer;
  private baseRoot = new THREE.Group(); private overRoot = new THREE.Group();
  private baseAct = new Map<string, THREE.AnimationAction>(); private overAct = new Map<string, THREE.AnimationAction>();
  /** `arm`: 0 = não é braço, 1 = esquerdo, 2 = direito (cada braço pode ser entregue à pose do herói separadamente). */
  private bones: { canon: string; bone: THREE.Object3D; b: THREE.Object3D; o: THREE.Object3D; arm: 0 | 1 | 2 }[] = [];
  private tilt: THREE.Object3D[] = []; private tiltK: number[] = [];
  private rt: Retargeter;
  /** Clipe dominante da base (maior peso). */
  private cur: string | null = null;
  /** Pesos atuais e alvos dos clipes de base: todo clipe é uma mistura contínua (nada de troca seca). */
  private mix = new Map<string, number>(); private mixT: Record<string, number> = {}; private mixFade = 0.15;
  private live = new Set<string>(); private restartN = new Set<string>();
  private tsOf = new Map<string, number>();
  /** Fase (0..1) do ciclo de passada comum a todos os clipes de andar e correr (0 = pé esquerdo no chão) e a velocidade dela (ciclos/s). */
  private gaitPhase = 0; private gaitRate = 0; private gaitW = 0;
  /** Fase em que o pé esquerdo toca o chão em cada clipe de passada. */
  private lf = new Map<string, number>();
  private ov: { name: string; act: THREE.AnimationAction; dur: number; t0: number; fi: number; fo: number; upper: boolean } | null = null;
  private masterW = 0; private masterT = 0;
  private armsOv = 0; private armsOvT = 0; private armsOvR = 0; private armsOvRT = 0;
  private clipSpeed = new Map<string, number>();
  private clipDur = new Map<string, number>();
  /** Fases (0..1) em que um pé toca o chão em cada clipe de ciclo: mínimos da altura do quadril (`hy`). */
  private contacts = new Map<string, number[]>();
  /** Inclinação vertical da mira (rad, + = olhando para cima), recuo (mola) e olhar da cabeça. */
  aimPitch = 0; private kick = 0; private kickV = 0;
  lookYaw = 0; lookPitch = 0; private lookY = 0; private lookP = 0;
  private aimS = 0;

  constructor(private inst: HeroInstance, lib: ClipLib) {
    const rt = new Retargeter(inst, lib), hero = inst.def.id; this.rt = rt;
    for (const m of rt.mapped) {
      const b = new THREE.Object3D(); b.name = m.canon; this.baseRoot.add(b);
      const o = new THREE.Object3D(); o.name = m.canon; this.overRoot.add(o);
      this.bones.push({ canon: m.canon, bone: rt.nodes[m.node].bone, b, o, arm: ARM_SET.has(m.canon) ? (m.canon.startsWith("Left") ? 1 : 2) : 0 });
    }
    this.baseMix = new THREE.AnimationMixer(this.baseRoot); this.overMix = new THREE.AnimationMixer(this.overRoot);
    const keys = Object.keys(lib.raw.clips);
    const names = new Set(keys.filter((k) => !k.includes("/")));
    for (const k of keys) if (k.startsWith(hero + "/")) names.add(k.slice(hero.length + 1));
    const keyOf = (n: string) => (lib.raw.clips[`${hero}/${n}`] ? `${hero}/${n}` : n);
    const entries: [string, string][] = [...names].map((n) => [n, keyOf(n)]);
    // espera de jogo: a de combate do herói, sem a guarda virada de lado (a original segue no lobby e no pódio)
    const idleSrc = names.has("combat_idle") ? "combat_idle" : names.has("idle") ? "idle" : "";
    if (idleSrc) entries.push(["play_idle", keyOf(idleSrc)]);
    for (const [n, key] of entries) {
      let fix: ((f: number) => FacingFix | null) | null = null;
      if (facingTarget(n, { pel: 0, chest: 0 })) {
        const ck = `${hero}/${n}`; let cal = CAL.get(ck);
        if (!cal) { const m = rt.measure(key, 24, isGaitClip(n), OVER_WINDOW[n]); if (m) { cal = m; CAL.set(ck, m); } }
        if (cal) { const c = cal; fix = (f) => facingFix(n, c, c.hs, f); if (isGaitClip(n)) this.lf.set(n, cal.lf); }
      }
      const clip = rt.clip(n, key, fix); if (!clip) continue;
      const rc = lib.raw.clips[key];
      this.clipSpeed.set(n, rc.speed); this.clipDur.set(n, clip.duration);
      if (rc.loop && rc.speed > 0.5 && rc.hy) this.contacts.set(n, footContacts(b64i16(rc.hy)));
      const ab = this.baseMix.clipAction(clip); ab.setLoop(rc.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); ab.clampWhenFinished = true; this.baseAct.set(n, ab);
      const ao = this.overMix.clipAction(clip); ao.setLoop(THREE.LoopOnce, 1); ao.clampWhenFinished = true; this.overAct.set(n, ao);
    }
    this.contacts.set("gait", [0, 0.5]);
    const byCanon = new Map(this.bones.map((x) => [x.canon, x.bone]));
    for (const [c, k] of TILT) { const b = byCanon.get(c); if (b) { this.tilt.push(b); this.tiltK.push(k); } }
    const sum = this.tiltK.reduce((a, b) => a + b, 0) || 1; this.tiltK = this.tiltK.map((k) => k / sum);
  }

  /** Depuração: para onde a pelve e o peito de cada clipe olham (graus, + = esquerda do herói), medido no esqueleto deste herói sem correção. */
  headings(): Record<string, { pel: number; chest: number }> {
    const out: Record<string, { pel: number; chest: number }> = {}, lib = this.rt.lib, hero = this.inst.def.id;
    for (const k of Object.keys(lib.raw.clips)) {
      if (k.includes("/") && !k.startsWith(hero + "/")) continue;
      const m = this.rt.measure(k, 8, false, OVER_WINDOW[k.split("/").pop()!]); if (m) out[k] = { pel: +(m.pel * 57.2958).toFixed(1), chest: +(m.chest * 57.2958).toFixed(1) };
    }
    return out;
  }

  has(name: string) { return this.baseAct.has(name); }
  get base() { return this.cur; }
  get overlay() { return this.ov?.name ?? null; }
  /** Há um clipe de uma vez só (ataque, reação) tocando por cima da base. */
  get overActive() { return !!this.ov && this.ov.act.isRunning(); }
  get active() { return this.masterT > 0 || this.masterW > 0.001; }
  /** Velocidade (m/s) que o clipe de base cobre no chão, para casar a passada com a velocidade real. */
  speedOf(name: string) { return this.clipSpeed.get(name) ?? 0; }
  durationOf(name: string) { return this.clipDur.get(name) ?? 0; }
  /** Clipe de base tocando agora ("gait" quando a passada mistura andar/correr) e as fases de contato do pé dele (vazio se não for ciclo). */
  get clipName() { return this.gaitW > 0.5 ? "gait" : this.cur; }
  contactsOf(name: string | null) { return (name && this.contacts.get(name)) || [];}
  /** Tempo normalizado (0..1) do clipe de base (na passada, a fase comum: 0 = pé esquerdo no chão). */
  get phase() {
    if (this.gaitW > 0.5) return this.gaitPhase;
    const a = this.cur ? this.baseAct.get(this.cur) : null; return a ? (a.time % a.getClip().duration) / a.getClip().duration : 0;
  }
  /** Peso total dos clipes de passada (0 a 1). */
  get gaitWeight() { return this.gaitW; }
  /** Peso atual de cada clipe de base (para medir e depurar). */
  get weights(): ReadonlyMap<string, number> { return this.mix; }

  /** 1 = o animador manda no corpo; 0 = poses procedurais do herói (voo, investida, teia). */
  setMaster(w: number) { this.masterT = w; if (w > 0 && this.masterW === 0) this.masterW = Math.min(1, this.masterW); }
  /** 1 = braços seguem a pose procedural do herói (habilidade em andamento); 0 = braços do clipe. */
  setArms(w: number, wRight = w) { this.armsOvT = w; this.armsOvRT = wRight; }

  /**
   * Um clipe de base (parado, pulo, queda, morte...). A troca é uma mistura de pesos de duração `fade`; se já está tocando só ele, só ajusta a
   * velocidade. `restart` volta o clipe ao início.
   */
  setBase(name: string, o: { fade?: number; speed?: number; sync?: boolean; restart?: boolean } = {}) {
    const next = this.baseAct.get(name); if (!next) return;
    this.tsOf.set(name, o.speed ?? 1);
    if (this.live.has(name) && !isGaitClip(name)) next.timeScale = o.speed ?? 1;
    if (o.restart) this.restartN.add(name);
    this.mixT = { [name]: 1 }; this.mixFade = o.fade ?? 0.18; this.gaitRate = 0;
    if (!this.cur) { this.cur = name; }
  }
  setBaseSpeed(s: number) { const n = this.cur; if (!n) return; this.tsOf.set(n, s); const a = this.baseAct.get(n); if (a && !isGaitClip(n)) a.timeScale = s; }

  /**
   * Locomoção por mistura: `weights` (soma 1) sobre qualquer clipe de base; os de passada andam todos na mesma fase, que avança `rate` ciclos
   * por segundo. `fade` é o tempo de um peso ir de 0 a 1 (limita o salto por quadro).
   */
  setMix(weights: Record<string, number>, fade: number, rate: number) {
    for (const k in weights) if (!this.baseAct.has(k)) { const w2 = { ...weights }; delete w2[k]; weights = w2; }
    this.mixT = weights; this.mixFade = fade; this.gaitRate = rate;
  }

  /** Avança os pesos da base e põe cada ação na fase certa. */
  private stepMix(dt: number) {
    rampWeights(this.mix, this.mixT, dt, this.mixFade);
    this.gaitPhase = (this.gaitPhase + this.gaitRate * dt) % 1;
    let best: string | null = null, bw = -1, gw = 0;
    for (const [n, w] of this.mix) {
      const act = this.baseAct.get(n); if (!act) continue;
      const gait = this.lf.has(n);
      if (!this.live.has(n) || this.restartN.has(n)) {
        act.reset(); act.enabled = true; act.setEffectiveWeight(w);
        act.timeScale = gait ? 0 : (this.tsOf.get(n) ?? 1);
        act.play(); this.live.add(n); this.restartN.delete(n);
      } else act.setEffectiveWeight(w);
      if (gait) { act.time = ((this.gaitPhase + this.lf.get(n)!) % 1) * act.getClip().duration; gw += w; }
      if (w > bw) { bw = w; best = n; }
    }
    for (const n of this.live) if (!this.mix.has(n)) { this.baseAct.get(n)?.stop(); this.live.delete(n); }
    this.gaitW = gw;
    if (best) this.cur = best;
  }

  /** Clipe de uma vez só por cima da base (tronco e braços, ou o corpo todo). */
  playOver(name: string, o: OverOpts = {}) {
    const a = this.overAct.get(name); if (!a) return;
    // tiro em rajada: repetir o mesmo clipe só recua o tempo e mantém o braço erguido
    if (this.ov && this.ov.name === name && this.ov.act.isRunning()) { this.ov.act.time = o.from ?? 0; return; }
    if (this.ov) this.ov.act.stop();
    a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.timeScale = o.speed ?? 1; a.time = o.from ?? 0; a.play();
    this.ov = { name, act: a, dur: a.getClip().duration, t0: o.from ?? 0, fi: o.fadeIn ?? 0.07, fo: o.fadeOut ?? 0.22, upper: (o.mask ?? "upper") === "upper" };
  }
  stopOver() { if (this.ov) { this.ov.act.stop(); this.ov = null; } }
  get overName() { return this.ov?.name ?? null; }
  /** Encerra a sobreposição atual com um fade curto (só visual: a simulação nem sabe dela). */
  cancelOver(fade = 0.12) { const o = this.ov; if (!o) return; const t = o.act.time; o.dur = Math.min(o.dur, t + fade); o.fo = fade; }

  /** Recuo: empurra a mira para cima e a mola devolve. */
  recoil(power = 0.07) { this.kickV += power * 14; }
  /** Olhar da cabeça (relativo ao corpo): yaw + para a esquerda do herói, pitch + para cima. */
  look(yaw: number, pitch: number) { this.lookYaw = yaw; this.lookPitch = pitch; }

  private rot(bone: THREE.Object3D, axis: THREE.Vector3, ang: number, P: THREE.Quaternion) {
    if (!bone.parent) return;
    qa.setFromAxisAngle(axis, ang); qb.copy(P).multiply(qa).multiply(qc.copy(P).invert()); // rotação do pivot expressa no mundo
    bone.parent.updateWorldMatrix(true, false);
    bone.getWorldQuaternion(qa); bone.parent.getWorldQuaternion(qc);
    qa.premultiply(qb); bone.quaternion.copy(qc.invert().multiply(qa)); bone.updateMatrixWorld(true);
  }
  private static AX = new THREE.Vector3(1, 0, 0);
  private static AY = new THREE.Vector3(0, 1, 0);

  /** Depois da pose procedural: base + sobreposição + inclinação da mira. */
  apply(dt: number) {
    const k = Math.min(1, dt / 0.15);
    this.masterW += Math.sign(this.masterT - this.masterW) * Math.min(Math.abs(this.masterT - this.masterW), k);
    this.armsOv += Math.sign(this.armsOvT - this.armsOv) * Math.min(Math.abs(this.armsOvT - this.armsOv), Math.min(1, dt / (this.armsOvT > this.armsOv ? 0.08 : 0.22)));
    this.armsOvR += Math.sign(this.armsOvRT - this.armsOvR) * Math.min(Math.abs(this.armsOvRT - this.armsOvR), Math.min(1, dt / (this.armsOvRT > this.armsOvR ? 0.1 : 0.25)));
    if (this.masterW <= 0.001) { this.masterW = 0; return; }
    this.stepMix(dt);
    if (this.live.size) this.baseMix.update(dt);
    const w = this.masterW, keepL = 1 - this.armsOv, keepR = 1 - this.armsOvR;
    for (const x of this.bones) x.bone.quaternion.slerp(x.b.quaternion, w * (x.arm === 1 ? keepL : x.arm === 2 ? keepR : 1));
    if (this.ov) {
      const ov = this.ov; this.overMix.update(dt);
      const t = ov.act.time, env = Math.max(0, Math.min(1, (t - ov.t0) / ov.fi, (ov.dur - t) / ov.fo));
      if (t >= ov.dur - 1e-3 || !ov.act.isRunning()) this.stopOver();
      else for (const x of this.bones) {
        const m = (ov.upper ? UPPER_MASK[x.canon] ?? 0 : 1) * env * w;
        if (m > 0.001) x.bone.quaternion.slerp(x.o.quaternion, m);
      }
    }
    // mira vertical, mola de recuo e olhar
    this.kickV += (-this.kick * 260 - this.kickV * 22) * dt; this.kick += this.kickV * dt;
    const f = Math.min(1, dt * 10);
    this.aimS += (this.aimPitch - this.aimS) * f; this.lookY += (this.lookYaw - this.lookY) * f; this.lookP += (this.lookPitch - this.lookP) * f;
    const P = this.inst.pivot.getWorldQuaternion(qP);
    this.inst.pivot.updateMatrixWorld(true);
    const pit = (this.aimS + this.kick) * w;
    if (Math.abs(pit) > 1e-3) for (let i = 0; i < this.tilt.length; i++) this.rot(this.tilt[i], Animator.AX, -pit * this.tiltK[i], P);
    if (Math.abs(this.lookY) + Math.abs(this.lookP) > 1e-3) {
      const head = this.tilt[this.tilt.length - 1], neck = this.tilt[this.tilt.length - 2];
      if (head && neck) {
        this.rot(neck, Animator.AY, this.lookY * 0.4 * w, P); this.rot(head, Animator.AY, this.lookY * 0.6 * w, P);
        this.rot(neck, Animator.AX, -this.lookP * 0.4 * w, P); this.rot(head, Animator.AX, -this.lookP * 0.6 * w, P);
      }
    }
  }

  dispose() { this.baseMix.stopAllAction(); this.overMix.stopAllAction(); }
}

export function attachAnimator(inst: HeroInstance): Animator | undefined {
  const lib = libV; if (!lib || inst.anim) return inst.anim;
  try { inst.anim = new Animator(inst, lib); } catch { inst.anim = undefined; }
  return inst.anim;
}
