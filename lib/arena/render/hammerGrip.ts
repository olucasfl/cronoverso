import * as THREE from "three";
import type { HeroInstance } from "./AssetPipeline.ts";

/**
 * Pegada do martelo: prende o Mjölnir ao punho de verdade, em qualquer clipe.
 * O eixo do punho (do nó do mindinho ao do indicador, no espaço do osso da mão) é a linha em que os dedos fecham sobre o cabo.
 */
/** Soquete fixo na mão (modelos sem ossos de dedos, como o do Estrondo): posição e giro locais do osso da mão. */
export const HAMMER_SOCKET = { p: new THREE.Vector3(-0.0806, 0.1759, 0.0376), q: new THREE.Quaternion(-0.1189, 0.7933, 0.1941, 0.5647) };
/** Encaixe do martelo na mão: o GLB do Thor grava o seu (em `extras.socket` do nó Mjolnir); o fixo vale para modelos sem ele. */
export function socketDe(inst: HeroInstance): { p: THREE.Vector3; q: THREE.Quaternion } {
  const c = inst.hammer?.userData.socketCache as { p: THREE.Vector3; q: THREE.Quaternion } | undefined;
  if (c) return c;
  const e = inst.hammer?.userData.socket as { p: number[]; q: number[] } | undefined;
  const r = e ? { p: new THREE.Vector3(...e.p), q: new THREE.Quaternion(...e.q) } : HAMMER_SOCKET;
  if (inst.hammer) inst.hammer.userData.socketCache = r;
  return r;
}
/** +1/-1: de que lado do punho fica a cabeça do martelo. */
export const GRIP_SIGN = -1;

const eixos = new WeakMap<HeroInstance, THREE.Vector3 | null>();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _hq = new THREE.Quaternion();

/** Eixo do cabo no espaço do osso da mão (rumo à cabeça), para poses que decidem para onde o martelo aponta. Null sem ossos de dedos. */
export function eixoDoCabo(inst: HeroInstance): THREE.Vector3 | null {
  const a = eixoDoPunho(inst);
  // sem dedos: a cabeça do martelo fica em +Y do modelo, girado pelo soquete fixo da mão
  return a ? a.clone().multiplyScalar(GRIP_SIGN) : new THREE.Vector3(0, 1, 0).applyQuaternion(socketDe(inst).q);
}

function eixoDoPunho(inst: HeroInstance): THREE.Vector3 | null {
  if (eixos.has(inst)) return eixos.get(inst)!;
  let ax: THREE.Vector3 | null = null;
  const achar = (re: RegExp) => { for (const [k, b] of inst.bones) if (re.test(k)) return b; return undefined; };
  const idx = achar(/righthandindex1$/), pin = achar(/righthandpinky1$/), hand = inst.rig.handR;
  if (idx && pin && hand) {
    inst.model.updateMatrixWorld(true);
    idx.getWorldPosition(_a); pin.getWorldPosition(_b);
    hand.getWorldQuaternion(_hq).invert();
    ax = _a.sub(_b).normalize().applyQuaternion(_hq).clone();
  }
  eixos.set(inst, ax);
  return ax;
}

/**
 * Direção do cabo (rumo à cabeça) e dos dedos no MUNDO, lidas do osso da mão neste quadro.
 * Devolve false quando o modelo não tem ossos de dedos (aí quem chama usa a pose antiga).
 */
export function lerPegada(inst: HeroInstance, shaft: THREE.Vector3, fingers: THREE.Vector3): boolean {
  const ax = eixoDoPunho(inst);
  if (!ax || !inst.rig.handR) return false;
  inst.rig.handR.getWorldQuaternion(_hq);
  shaft.copy(ax).multiplyScalar(GRIP_SIGN).applyQuaternion(_hq).normalize();
  fingers.set(0, 1, 0).applyQuaternion(_hq);
  return true;
}

const _d = new THREE.Vector3(), _f = new THREE.Vector3(), _z = new THREE.Vector3(), _x = new THREE.Vector3(), _c = new THREE.Vector3();
const _pq = new THREE.Quaternion(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

/**
 * Põe o martelo na mão, preso ao punho (posição e giro saem do osso da mão neste quadro). Devolve false sem pegada.
 * `inst.pivot` já precisa estar com a pose do quadro (esqueleto atualizado).
 */
export function prenderMartelo(inst: HeroInstance): boolean {
  const hammer = inst.hammer, hand = inst.rig.handR;
  if (!hammer || !hand) return false;
  if (!lerPegada(inst, _d, _f)) {
    // sem ossos de dedos (o Thor novo só tem o indicador): o encaixe gravado no GLB mantém a mão fechada sobre o cabo em qualquer clipe
    const so = socketDe(inst);
    inst.pivot.getWorldQuaternion(_pq); hand.getWorldQuaternion(_hq); hand.getWorldPosition(_c);
    _c.add(_f.copy(so.p).applyQuaternion(_hq));
    inst.pivot.worldToLocal(_c);
    hammer.position.copy(_c);
    hammer.quaternion.copy(_pq).invert().multiply(_hq).multiply(so.q);
    return true;
  }
  inst.pivot.getWorldQuaternion(_pq);
  // a face lisa do martelo acompanha a direção dos dedos (sem a parte paralela ao cabo): isso fixa o giro em torno do cabo
  _z.copy(_f).addScaledVector(_d, -_f.dot(_d));
  if (_z.lengthSq() < 1e-4) _z.set(0, 0, 1).applyQuaternion(_pq);
  _z.normalize(); _x.crossVectors(_d, _z).normalize();
  _m.makeBasis(_x, _d, _z); _q.setFromRotationMatrix(_m);
  // a mão segura perto da ponta do cabo: a origem do martelo fica mais para o lado da cabeça
  hand.getWorldPosition(_c);
  _c.addScaledVector(_z, 0.03).addScaledVector(_d, 0.2);
  inst.pivot.worldToLocal(_c);
  hammer.position.copy(_c);
  hammer.quaternion.copy(_pq).invert().multiply(_q);
  return true;
}
