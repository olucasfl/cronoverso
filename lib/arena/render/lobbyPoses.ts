import * as THREE from "three";
import type { HeroId } from "../core/types";
import type { HeroInstance } from "./AssetPipeline";
import { mirror, type PoseSpec } from "./Rig";

/** Poses do palco do lobby (o combate de verdade usa as poses do Marco 2). Direções: +x lado esquerdo dele, +y cima, +z frente. */
const POSES: Record<HeroId, PoseSpec> = {
  // Paira com as duas palmas à frente, como na arte de seleção.
  armadura: {
    ...mirror({
      upperArmL: [0.62, -0.28, 0.55], foreArmL: [0.2, 0.02, 1],
      thighL: [0.1, -1, 0.04], calfL: [0.06, -1, -0.12], footL: [0, -0.18, 1],
    }),
    upperArmR: [-0.5, -0.35, 0.7], foreArmR: [-0.05, 0.12, 1],
    lift: 0.16,
  },
  // Agachado, pronto para saltar: perna de trás esticada, mão da frente solta.
  tecelao: {
    upperArmL: [0.5, -0.55, 0.45], foreArmL: [0.18, -0.2, 0.96],
    upperArmR: [-0.42, -0.8, -0.2], foreArmR: [-0.12, -0.5, -0.86],
    thighL: [0.34, -0.72, 0.6], calfL: [0.1, -0.82, -0.56], footL: [0, -0.15, 1],
    thighR: [-0.3, -0.86, -0.4], calfR: [-0.1, -0.78, -0.62], footR: [0, -0.2, 1],
  },
  // Guarda alta: escudo à frente no braço esquerdo, punho direito armado.
  bastiao: {
    upperArmL: [0.42, -0.6, 0.62], foreArmL: [0.02, 0.5, 0.86],
    upperArmR: [-0.32, -0.78, 0.38], foreArmR: [-0.1, 0.3, 0.95],
    thighL: [0.2, -0.97, 0.14], calfL: [0.1, -0.9, -0.4], footL: [0, -0.15, 1],
    thighR: [-0.16, -0.95, -0.28], calfR: [-0.06, -0.98, -0.2], footR: [0, -0.1, 1],
  },
  // Postura firme: martelo na mão direita, braço esquerdo cruzado.
  estrondo: {
    upperArmL: [0.28, -0.82, 0.3], foreArmL: [-0.5, -0.25, 0.83],
    upperArmR: [-0.3, -0.93, 0.08], foreArmR: [-0.1, -0.82, 0.55],
    thighL: [0.14, -1, 0.02], calfL: [0.08, -1, -0.1], footL: [0, -0.15, 1],
    thighR: [-0.14, -1, 0.02], calfR: [-0.08, -1, -0.1], footR: [0, -0.15, 1],
  },
};

export function lobbyPose(id: HeroId): PoseSpec { return POSES[id]; }

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _n = new THREE.Vector3();
const _e = new THREE.Vector3();
const _h = new THREE.Vector3();
const _pq = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

/** Põe o escudo no antebraço esquerdo e o martelo na mão direita (props soltos dos ossos, para poder escondê-los). */
export function placeProps(inst: HeroInstance, shieldFace: [number, number, number] = [0.45, 0.1, 0.89], hammerDir: [number, number, number] = [-0.12, -0.93, 0.3]) {
  inst.pivot.getWorldQuaternion(_pq);
  if (inst.shield && inst.rig.foreArmL && inst.rig.handL) {
    inst.rig.foreArmL.getWorldPosition(_e);
    inst.rig.handL.getWorldPosition(_h);
    _p.copy(_e).add(_h).multiplyScalar(0.5);
    _n.set(...shieldFace).normalize().applyQuaternion(_pq);
    _p.addScaledVector(_n, 0.13);
    _m.lookAt(_n, ZERO, UP);
    _q.setFromRotationMatrix(_m);
    inst.pivot.worldToLocal(_p);
    inst.shield.position.copy(_p);
    inst.shield.quaternion.copy(_pq.clone().invert()).multiply(_q);
  }
  if (inst.hammer && inst.rig.handR) {
    inst.rig.handR.getWorldPosition(_p);
    _n.set(...hammerDir).normalize().applyQuaternion(_pq);
    _q.setFromUnitVectors(Y, _n);
    // a mão segura perto da ponta do cabo: a origem do martelo fica mais para o lado da cabeça
    _p.addScaledVector(_n, 0.2);
    inst.pivot.worldToLocal(_p);
    inst.hammer.position.copy(_p);
    inst.hammer.quaternion.copy(_pq.clone().invert()).multiply(_q);
  }
}
