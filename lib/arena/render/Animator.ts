import * as THREE from "three";
import type { HeroInstance } from "./AssetPipeline";
import type { HeroId } from "../core/types";
import { footContacts } from "../audio/mix.ts";
import { eixoDoCabo } from "./hammerGrip.ts";
import { alignPhase, dirWeights, LOCO_MEMBERS, memberWeights } from "./locoBlend.ts";
import { OVER_WINDOW, circMean, facingFix, facingTarget, type FacingFix, type Heading } from "./clipFacing.ts";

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

export const GROUP = "mv";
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

/** Optimus (Bayformers 2007): ossos `bn_*` (normalizados: `bnlupperarm01`...); não tem Spine/Spine1/ToeBase (o peito é um osso só) nem clavícula separada. */
const BN_PART: Record<string, string> = { Shoulder: "shoulder01", Arm: "upperarm01", ForeArm: "forearm01", Hand: "wrist01", UpLeg: "thigh01", Leg: "knee01", Foot: "foot01", ToeBase: "toe01" };
const BN_CORE: Record<string, string> = { Hips: "bnpelvis01", Spine: "bnsemosso", Spine1: "bnsemosso", Spine2: "bnchest01", Neck: "bnneck01", Head: "bnhead01" };
export function boneName(hero: HeroId, canon: string): string {
  const side = /^(Left|Right)(.+)$/.exec(canon);
  switch (hero) {
    case "optimus": return side ? "bn" + (side[1] === "Left" ? "l" : "r") + BN_PART[side[2]] : BN_CORE[canon]; // os ossos do mapa vêm normalizados (sem "_")
    case "bastiao":
    case "estrondo": return "mixamorig" + canon.toLowerCase();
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
const ARM_SPREAD: Record<string, number> = { LeftArm: 0.34, RightArm: 0.34, LeftForeArm: 0.22, RightForeArm: 0.22 }; // deslocamento lateral da direção do osso (≈ 20° e 13°)
const BASE_ONLY = new Set(["LeftHand", "RightHand", "LeftToeBase", "RightToeBase"]);

/**
 * Posições do martelo do Estrondo fora dos golpes. Antes o braço direito pendia e a cabeça do martelo apontava para o chão;
 * agora a cabeça fica sempre para cima. Direções no mundo do personagem (de frente = +z, esquerda = +x, então a direita é -x):
 * `arm` = ombro->cotovelo, `fore` = cotovelo->punho, `shaft` = para onde aponta o cabo (rumo à cabeça).
 * a: em pé à frente do quadril (padrão, andando e em guarda); b: apoiado no ombro; c: pronto, à frente.
 */
export const HAMMER_POSES: Record<string, { arm: [number, number, number]; fore: [number, number, number]; shaft: [number, number, number] }> = {
  a: { arm: [-0.28, -0.78, 0.3], fore: [-0.1, 0.12, 0.99], shaft: [0.05, 1, 0.2] },
  b: { arm: [-0.5, -0.5, 0.05], fore: [0.35, 0.85, 0.2], shaft: [0.1, 0.6, -0.8] },
  c: { arm: [-0.32, -0.55, 0.78], fore: [-0.05, 0.35, 0.94], shaft: [0, 1, 0.05] },
};
/** Clipes em que o martelo só acompanha o corpo (os golpes, o raio e a vitória usam o braço do clipe). */
const HAMMER_UP_KEYS = /(^|\/)(combat_idle|lobby_idle|idle|mv_[a-z]+_[a-z]|walk|run|sprint|strafe_[a-z_]+|run_back|walk_back|jump|fall|land|land_hard)$/;
/** Quanto da pose substitui o balanço de braço do clipe (1 = pose fixa). Andando sobra um pouco de balanço. */
const HAMMER_BLEND = 0.88;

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
export class Retargeter {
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
  private hipsNode = -1; private spread = false;
  private hp: (typeof HAMMER_POSES)[string] | null = null; private cabo: THREE.Vector3 | null = null; private armL: THREE.Vector3 | null = null; private hpFore = new THREE.Vector3();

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
        if (this.spread && ARM_SPREAD[nd.canon]) vb.x += ARM_SPREAD[nd.canon] * (nd.canon.startsWith("Left") ? 1 : -1), vb.normalize();
        if (this.hp && this.cabo && this.armL && (nd.canon === "RightArm" || nd.canon === "RightForeArm")) {
          const t = nd.canon === "RightArm" ? this.hp.arm : this.hp.fore;
          vb.lerp(va.set(t[0], t[1], t[2]).normalize(), HAMMER_BLEND).normalize();
          if (nd.canon === "RightForeArm") this.hpFore.copy(vb);
        }
        va.copy(nd.dirLocal).applyQuaternion(base);               // direção atual (mundo)
        res.copy(qa.setFromUnitVectors(va, vb)).multiply(base);
      } else if (this.hp && this.cabo && this.armL && nd.canon === "RightHand") {
          // a mão gira para o cabo apontar para a pose pedida: o eixo dos dedos segue o antebraço e o cabo fica ⟂ a ele
          const F = this.hpFore.clone().normalize(), S = va.set(this.hp.shaft[0], this.hp.shaft[1], this.hp.shaft[2]).clone();
          S.addScaledVector(F, -S.dot(F)).normalize();
          const Y = this.armL ?? new THREE.Vector3(0, 1, 0), L2 = this.cabo.clone().addScaledVector(Y, -this.cabo.dot(Y)).normalize(), L3 = new THREE.Vector3().crossVectors(Y, L2);
          const W3 = new THREE.Vector3().crossVectors(F, S);
          const mL = new THREE.Matrix4().makeBasis(L2, Y, L3), mW = new THREE.Matrix4().makeBasis(S, F, W3);
          const R = new THREE.Quaternion().setFromRotationMatrix(mW.multiply(mL.transpose()));
          res.copy(base).slerp(R, HAMMER_BLEND);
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
  measure(key: string, frames: number, win?: [number, number]): { pel: number; chest: number; hs: Heading } | null {
    const rc = this.lib.raw.clips[key], data = this.lib.q.get(key); if (!rc || !data) return null;
    const n = rc.n, inst = this.inst;
    const get = (c: string) => this.nodes.find((x) => x.canon === c)?.bone;
    const aL = get("LeftArm"), aR = get("RightArm"), tL = get("LeftUpLeg"), tR = get("RightUpLeg");
    if (!aL || !aR || !tL || !tR) return null;
    const f0 = win ? Math.max(0, Math.floor(win[0] * rc.fps)) : 0, f1 = win ? Math.min(n - 1, Math.max(f0, Math.ceil(win[1] * rc.fps))) : n - 1;
    const step = Math.max(1, Math.floor((f1 - f0 + 1) / frames));
    const pel: number[] = [], che: number[] = [], fr: number[] = [];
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
    }
    for (const nd of this.nodes) nd.bone.quaternion.copy(nd.restLocal); // volta ao repouso (é dele que sai o resto)
    inst.pivot.updateMatrixWorld(true);
    const wr = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    return {
      pel: wr(circMean(pel) - restPel), chest: wr(circMean(che) - restChest),       hs: { frames: fr, pel: pel.map((x) => wr(x - restPel)), chest: che.map((x) => wr(x - restChest)) },
    };
  }

  /** Um clipe -> THREE.AnimationClip com as rotações locais dos ossos do herói (trilhas pelo nome canônico). */
  clip(name: string, key: string, fix?: ((f: number) => FacingFix | null) | null, hammerPose = "a"): THREE.AnimationClip | null {
    const rc = this.lib.raw.clips[key], data = this.lib.q.get(key); if (!rc || !data) return null;
    // martelo do Estrondo: nos clipes de corpo o braço direito segura a pose pedida (ver HAMMER_POSES)
    this.hp = this.inst.def.id === "estrondo" && this.inst.hammer && HAMMER_UP_KEYS.test(key) ? HAMMER_POSES[hammerPose] : null;
    this.cabo = this.hp ? eixoDoCabo(this.inst) : null; // eixo do cabo no osso da mão
    this.armL = null;
    if (this.hp) {
      // direção do braço no espaço da mão (o antebraço apontando para a mão, em repouso): os rigs não usam o mesmo eixo para "ao longo do osso"
      const hn = this.nodes.find((n) => n.canon === "RightHand"), fn = this.nodes.find((n) => n.canon === "RightForeArm");
      if (hn && fn) { this.inst.model.updateMatrixWorld(true); this.armL = hn.bone.getWorldPosition(new THREE.Vector3()).sub(fn.bone.getWorldPosition(new THREE.Vector3())).normalize().applyQuaternion(hn.restWorld.clone().invert()); }
    }
    const n = rc.n;
    // Homem-Aranha parado: o modelo é estreito nos ombros e a mão cairia dentro da coxa; os braços se afastam um pouco do tronco
    this.spread = this.inst.def.id === "tecelao" && /(^|\/)(idle|lobby_idle|combat_idle)$/.test(key);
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
const CAL = new Map<string, { pel: number; chest: number; hs: Heading }>();

const gp = new THREE.Vector3();
export interface OverOpts { mask?: "upper" | "all"; fadeIn?: number; fadeOut?: number; speed?: number; from?: number }

export class Animator {
  private baseMix: THREE.AnimationMixer; private overMix: THREE.AnimationMixer;
  private baseRoot = new THREE.Group(); private overRoot = new THREE.Group();
  private baseAct = new Map<string, THREE.AnimationAction>(); private overAct = new Map<string, THREE.AnimationAction>();
  private bones: { canon: string; bone: THREE.Object3D; b: THREE.Object3D; o: THREE.Object3D; arm: 0 | 1 | 2 }[] = [];
  private tilt: THREE.Object3D[] = []; private tiltK: number[] = [];
  private cur: string | null = null;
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
  /** Mistura de locomoção em 8 direções (ver locoBlend.ts): todos os clipes `mv_*` tocam juntos, com pesos contínuos. */
  private grp: { acts: THREE.AnimationAction[]; dur: number[]; stride: number[]; align: number[]; phase: number; dir: { f: number; b: number; l: number; r: number }; theta: number; sp: number; w: number[] } | null = null;
  private gW = 0; private gT = 0; private gRate = 5;

  private rt: Retargeter;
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
    const entries: [string, string, string][] = [...names].map((n) => [n, keyOf(n), "a"]);
    // espera de jogo: a de combate do herói, sem a guarda virada de lado (a original segue no lobby e no pódio)
    const idleSrc = names.has("combat_idle") ? "combat_idle" : names.has("idle") ? "idle" : "";
    if (idleSrc) entries.push(["play_idle", keyOf(idleSrc), "a"]);
    // Estrondo: variações da postura parada com o martelo para cima (b: no ombro, c: pronto à frente); os outros heróis não têm
    if (hero === "estrondo") for (const n of ["lobby_idle", "combat_idle"]) for (const v of ["b", "c"]) if (names.has(n)) entries.push([`${n}_${v}`, keyOf(n), v]);
    for (const [n, key, pose] of entries) {
      let fix: ((f: number) => FacingFix | null) | null = null;
      if (facingTarget(n, { pel: 0, chest: 0 })) {
        const ck = `${hero}/${n}`; let cal = CAL.get(ck);
        if (!cal) { const m = rt.measure(key, 24, OVER_WINDOW[n]); if (m) { cal = m; CAL.set(ck, m); } }
        if (cal) { const c = cal; fix = (f) => facingFix(n, c, c.hs, f); }
      }
      const clip = rt.clip(n, key, fix, pose); if (!clip) continue;
      const rc = lib.raw.clips[key];
      this.clipSpeed.set(n, rc.speed); this.clipDur.set(n, clip.duration);
      if (rc.loop && rc.speed > 0.5 && rc.hy) this.contacts.set(n, footContacts(b64i16(rc.hy)));
      const ab = this.baseMix.clipAction(clip); ab.setLoop(rc.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); ab.clampWhenFinished = true; this.baseAct.set(n, ab);
      const ao = this.overMix.clipAction(clip); ao.setLoop(THREE.LoopOnce, 1); ao.clampWhenFinished = true; this.overAct.set(n, ao);
    }
    const byCanon = new Map(this.bones.map((x) => [x.canon, x.bone]));
    for (const [c, k] of TILT) { const b = byCanon.get(c); if (b) { this.tilt.push(b); this.tiltK.push(k); } }
    const sum = this.tiltK.reduce((a, b) => a + b, 0) || 1; this.tiltK = this.tiltK.map((k) => k / sum);
    this.buildGroup(lib);
  }

  /** Depuração: para onde a pelve e o peito de cada clipe olham (graus, + = esquerda do herói), medido no esqueleto deste herói sem correção. */
  headings(): Record<string, { pel: number; chest: number }> {
    const out: Record<string, { pel: number; chest: number }> = {}, lib = this.rt.lib, hero = this.inst.def.id;
    for (const k of Object.keys(lib.raw.clips)) {
      if (k.includes("/") && !k.startsWith(hero + "/")) continue;
      const m = this.rt.measure(k, 8, OVER_WINDOW[k.split("/").pop()!]); if (m) out[k] = { pel: +(m.pel * 57.2958).toFixed(1), chest: +(m.chest * 57.2958).toFixed(1) };
    }
    return out;
  }

  private buildGroup(lib: ClipLib) {
    if (!LOCO_MEMBERS.every((n) => this.baseAct.has(n))) return;
    const K = lib.raw.ossos.length;
    const legs = ["LeftUpLeg", "LeftLeg", "RightUpLeg", "RightLeg"].map((c) => lib.raw.ossos.indexOf(c)).filter((i) => i >= 0);
    const hero = this.inst.def.id, key = (n: string) => (lib.raw.clips[`${hero}/${n}`] ? `${hero}/${n}` : n); // o herói pode ter o próprio conjunto
    const ref = lib.q.get(key("mv_run_f"))!, nRef = lib.raw.clips[key("mv_run_f")].n;
    const acts: THREE.AnimationAction[] = [], dur: number[] = [], stride: number[] = [], align: number[] = [];
    for (const n of LOCO_MEMBERS) {
      const a = this.baseAct.get(n)!, rc = lib.raw.clips[key(n)];
      a.enabled = false; a.timeScale = 0; a.weight = 0; a.play();
      acts.push(a); dur.push(this.clipDur.get(n) ?? rc.dur); stride.push(Math.max(0.2, rc.speed * rc.dur));
      align.push(n === "mv_run_f" ? 0 : alignPhase(ref, nRef, lib.q.get(key(n))!, rc.n, K, legs));
    }
    this.grp = { acts, dur, stride, align, phase: 0, dir: { f: 1, b: 0, l: 0, r: 0 }, theta: 0, sp: 0, w: LOCO_MEMBERS.map(() => 0) };
  }

  /** Direção (rad, 0 = frente, + = esquerda, ±PI = trás) e velocidade (m/s) do movimento, para a mistura de locomoção. */
  setLoco(theta: number, sp: number) { if (this.grp) { this.grp.theta = theta; this.grp.sp = sp; } }

  private stepGroup(dt: number) {
    const g = this.grp; if (!g) return;
    this.gW += Math.sign(this.gT - this.gW) * Math.min(Math.abs(this.gT - this.gW), this.gRate * dt);
    if (this.gW <= 0.001 && this.gT === 0) { this.gW = 0; for (const a of g.acts) { a.enabled = false; a.weight = 0; } return; }
    // direção suavizada: apertar/soltar uma tecla troca os pesos em ~70 ms, sem salto
    const want = dirWeights(g.theta), k = Math.min(1, dt * 14);
    g.dir.f += (want.f - g.dir.f) * k; g.dir.b += (want.b - g.dir.b) * k; g.dir.l += (want.l - g.dir.l) * k; g.dir.r += (want.r - g.dir.r) * k;
    const t = g.dir.f + g.dir.b + g.dir.l + g.dir.r || 1; const d = { f: g.dir.f / t, b: g.dir.b / t, l: g.dir.l / t, r: g.dir.r / t };
    g.w = memberWeights(d, g.sp);
    // passada: a mistura percorre `sp` metros por segundo, então a fase avança sp / (comprimento médio da passada)
    let stride = 0; for (let i = 0; i < g.w.length; i++) stride += g.w[i] * g.stride[i];
    g.phase = (g.phase + Math.min(2.6, Math.max(0, g.sp) / Math.max(0.3, stride)) * dt) % 1;
    for (let i = 0; i < g.acts.length; i++) {
      const a = g.acts[i], w = g.w[i] * this.gW;
      a.weight = w; a.enabled = w > 0.002;
      if (a.enabled) a.time = ((g.phase + g.align[i]) % 1) * g.dur[i];
    }
  }

  has(name: string) { return name === GROUP ? !!this.grp : this.baseAct.has(name); }
  get base() { return this.cur; }
  /** Diagnóstico: ações da base com peso efetivo, habilitadas, e os pesos da mistura de locomoção. */
  debug() { const o: Record<string, string> = {}; for (const [n, a] of this.baseAct) if (a.isScheduled() && a.enabled && a.getEffectiveWeight() > 0.001) o[n] = `${a.getEffectiveWeight().toFixed(2)}${a.enabled ? "E" : "-"}${a.isRunning() ? "R" : "-"}@${a.time.toFixed(2)}`; return { acts: o, gW: +this.gW.toFixed(2), gT: this.gT, master: +this.masterW.toFixed(2), cur: this.cur }; }
  get overlay() { return this.ov?.name ?? null; }
  /** Há um clipe de uma vez só (ataque, reação) tocando por cima da base. */
  get overActive() { return !!this.ov && this.ov.act.isRunning(); }
  get active() { return this.masterT > 0 || this.masterW > 0.001; }
  /** Velocidade (m/s) que o clipe de base cobre no chão, para casar a passada com a velocidade real. */
  speedOf(name: string) { return this.clipSpeed.get(name) ?? 0; }
  durationOf(name: string) { return this.clipDur.get(name) ?? 0; }
  /** Clipe de base tocando agora e as fases de contato do pé dele (vazio se não for ciclo de andar/correr). */
  get clipName() { return this.cur; }
  contactsOf(name: string | null) { return (name && this.contacts.get(name === GROUP ? "mv_run_f" : name)) || [];}
  /** Tempo normalizado (0..1) do clipe de base. */
  get phase() { if (this.cur === GROUP && this.grp) return this.grp.phase; const a = this.cur ? this.baseAct.get(this.cur) : null; return a ? (a.time % a.getClip().duration) / a.getClip().duration : 0; }

  /** 1 = o animador manda no corpo; 0 = poses procedurais do herói (voo, investida, teia). */
  setMaster(w: number) { this.masterT = w; if (w > 0 && this.masterW === 0) this.masterW = Math.min(1, this.masterW); }
  /** 1 = braços seguem a pose procedural do herói (habilidade em andamento); 0 = braços do clipe. */
  setArms(w: number, wRight = w) { this.armsOvT = w; this.armsOvRT = wRight; }
  /** Quanto dos braços está vindo da pose procedural agora (0 = tudo do clipe, 1 = tudo procedural). */
  get armsBlend() { return Math.max(this.armsOv, this.armsOvR); }

  /** Máquina de estados da base: `crossFadeTo` com casamento de fase entre ciclos de passada. */
  /** `from`: segundo do clipe onde começa (pula a preparação de um salto, por exemplo). */
  setBase(name: string, o: { fade?: number; speed?: number; sync?: boolean; restart?: boolean; from?: number } = {}) {
    const fade = o.fade ?? 0.18;
    const prevName = this.cur;
    const prev = prevName && prevName !== GROUP ? this.baseAct.get(prevName)! : null;
    if (name === GROUP) {
      if (!this.grp || prevName === GROUP) return;
      if (prev) prev.fadeOut(fade);
      this.gT = 1; this.gRate = 1 / Math.max(0.02, fade); this.cur = GROUP; return;
    }
    const next = this.baseAct.get(name); if (!next) return;
    if (prevName === name) { next.timeScale = o.speed ?? 1; if (o.restart) { next.reset(); if (o.from) next.time = o.from; next.play(); } return; }
    next.reset(); next.enabled = true; next.timeScale = o.speed ?? 1; next.setEffectiveWeight(1);
    if (prev && o.sync) next.time = (prev.time % prev.getClip().duration) / prev.getClip().duration * next.getClip().duration;
    if (o.from) next.time = o.from;
    next.play();
    if (prev) prev.crossFadeTo(next, fade, false);
    // fadeIn multiplica o peso-base: com ele em 0 o clipe nunca ganhava peso e o corpo ficava sem pose (afundava no chão ao parar)
    else if (prevName === GROUP) { next.setEffectiveWeight(1); next.fadeIn(fade); this.gT = 0; this.gRate = 1 / Math.max(0.02, fade); }
    this.cur = name;
  }
  setBaseSpeed(s: number) { const a = this.cur && this.cur !== GROUP ? this.baseAct.get(this.cur) : null; if (a) a.timeScale = s; }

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
    if (this.masterW <= 0.001) { this.masterW = 0; return; }
    this.stepGroup(dt);
    if (this.cur) this.baseMix.update(dt);
    this.armsOvR += Math.sign(this.armsOvRT - this.armsOvR) * Math.min(Math.abs(this.armsOvRT - this.armsOvR), Math.min(1, dt / (this.armsOvRT > this.armsOvR ? 0.1 : 0.25)));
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
    if (this.ov && !this.ov.upper) this.keepAboveGround();
  }

  /**
   * Clipes de corpo inteiro que giram o quadril (giro no chão, mortal) não carregam a altura do quadril: o corpo de cabeça para baixo
   * afundava no piso. Mede o osso mais baixo e, se passou do chão, ergue o quadril pelo mesmo tanto.
   */
  private keepAboveGround() {
    const hips = this.bones.find((x) => x.canon === "Hips")?.bone; if (!hips?.parent) return;
    this.inst.pivot.updateMatrixWorld(true);
    const ground = this.inst.pivot.getWorldPosition(gp).y; let low = Infinity;
    for (const x of this.bones) { x.bone.getWorldPosition(gp); if (gp.y < low) low = gp.y; }
    const lift = ground + 0.07 - low; if (lift <= 0.002) return;
    hips.getWorldPosition(gp); gp.y += lift; hips.parent.worldToLocal(gp); hips.position.copy(gp); hips.updateMatrixWorld(true);
  }

  dispose() { this.baseMix.stopAllAction(); this.overMix.stopAllAction(); }
}

export function attachAnimator(inst: HeroInstance): Animator | undefined {
  const lib = libV; if (!lib || inst.anim) return inst.anim;
  try { inst.anim = new Animator(inst, lib); } catch { inst.anim = undefined; }
  return inst.anim;
}
