import * as THREE from "three";
import type { Combatant } from "../core/kit";
import type { HeroInstance } from "./AssetPipeline";
import type { LocoBrain } from "./locoBrain";

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const A = new THREE.Vector3(), B = new THREE.Vector3();
const DEG = 180 / Math.PI;

/** Para onde um par esquerda/direita de ossos "olha" no espaço do pivô (0 = +z, + = esquerda do herói). */
function headingOf(inst: HeroInstance, l: THREE.Object3D, r: THREE.Object3D): number {
  l.getWorldPosition(A); r.getWorldPosition(B); inst.pivot.worldToLocal(A); inst.pivot.worldToLocal(B); A.sub(B);
  return Math.atan2(-A.z, A.x);
}
/** O mesmo no repouso (pose de montagem do esqueleto): o modelo pode ter ombros e quadris levemente assimétricos. */
const restCache = new WeakMap<HeroInstance, { pel: number; chest: number }>();
function restHeading(inst: HeroInstance) {
  let r = restCache.get(inst);
  if (r) return r;
  const sk = inst.skinned[0]?.skeleton, pos = (b?: THREE.Bone) => { const i = b && sk ? sk.bones.indexOf(b) : -1; return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk!.boneInverses[i].clone().invert()); };
  const rg = inst.rig, h = (l?: THREE.Bone, rr?: THREE.Bone) => { const a = pos(l), b = pos(rr); return a && b ? Math.atan2(-(a.z - b.z), a.x - b.x) : 0; };
  r = { pel: h(rg.thighL, rg.thighR), chest: h(rg.upperArmL, rg.upperArmR) };
  restCache.set(inst, r);
  return r;
}

/**
 * Medição para os scripts de verificação (só roda sob demanda, nunca no laço normal): graus de giro da pelve e do peito em relação à mira
 * (c.yaw; 0 = olhando exatamente para onde o jogador mira, + = esquerda do herói), o rumo do deslocamento e a posição dos pés no mundo.
 */
export function probeBody(inst: HeroInstance, c: Combatant, brain: LocoBrain) {
  inst.pivot.updateMatrixWorld(true);
  const r = inst.rig, rest = restHeading(inst);
  const extra = wrap(inst.pivot.rotation.y - Math.PI - c.yaw);
  const deg = (x: number) => +(wrap(x) * DEG).toFixed(1);
  const sp = Math.hypot(c.vel.x, c.vel.z);
  const an = inst.anim;
  const wts = (an as unknown as { weights?: ReadonlyMap<string, number> } | undefined)?.weights;
  const ok = r.thighL && r.thighR && r.upperArmL && r.upperArmR;
  return {
    pivot: deg(extra),
    chest: ok ? deg(headingOf(inst, r.upperArmL!, r.upperArmR!) - rest.chest + extra) : null,
    pelvis: ok ? deg(headingOf(inst, r.thighL!, r.thighR!) - rest.pel + extra) : null,
    move: sp > 0.3 ? deg(Math.atan2(-c.vel.x, -c.vel.z) - c.yaw) : null, speed: +sp.toFixed(2),
    clip: an?.base ?? null, over: an?.overName ?? null, phase: an ? +an.phase.toFixed(3) : 0, grounded: c.grounded,
    w: wts ? Object.fromEntries([...wts].map(([k, v]) => [k, +v.toFixed(3)])) : null,
    fp: footPos(r.footL, r.footR),
    yawOffset: deg(brain.yawOffset),
  };
}
const footPos = (l?: THREE.Object3D, r?: THREE.Object3D) => {
  if (!l || !r) return null;
  l.getWorldPosition(A); const out = [A.x, A.y, A.z]; r.getWorldPosition(A); out.push(A.x, A.y, A.z);
  return out.map((x) => +x.toFixed(3));
};
