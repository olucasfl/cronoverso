import * as THREE from "three";
import { EMOTE_LOBBY_BASE, emoteDe } from "../emotes.ts";
import type { HeroId } from "../core/types";
import type { HeroInstance } from "./AssetPipeline";
import { HeroPoser, type PoseSpec, type SegKey, type V3 } from "./Rig";
import { lobbyPose } from "./lobbyPoses";
import { proximoDoSaco } from "./lobbySorteio";
import { IDLE_POLICY } from "./idlePolicy";

/**
 * Vida no palco do lobby: respiração, troca de apoio, olhar em volta, gestos de cada herói (aleatórios ou ao clicar)
 * e movimento secundário. Os membros passam por molas subamortecidas (passam do alvo e voltam, como músculo e peso),
 * o tronco e a cabeça seguem os gestos, e a capa do Thor balança com a inércia do corpo.
 */
interface Key { t: number; pose?: PoseSpec; torso?: V3; head?: V3 }
export interface Gesture { nome: string; dur: number; keys: Key[] }

// v3 = [x lado esquerdo, y cima, z frente]; torso/head = [giro (yaw), inclinação para frente (pitch), rolagem (roll)] em radianos
const GESTURES: Record<HeroId, Gesture[]> = {
  bastiao: [
    { nome: "ajeita o escudo", dur: 2.6, keys: [
      { t: 0 }, { t: 0.6, pose: { upperArmL: [0.2, -0.55, 0.6], foreArmL: [0.15, 0.3, 0.85] }, torso: [0.12, 0.03, 0.02], head: [0.15, 0.05, 0] },
      { t: 1.4, pose: { upperArmL: [0.25, -0.7, 0.5], foreArmL: [0.1, 0.1, 0.95] }, torso: [0.08, 0.02, 0.02] }, { t: 2.6 }] },
    { nome: "bate no escudo", dur: 2.4, keys: [
      { t: 0 }, { t: 0.45, pose: { upperArmR: [-0.4, -0.3, -0.5], foreArmR: [-0.2, 0.2, -0.6] }, torso: [-0.15, -0.02, -0.04] },
      { t: 0.7, pose: { upperArmR: [0.3, -0.35, 0.8], foreArmR: [0.45, -0.15, 0.85] }, torso: [0.22, 0.08, 0.05], head: [0.1, 0.1, 0] },
      { t: 1.0, pose: { upperArmR: [0.3, -0.35, 0.8], foreArmR: [0.45, -0.15, 0.85] }, torso: [0.2, 0.07, 0.04] }, { t: 2.4 }] },
    { nome: "olha em volta", dur: 3.2, keys: [{ t: 0 }, { t: 0.9, head: [0.7, 0, 0.04], torso: [0.2, 0, 0] }, { t: 2.0, head: [-0.6, 0.03, -0.04], torso: [-0.18, 0, 0] }, { t: 3.2 }] },
  ],
  armadura: [
    { nome: "carrega o repulsor", dur: 2.8, keys: [
      { t: 0 }, { t: 0.5, pose: { upperArmR: [-0.25, -0.2, 0.9], foreArmR: [-0.05, 0.05, 1] }, torso: [-0.12, 0, -0.03], head: [-0.1, 0.02, 0] },
      { t: 1.8, pose: { upperArmR: [-0.2, -0.05, 0.98], foreArmR: [-0.05, 0.1, 1] }, torso: [-0.14, 0.02, -0.03] }, { t: 2.8 }] },
    { nome: "checa o punho", dur: 2.6, keys: [
      { t: 0 }, { t: 0.6, pose: { upperArmL: [0.15, -0.6, 0.55], foreArmL: [-0.3, 0.2, 0.8] }, head: [0, 0.35, 0], torso: [0, 0.05, 0.03] },
      { t: 1.7, pose: { upperArmL: [0.15, -0.6, 0.55], foreArmL: [-0.35, 0.25, 0.75] }, head: [0.05, 0.38, 0] }, { t: 2.6 }] },
    { nome: "flutua mais alto", dur: 3.0, keys: [{ t: 0 }, { t: 1.0, pose: { upperArmL: [0.5, -0.6, 0.1], foreArmL: [0.3, -0.5, 0.5], upperArmR: [-0.5, -0.6, 0.1], foreArmR: [-0.3, -0.5, 0.5], lift: 0.28 }, torso: [0, -0.04, 0] }, { t: 2.0, pose: { lift: 0.22 } }, { t: 3.0 }] },
  ],
  tecelao: [
    { nome: "agacha e levanta", dur: 2.4, keys: [
      { t: 0 }, { t: 0.55, pose: { thighL: [0.35, -0.55, 0.75], calfL: [0.1, -0.9, -0.5], thighR: [-0.35, -0.55, 0.75], calfR: [-0.1, -0.9, -0.5], upperArmL: [0.5, -0.5, 0.5], upperArmR: [-0.5, -0.5, 0.5], foreArmL: [0.3, -0.3, 0.8], foreArmR: [-0.3, -0.3, 0.8] }, torso: [0, 0.35, 0], head: [0, -0.2, 0] },
      { t: 0.9, pose: { upperArmL: [0.4, 0.5, 0.4], upperArmR: [-0.4, 0.5, 0.4], lift: 0.06 }, torso: [0, -0.08, 0] }, { t: 2.4 }] },
    { nome: "sacode os braços", dur: 2.2, keys: [
      { t: 0 }, { t: 0.3, pose: { upperArmL: [0.4, -0.7, 0.4], foreArmL: [0.3, -0.5, 0.6] } }, { t: 0.6, pose: { upperArmL: [0.2, -0.9, 0.1], foreArmL: [0, -0.8, 0.5], upperArmR: [-0.4, -0.7, 0.4], foreArmR: [-0.3, -0.5, 0.6] } },
      { t: 0.9, pose: { upperArmL: [0.4, -0.7, 0.4], foreArmL: [0.3, -0.5, 0.6], upperArmR: [-0.2, -0.9, 0.1], foreArmR: [0, -0.8, 0.5] } }, { t: 1.2, pose: { upperArmR: [-0.4, -0.7, 0.4] } }, { t: 2.2 }] },
    { nome: "pose de teia", dur: 2.6, keys: [
      { t: 0 }, { t: 0.5, pose: { upperArmR: [-0.3, 0.05, 0.9], foreArmR: [-0.2, 0.3, 0.9], upperArmL: [0.5, -0.4, 0.4], foreArmL: [0.3, -0.2, 0.85], thighL: [0.35, -0.9, 0.35], calfL: [0.12, -0.9, -0.4] }, torso: [-0.25, 0.12, -0.05], head: [-0.2, 0, 0] },
      { t: 1.8, pose: { upperArmR: [-0.3, 0.05, 0.9], foreArmR: [-0.2, 0.3, 0.9] }, torso: [-0.25, 0.12, -0.05] }, { t: 2.6 }] },
  ],
  optimus: [
    { nome: "confere o canhão", dur: 2.4, keys: [
      { t: 0 }, { t: 0.5, pose: { upperArmR: [-0.3, -0.3, 0.9], foreArmR: [-0.2, 0.2, 0.95] }, torso: [0.05, 0.05, 0], head: [0, 0.1, 0] }, { t: 1.6, pose: { upperArmR: [-0.3, -0.3, 0.9], foreArmR: [-0.2, 0.2, 0.95] }, torso: [0.05, 0.05, 0] }, { t: 2.4 }] },
    { nome: "olha em volta", dur: 2.6, keys: [
      { t: 0 }, { t: 0.8, torso: [0.15, 0.02, 0], head: [0.4, 0, 0] }, { t: 1.8, torso: [-0.15, 0.02, 0], head: [-0.4, 0, 0] }, { t: 2.6 }] },
  ],
  colosso: [
    { nome: "bate o peito", dur: 2.4, keys: [
      { t: 0 }, { t: 0.4, pose: { upperArmL: [0.2, 0.4, 0.8], foreArmL: [-0.5, 0.2, 0.8], upperArmR: [-0.2, 0.4, 0.8], foreArmR: [0.5, 0.2, 0.8] }, torso: [0, -0.08, 0], head: [0, -0.2, 0] },
      { t: 0.7, pose: { upperArmL: [0.3, -0.2, 0.9], foreArmL: [-0.7, 0.1, 0.7], upperArmR: [-0.3, -0.2, 0.9], foreArmR: [0.7, 0.1, 0.7] }, torso: [0, 0.05, 0] }, { t: 2.4 }] },
    { nome: "estala os punhos", dur: 2.2, keys: [
      { t: 0 }, { t: 0.6, pose: { upperArmL: [0.1, -0.5, 0.85], foreArmL: [-0.4, 0.4, 0.8], upperArmR: [-0.1, -0.5, 0.85], foreArmR: [0.4, 0.4, 0.8] }, torso: [0, 0.05, 0], head: [0, 0.1, 0] }, { t: 2.2 }] },
    { nome: "olha em volta", dur: 2.6, keys: [
      { t: 0 }, { t: 0.8, torso: [0.25, 0.02, 0], head: [0.45, 0, 0] }, { t: 1.8, torso: [-0.25, 0.02, 0], head: [-0.45, 0, 0] }, { t: 2.6 }] },
  ],
  estrondo: [
    { nome: "gira o martelo", dur: 2.6, keys: [
      { t: 0 }, { t: 0.4, pose: { upperArmR: [-0.35, -0.5, 0.7], foreArmR: [-0.15, -0.1, 0.95] }, torso: [-0.1, 0.04, 0] },
      { t: 0.8, pose: { upperArmR: [-0.1, 0.1, -0.9], foreArmR: [-0.05, 0.4, -0.85] }, torso: [-0.2, -0.05, -0.04] }, { t: 1.25, pose: { upperArmR: [0.2, -0.4, 0.85], foreArmR: [0.1, -0.1, 0.95] }, torso: [0.15, 0.06, 0.03] }, { t: 2.6 }] },
    { nome: "levanta o martelo", dur: 3.0, keys: [
      { t: 0 }, { t: 0.7, pose: { upperArmR: [-0.3, 0.9, 0.1], foreArmR: [-0.1, 0.95, 0.1] }, torso: [0, -0.06, 0.04], head: [0, -0.25, 0] },
      { t: 1.9, pose: { upperArmR: [-0.3, 0.92, 0.1], foreArmR: [-0.1, 0.95, 0.12] }, head: [0, -0.28, 0] }, { t: 3.0 }] },
    { nome: "alonga o pescoço", dur: 2.4, keys: [{ t: 0 }, { t: 0.5, head: [0, 0.2, 0.25], torso: [0, 0, 0.04] }, { t: 1.1, head: [0, 0.2, -0.25], torso: [0, 0, -0.04] }, { t: 1.7, head: [0, -0.12, 0], pose: { upperArmL: [0.5, -0.5, 0.2], foreArmL: [0.3, -0.2, 0.6] } }, { t: 2.4 }] },
  ],
};

const ss = (x: number) => x * x * (3 - 2 * x);
const SEGS: SegKey[] = ["upperArmL", "foreArmL", "upperArmR", "foreArmR", "thighL", "calfL", "footL", "thighR", "calfR", "footR"];

const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _w = new THREE.Quaternion(), _e = new THREE.Euler(), _pv = new THREE.Quaternion();

/** Gira um osso por um Euler dado em espaço do pivô (frente = +z), sem depender dos eixos locais do rig. */
function twist(bone: THREE.Object3D, pivot: THREE.Object3D, yaw: number, pitch: number, roll: number) {
  if (!yaw && !pitch && !roll) return;
  pivot.getWorldQuaternion(_pv);
  _e.set(pitch, yaw, roll, "YXZ"); _q.setFromEuler(_e);
  const parent = bone.parent as THREE.Object3D; parent.getWorldQuaternion(_p);
  // local' = inv(parent) * pivot * q * inv(pivot) * parent * local
  _w.copy(_p).invert().multiply(_pv).multiply(_q).multiply(_pv.clone().invert()).multiply(_p);
  bone.quaternion.premultiply(_w); bone.updateMatrixWorld(true);
}

/** Gestos com clipes do Mixamo (mesmos índices que o gesto procedural, para a sala toda ver o mesmo). */
const LOBBY_CLIPS: Record<HeroId, string[]> = {
  armadura: ["attack_repulsor", "ability_beam", "victory"],
  tecelao: ["attack_web", "ability_acrobatic", "victory"],
  bastiao: ["attack_shield_bash", "ability_throw", "victory"],
  estrondo: ["attack_hammer", "ability_lightning", "victory"],
  colosso: ["roar", "clap", "victory"],
  optimus: ["intro", "victory", "atk_gun"],
};
/** Gestos extras de qualquer herói (clipes compartilhados): ampliam o sorteio de 3 para 6 e quebram a sensação de repetição. */
const EXTRA_CLIPS = ["melee_punch", "melee_kick", "melee_kick2"];
/** Intervalo entre gestos espontâneos (s): raros de propósito, o herói parado só respira. */
const RARO_MIN = IDLE_POLICY.lobbyGestoMin, RARO_VAR = IDLE_POLICY.lobbyGestoVar;
/** Posturas de espera: alternam muito de vez em quando, com fusão lenta. */
/** Paradas longas do corpo todo (Mixamo, ~14 s): entram no lugar da troca de postura, de vez em quando. */
// As paradas longas "Standing W Briefcase Idle" (idle_extra_a/b) saíram: o herói segurava uma maleta que não existe, braços colados ao corpo.
// Parado, ele sempre fica numa espera em pé natural do próprio pacote (lobby_idle / combat_idle).
const IDLES_LONGOS: string[] = [];
const STANCES = ["lobby_idle", "lobby_idle_b", "lobby_idle_c"]; // só esperas em pé naturais: `combat_idle` é guarda de combate (agachada) e não entra no lobby; // as `_b`/`_c` só existem no Estrondo (martelo para cima)


export class LobbyActor {
  readonly poser: HeroPoser;
  private base: PoseSpec;
  private spring = new Map<SegKey, { p: THREE.Vector3; v: THREE.Vector3 }>();
  private g: Gesture | null = null; private gt = 0;
  /** Segundos até o próximo gesto sozinho. Base calma: parado ele só respira; um gesto raro a cada 35–65 s, e cada pedestal começa em um ponto diferente do ciclo. */
  private next = 0;
  private torso: V3 = [0, 0, 0]; private head: V3 = [0, 0, 0]; private tv: V3 = [0, 0, 0];
  private tTorso: V3 = [0, 0, 0]; private tHead: V3 = [0, 0, 0];
  private lift = 0;
  private cape: { bone: THREE.Bone; w: number }[] = [];
  private capeP = 0; private capeV = 0; private capeSide = 0; private capeSideV = 0;
  private last = 0; private t0 = Math.random() * 20;
  private bag: number[] = []; private lastGesto = -1; private stance = 0; private longI = Math.floor(Math.random() * 2); private stanceIn = 40 + Math.random() * 30;
  private intro = -1;

  constructor(private inst: HeroInstance, private id: HeroId, slot = 0) {
    this.next = (IDLE_POLICY.lobbyPrimeiroMin + Math.random() * IDLE_POLICY.lobbyPrimeiroVar) * (0.7 + slot * 0.2);
    this.poser = new HeroPoser(inst);
    this.base = lobbyPose(id);
    const an = inst.anim;
    if (an?.has("lobby_idle")) {
      // pose de vitrine: clipe de espera próprio do herói (nada de A-pose), com a entrada logo depois de aparecer
      an.setMaster(1); an.setArms(0); an.setBase("lobby_idle", { fade: 0.01, speed: 0.65 });
      this.intro = 0.35;
    }
    for (const k of SEGS) { const b = this.base[k]; this.spring.set(k, { p: new THREE.Vector3(...(b ?? [0, -1, 0])).normalize(), v: new THREE.Vector3() }); }
    if (id === "estrondo") {
      // correntes de ossos "BoneNNN" presas aos ombros: a capa
      inst.bones.forEach((b, name) => { const m = /^Bone0(\d\d)/.exec(name); if (m && !name.endsWith("_end")) this.cape.push({ bone: b, w: 1 + (Number(m[1]) % 5) * 0.35 }); });
    }
  }

  get gesturing() { return this.g !== null; }
  /** Dispara um gesto (índice dado, ou sorteado). Devolve o índice usado. */
  play(idx?: number): number {
    const an = this.inst.anim, clips = LOBBY_CLIPS[this.id];
    // 100+ = dança da roda de gestos (corpo todo; o mesmo índice vale para a sala toda)
    const em = idx !== undefined && idx >= EMOTE_LOBBY_BASE ? emoteDe(idx - EMOTE_LOBBY_BASE) : null;
    if (em && an?.has(em.clip)) { an.playOver(em.clip, { mask: "all", fadeIn: 0.25, fadeOut: 0.4 }); this.next = RARO_MIN + Math.random() * RARO_VAR + em.dur; return idx!; }
    if (idx !== undefined && idx >= EMOTE_LOBBY_BASE) return idx;
    if (an?.has("lobby_idle")) {
      const pool = [...clips, ...EXTRA_CLIPS], n = pool.length;
      // clique/rede manda o índice (0..2, o mesmo para a sala toda); o sorteio sozinho usa o saco e nunca repete o último
      const i = idx !== undefined ? ((idx % n) + n) % n : proximoDoSaco(this.bag, n, this.lastGesto);
      this.lastGesto = i;
      an.playOver(pool[i], { mask: "upper", speed: 0.95 + Math.random() * 0.2, fadeIn: 0.15, fadeOut: 0.35 }); // uma vez só; volta à pose calma em 0,35 s
      this.next = RARO_MIN + Math.random() * RARO_VAR; return i;
    }
    const list = GESTURES[this.id];
    const i = idx !== undefined ? ((idx % list.length) + list.length) % list.length : Math.floor(Math.random() * list.length);
    this.g = list[i]; this.gt = 0; this.next = RARO_MIN + Math.random() * RARO_VAR; return i;
  }

  private sample(): { pose: PoseSpec; torso: V3; head: V3 } {
    const out: PoseSpec = { ...this.base }; let torso: V3 = [0, 0, 0], head: V3 = [0, 0, 0];
    const g = this.g; if (!g) return { pose: out, torso, head };
    const ks = g.keys; let a = ks[0], b = ks[ks.length - 1];
    for (let i = 0; i < ks.length - 1; i++) if (this.gt >= ks[i].t && this.gt <= ks[i + 1].t) { a = ks[i]; b = ks[i + 1]; break; }
    const f = b.t === a.t ? 1 : ss(Math.min(1, Math.max(0, (this.gt - a.t) / (b.t - a.t))));
    const keys = new Set<SegKey | "lift">([...Object.keys(a.pose ?? {}), ...Object.keys(b.pose ?? {})] as (SegKey | "lift")[]);
    for (const k of keys) {
      if (k === "lift") { out.lift = (a.pose?.lift ?? this.base.lift ?? 0) * (1 - f) + (b.pose?.lift ?? this.base.lift ?? 0) * f; continue; }
      const va = (a.pose?.[k] ?? this.base[k]) as V3 | undefined, vb = (b.pose?.[k] ?? this.base[k]) as V3 | undefined;
      if (!va && !vb) continue;
      const sa = va ?? this.spring.get(k)!.p.toArray() as V3, sb = vb ?? sa;
      out[k] = [sa[0] + (sb[0] - sa[0]) * f, sa[1] + (sb[1] - sa[1]) * f, sa[2] + (sb[2] - sa[2]) * f];
    }
    const mixV = (x?: V3, y?: V3): V3 => { const p = x ?? [0, 0, 0], q = y ?? [0, 0, 0]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]; };
    torso = mixV(a.torso, b.torso); head = mixV(a.head, b.head);
    return { pose: out, torso, head };
  }

  /** Cabeça acompanha o cursor (x e y de -1 a 1; x + = direita da tela). */
  lookAt(x: number, y: number) { this.inst.anim?.look(x * 0.7, -y * 0.35); }

  update(dt: number, t: number) {
    t += this.t0;
    if (this.intro > 0) this.intro -= dt; // sem comemoração ao entrar: o herói aparece só respirando
    // a postura de espera alterna de tempos em tempos (com fusão suave), com velocidade um pouco diferente a cada vez
    const an = this.inst.anim;
    if (an?.has("lobby_idle") && this.intro <= 0) {
      this.stanceIn -= dt;
      // parado no lobby o herói fica na parada longa do Mixamo (as duas se alternam, emendadas); a troca de postura só vale entre elas
      const pool = IDLES_LONGOS.filter((n) => an.has(n));
      if (pool.length && !this.g && !an.overActive) {
        an.playOver(pool[this.longI++ % pool.length], { mask: "all", fadeIn: 0.5, fadeOut: 0.5 }); this.next = Math.max(this.next, 5);
      } else if (this.stanceIn <= 0) {
        this.stanceIn = IDLE_POLICY.lobbyPosturaMin + Math.random() * IDLE_POLICY.lobbyPosturaVar; this.stance = (this.stance + 1) % STANCES.length;
        const nome = STANCES[this.stance];
        if (an.has(nome)) { an.setBase(nome, { fade: 0.7, speed: 0.6 + Math.random() * 0.2 }); this.inst.pivot.userData.hammerPose = /_([bc])$/.exec(nome)?.[1] ?? "a"; }
      }
    }
    if (this.g) { this.gt += dt; if (this.gt >= this.g.dur) this.g = null; }
    else { this.next -= dt; if (this.next <= 0) this.play(); }
    const { pose, torso, head } = this.sample();

    // vida de fundo: respiração, troca de apoio e olhar que vagueia (nunca para totalmente, mas é discreto)
    const breath = Math.sin(t * 1.9), shift = Math.sin(t * 0.45), look = Math.sin(t * 0.37) * Math.sin(t * 0.91 + 1);
    const idleTorso: V3 = [shift * 0.02, breath * 0.01, shift * 0.012];
    const idleHead: V3 = [look * 0.09, Math.sin(t * 0.6) * 0.02 - breath * 0.008, look * 0.015];
    this.tTorso = [torso[0] + idleTorso[0], torso[1] + idleTorso[1], torso[2] + idleTorso[2]];
    this.tHead = [head[0] + idleHead[0], head[1] + idleHead[1], head[2] + idleHead[2]];
    // tronco e cabeça também têm inércia: seguem o alvo com mola (cabeça mais rápida que o tronco)
    const prevYaw = this.torso[0];
    for (let i = 0; i < 3; i++) {
      const stepS = (cur: V3, vel: V3, tgt: V3, w: number, z: number) => { const a = w * w * (tgt[i] - cur[i]) - 2 * z * w * vel[i]; vel[i] += a * dt; cur[i] += vel[i] * dt; };
      stepS(this.torso, this.tv, this.tTorso, 8, 0.55);
      const hv = this.hv ?? (this.hv = [0, 0, 0]); stepS(this.head, hv, this.tHead, 12, 0.5);
    }
    const yawRate = dt > 0 ? (this.torso[0] - prevYaw) / dt : 0;

    // membros: mola subamortecida sobre o alvo (follow-through)
    const sub = Math.max(1, Math.ceil(dt / 0.012)), h = dt / sub, w = 10.5, z = 0.48;
    const tgt = new THREE.Vector3();
    for (const k of SEGS) {
      const s = this.spring.get(k)!, want = pose[k];
      if (want) tgt.set(want[0], want[1], want[2]).normalize(); else tgt.copy(s.p);
      for (let i = 0; i < sub; i++) { s.v.addScaledVector(tgt.clone().sub(s.p), w * w * h).addScaledVector(s.v, -2 * z * w * h); s.p.addScaledVector(s.v, h); }
      s.p.normalize();
    }
    const spec: PoseSpec = { lift: pose.lift };
    for (const k of SEGS) { const s = this.spring.get(k)!; spec[k] = [s.p.x, s.p.y, s.p.z]; }
    this.lift = pose.lift ?? 0;

    // capa: balança contra o giro do corpo e com uma brisa suave
    const wc = 7, zc = 0.3;
    this.capeV += (-wc * wc * this.capeP - 2 * zc * wc * this.capeV - yawRate * 7) * dt; this.capeP += this.capeV * dt;
    this.capeSideV += (-wc * wc * this.capeSide - 2 * zc * wc * this.capeSideV + (Math.sin(t * 1.3) * 0.5 + Math.sin(t * 2.7) * 0.25) * 9) * dt; this.capeSide += this.capeSideV * dt;

    const rig = this.inst.rig, pivot = this.inst.pivot;
    this.poser.pose(spec, dt, breath, () => {
      if (rig.hips) twist(rig.hips, pivot, this.torso[0] * 0.25, 0, this.torso[2] * 0.3);
      const n = Math.max(1, rig.spine.length);
      for (const b of rig.spine) twist(b, pivot, this.torso[0] * 0.75 / n, this.torso[1] / n, this.torso[2] * 0.7 / n);
      if (rig.head) twist(rig.head, pivot, this.head[0], this.head[1], this.head[2]);
      for (const c of this.cape) twist(c.bone, pivot, 0, (this.capeP * 0.5 + 0.03 * Math.sin(t * 1.7)) * c.w, this.capeSide * 0.35 * c.w);
    });
  }
  private hv?: V3;
}
