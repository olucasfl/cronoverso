import * as THREE from "three";
import { prenderMartelo } from "./hammerGrip.ts";
import type { HeroId } from "../core/types";
import type { HeroInstance } from "./AssetPipeline";
import { mirror, type PoseSpec } from "./Rig";

/** Poses do palco do lobby (o combate de verdade usa as poses do Marco 2). Direções: +x lado esquerdo dele, +y cima, +z frente. */
const POSES: Record<HeroId, PoseSpec> = {
  // Paira de leve, braços soltos ao lado do corpo com os cotovelos um pouco dobrados.
  armadura: {
    ...mirror({
      upperArmL: [0.24, -0.95, 0.08], foreArmL: [0.14, -0.6, 0.78],
      thighL: [0.08, -1, 0.03], calfL: [0.05, -1, -0.1], footL: [0, -0.2, 1],
    }),
    lift: 0.1,
  },
  // Prontidão ágil: pernas levemente abertas, braços baixos e dobrados.
  tecelao: {
    ...mirror({ upperArmL: [0.3, -0.92, 0.12], foreArmL: [0.16, -0.58, 0.8] }),
    thighL: [0.3, -0.9, 0.3], calfL: [0.12, -0.92, -0.36], footL: [0, -0.15, 1],
    thighR: [-0.26, -0.93, -0.2], calfR: [-0.1, -0.9, -0.42], footR: [0, -0.18, 1],
  },
  // Guarda baixa: escudo no antebraço esquerdo à frente do corpo, punho direito perto do quadril.
  bastiao: {
    upperArmL: [0.3, -0.92, 0.12], foreArmL: [0.1, -0.4, 0.91],
    upperArmR: [-0.22, -0.95, 0.06], foreArmR: [-0.1, -0.6, 0.79],
    thighL: [0.16, -0.98, 0.1], calfL: [0.08, -0.95, -0.3], footL: [0, -0.15, 1],
    thighR: [-0.14, -0.97, -0.14], calfR: [-0.06, -0.98, -0.18], footR: [0, -0.1, 1],
  },
  // Postura firme: martelo pendurado na mão direita, braço esquerdo relaxado.
  optimus: {
    upperArmL: [0.3, -0.93, 0.1], foreArmL: [0.15, -0.8, 0.55], upperArmR: [-0.3, -0.93, 0.1], foreArmR: [-0.15, -0.8, 0.55],
    thighL: [0.16, -0.99, 0.02], calfL: [0.08, -1, -0.08], footL: [0, -0.15, 1], thighR: [-0.16, -0.99, 0.02], calfR: [-0.08, -1, -0.08], footR: [0, -0.15, 1],
  },
  // Parado e pesado: braços longe do tronco, pernas abertas.
  colosso: {
    upperArmL: [0.55, -0.82, 0.12], foreArmL: [0.3, -0.7, 0.6], upperArmR: [-0.55, -0.82, 0.12], foreArmR: [-0.3, -0.7, 0.6],
    thighL: [0.22, -0.97, 0.02], calfL: [0.12, -1, -0.1], footL: [0, -0.15, 1], thighR: [-0.22, -0.97, 0.02], calfR: [-0.12, -1, -0.1], footR: [0, -0.15, 1],
  },
  estrondo: {
    upperArmL: [0.26, -0.95, 0.1], foreArmL: [0.12, -0.62, 0.78],
    upperArmR: [-0.26, -0.95, 0.06], foreArmR: [-0.1, -0.85, 0.5],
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
const _f = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

/** Põe o escudo no antebraço esquerdo e o martelo na mão direita (props soltos dos ossos, para poder escondê-los). */
/** Direção do cabo (rumo à cabeça) por postura do Estrondo no lobby: sempre para cima, nunca para o chão. a: em pé ao lado; b: no ombro; c: pronto à frente. */
const HAMMER_DIRS: Record<string, [number, number, number]> = { a: [0.1, 0.96, 0.25], b: [0.15, 0.62, -0.77], c: [0.05, 0.93, 0.36] };
export function placeProps(inst: HeroInstance, shieldFace: [number, number, number] = [0.45, 0.1, 0.89], hammerDir?: [number, number, number]) {
  hammerDir ??= HAMMER_DIRS[(inst.pivot.userData.hammerPose as string | undefined) ?? "a"] ?? HAMMER_DIRS.a;
  inst.pivot.getWorldQuaternion(_pq);
  if (inst.shield && inst.rig.foreArmL && inst.rig.handL) {
    inst.rig.foreArmL.getWorldPosition(_e);
    inst.rig.handL.getWorldPosition(_h);
    _p.copy(_e).add(_h).multiplyScalar(0.5);
    _n.set(...shieldFace).normalize().applyQuaternion(_pq);
    // preso ao antebraço (o plano do escudo contém o eixo do braço): acompanha o clipe em vez de flutuar ao lado
    _f.copy(_h).sub(_e).normalize();
    _n.addScaledVector(_f, -_n.dot(_f));
    if (_n.lengthSq() < 1e-4) _n.set(0, 0, 1).applyQuaternion(_pq);
    _n.normalize();
    _p.addScaledVector(_n, 0.13);
    _m.lookAt(_n, ZERO, UP);
    _q.setFromRotationMatrix(_m);
    inst.pivot.worldToLocal(_p);
    inst.shield.position.copy(_p);
    inst.shield.quaternion.copy(_pq.clone().invert()).multiply(_q);
  }
  if (inst.hammer && inst.rig.handR && !prenderMartelo(inst)) {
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
