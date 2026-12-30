import * as THREE from "three";
import type { HeroInstance } from "./AssetPipeline";

/** Direções-alvo no espaço do personagem: +x = lado esquerdo dele, +y = cima, +z = frente. */
export type V3 = [number, number, number];
export type SegKey =
  | "upperArmL" | "foreArmL" | "upperArmR" | "foreArmR"
  | "thighL" | "calfL" | "footL" | "thighR" | "calfR" | "footR";
export type PoseSpec = Partial<Record<SegKey, V3>> & { lift?: number };

interface Seg { key: SegKey; bone: THREE.Bone; child: THREE.Object3D; bindDir: THREE.Vector3; cur: THREE.Vector3 }

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _pivotQ = new THREE.Quaternion();
const _t = new THREE.Vector3();
const _inv = new THREE.Matrix4();

/** Espelha o lado esquerdo no direito (x invertido) para poses simétricas. */
export function mirror(p: PoseSpec): PoseSpec {
  const out: PoseSpec = { ...p };
  (Object.keys(p) as (keyof PoseSpec)[]).forEach((k) => {
    if (typeof k === "string" && k.endsWith("L") && p[k]) {
      const v = p[k] as V3;
      (out as Record<string, V3>)[k.slice(0, -1) + "R"] = [-v[0], v[1], v[2]];
    }
  });
  return out;
}

/**
 * Animador procedural: a cada quadro volta os ossos à pose de repouso e aponta cada segmento
 * (de cima para baixo) para a direção pedida. Não depende dos eixos locais de cada rig.
 */
export class HeroPoser {
  private segs: Seg[] = [];
  private bind = new Map<THREE.Bone, { q: THREE.Quaternion; p: THREE.Vector3 }>();
  private floorBind = 0;
  private lift = 0;
  private footOffset = 0;
  private readonly baseY: number;

  constructor(private inst: HeroInstance) {
    const r = inst.rig;
    this.baseY = inst.model.position.y;
    inst.model.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bind.set(o as THREE.Bone, { q: o.quaternion.clone(), p: o.position.clone() });
    });
    inst.pivot.updateMatrixWorld(true);
    const add = (key: SegKey, bone?: THREE.Bone, child?: THREE.Object3D) => {
      if (!bone || !child) return;
      const d = _b.setFromMatrixPosition(child.matrixWorld).sub(_a.setFromMatrixPosition(bone.matrixWorld));
      // direção em espaço do pivot (pivot sem rotação no momento do bind)
      inst.pivot.getWorldQuaternion(_pivotQ);
      d.applyQuaternion(_pivotQ.invert()).normalize();
      this.segs.push({ key, bone, child, bindDir: d.clone(), cur: d.clone() });
    };
    add("thighL", r.thighL, r.calfL); add("calfL", r.calfL, r.footL); add("footL", r.footL, r.toeL);
    add("thighR", r.thighR, r.calfR); add("calfR", r.calfR, r.footR); add("footR", r.footR, r.toeR);
    add("upperArmL", r.upperArmL, r.foreArmL); add("foreArmL", r.foreArmL, r.handL);
    add("upperArmR", r.upperArmR, r.foreArmR); add("foreArmR", r.foreArmR, r.handR);
    this.floorBind = this.lowest();
  }

  /**
   * Ponto mais baixo dos pés em espaço do PIVOT (não do mundo): assim o resultado não muda quando o herói
   * está no ar, inclinado ou girando, e só reflete o quanto as pernas dobraram.
   */
  private lowest(): number {
    const r = this.inst.rig;
    this.inst.pivot.updateMatrixWorld(true);
    _inv.copy(this.inst.pivot.matrixWorld).invert();
    let m = Infinity;
    for (const b of [r.footL, r.footR, r.toeL, r.toeR]) if (b) { b.getWorldPosition(_t).applyMatrix4(_inv); m = Math.min(m, _t.y); }
    return m;
  }

  pose(spec: PoseSpec, dt: number, breath = 0, pre?: () => void) {
    const k = 1 - Math.exp(-14 * dt);
    const { pivot, model } = this.inst;
    // 1) repouso
    for (const [b, d] of this.bind) { b.quaternion.copy(d.q); b.position.copy(d.p); }
    model.position.y = this.baseY;
    pivot.updateMatrixWorld(true);
    pre?.(); // movimento de tronco, cabeça e tecidos entra aqui: os membros miram a partir dele
    pivot.updateMatrixWorld(true);
    pivot.getWorldQuaternion(_pivotQ);

    // 2) cada segmento aponta para o alvo (suavizado)
    for (const s of this.segs) {
      const want = spec[s.key];
      const tgt = want ? _a.set(want[0], want[1], want[2]).normalize() : _a.copy(s.bindDir);
      if (s.key.startsWith("foreArm") || s.key.startsWith("upperArm")) tgt.y += breath * 0.02;
      s.cur.lerp(tgt, k).normalize();

      s.bone.getWorldPosition(_t);
      _b.setFromMatrixPosition(s.child.matrixWorld).sub(_t).normalize();
      _a.copy(s.cur).applyQuaternion(_pivotQ);
      _q.setFromUnitVectors(_b, _a);
      s.bone.getWorldQuaternion(_wq);
      _wq.premultiply(_q);
      (s.bone.parent as THREE.Object3D).getWorldQuaternion(_pq);
      s.bone.quaternion.copy(_pq.invert().multiply(_wq));
      s.bone.updateMatrixWorld(true);
    }

    // 2b) animações do Mixamo por cima (pernas, tronco, cabeça; braços quando a habilidade não manda neles)
    this.inst.anim?.apply(dt);

    // 3) pés no chão: o corpo desce o quanto as pernas dobraram
    const want = (spec.lift ?? 0) + breath * 0.006;
    this.lift += (want - this.lift) * k;
    const drop = this.lowest() - this.floorBind;
    this.footOffset += (drop - this.footOffset) * k;
    model.position.y = this.baseY - this.footOffset + this.lift;
    pivot.updateMatrixWorld(true);

    // 4) clipe do AnimationMixer por cima (balanço do Homem-Aranha etc.)
    if (this.inst.layer.active) { this.inst.layer.apply(dt); pivot.updateMatrixWorld(true); }
  }
}
