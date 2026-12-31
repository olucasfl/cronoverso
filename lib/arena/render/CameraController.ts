import * as THREE from "three";
import { KITS } from "../kits";
import { RULES } from "../core/match";
import type { Combatant } from "../core/kit";
import type { HeroId } from "../core/types";
import { flat, yawDir } from "../core/math";
import { CAM_DIST } from "../prefs";

const INTRO_ORBITA = 2.5, INTRO_ENCAIXE = 2.1;
/** Afastamento lateral da câmera (m): por cima do ombro, deixando o herói fora da linha da mira. */
const SHOULDER = 0.9;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export interface CameraPrefs { campoDeVisao: number; efeitosCamera: boolean; distanciaCamera: keyof typeof CAM_DIST; ombro: "direita" | "esquerda" }
export interface CameraWorld { rayEnd(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): { end: { x: number; y: number; z: number }; blocked: boolean } }
export interface CameraFrame {
  dt: number; viewed: Combatant; player: Combatant; pos: { x: number; y: number; z: number };
  yaw: number; pitch: number; paused: boolean; specActive: boolean; phase: string; phaseT: number;
}

/**
 * Câmera de terceira pessoa da partida: ombro com colisão, campo de visão que reage à velocidade e a golpes, tremor,
 * recuo vertical ao atirar e a órbita de abertura da contagem. Só visual; a simulação nunca lê nada daqui.
 */
export class CameraController {
  fov = 65; fovKick = 0; fovSpd = 0; shake = 0; recoilP = 0; camY = NaN; camReach = 3; introB: number;
  constructor(private camera: THREE.PerspectiveCamera, private world: CameraWorld, private prefs: CameraPrefs, countdown: boolean) { this.introB = countdown ? 1 : 0; }

  /** Pancada de câmera (tremor e abertura do campo de visão). */
  hit(shake: number, fovKick = 0) { this.shake = Math.max(this.shake, shake); this.fovKick = Math.max(this.fovKick, fovKick); }
  /** Recuo vertical de um disparo do jogador. */
  recoil(power = 0.018) { if (this.prefs.efeitosCamera) this.recoilP = Math.min(0.06, this.recoilP + power); }
  /** Reinicia a órbita de abertura (começo da contagem). */
  restartIntro() { this.introB = 1; }

  /** Molas de campo de visão, tremor e recuo; chamar todo quadro. */
  tick(dt: number, viewed: Combatant) {
    const p = this.prefs;
    const kfov = viewed.alive && viewed.hero !== "dummy" ? (KITS[viewed.hero as HeroId]?.fov?.(viewed) ?? 65) : 65;
    this.fov += (kfov + p.campoDeVisao - this.fov) * (1 - Math.exp(-8 * dt)); this.fovKick -= this.fovKick * Math.min(1, dt * 9);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.recoilP -= this.recoilP * Math.min(1, dt * 10);
    // o campo de visão abre um pouco com a velocidade (corrida rápida, voo): dá sensação de ganho sem mexer na mira
    this.fovSpd += ((p.efeitosCamera ? Math.min(4, Math.max(0, Math.hypot(viewed.vel.x, viewed.vel.z) - 8) * 0.4) : 0) - this.fovSpd) * (1 - Math.exp(-4 * dt));
  }

  /** Posiciona a câmera atrás do ombro. Devolve a frente e a direita da mira (a câmera livre do espectador usa). */
  /** Só para depuração: câmera orbitando o herói (ver `place`). */
  debugOrbit: { ang: number; dist: number; dy: number } | null = null;
  /** -1 = ombro esquerdo, +1 = direito (anima entre os dois). */
  private shoulder = 1;
  /** Tecla C segurada: espia pelo outro ombro e volta sozinha ao soltar (o ombro das Opções nunca muda de verdade). */
  peek = false;

  place(f: CameraFrame) {
    const { camera, world, prefs } = this, { dt, viewed, player, pos: rpl, yaw, pitch } = f;
    const want0 = this.fov + this.fovKick + this.fovSpd;
    if (Math.abs(camera.fov - want0) > 0.01) { camera.fov = want0; camera.updateProjectionMatrix(); }
    const cp = Math.cos(pitch);
    const fwdA = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
    const fl = flat(yawDir(yaw)); const rt = { x: -fl.z, z: fl.x };
    // degraus de escada levantam o corpo de 0,49 em 0,49; a câmera sobe suave em vez de dar trancos (queda e pulo seguem direto)
    // corpos maiores (Hulk 1,3x, chefes) levam a câmera junto: olho, recuo e ombro crescem com a escala, para o herói caber no quadro como os outros
    const sc = viewed.scale ?? 1;
    const rawY = rpl.y + 1.6 * sc;
    this.camY = !viewed.grounded || !Number.isFinite(this.camY) || Math.abs(rawY - this.camY) > 0.9 ? rawY : this.camY + (rawY - this.camY) * (1 - Math.exp(-16 * dt));
    const head = { x: rpl.x, y: this.camY, z: rpl.z };
    const sh = prefs.efeitosCamera ? this.shake * this.shake * 0.35 : 0;
    // colisão: o ombro e a câmera nunca passam de parede, laje ou pilar; encurta na hora e volta devagar
    const sho = world.rayEnd({ ...head }, { x: head.x + rt.x * 0.8 * sc, y: head.y, z: head.z + rt.z * 0.8 * sc });
    const px = sho.blocked ? sho.end.x - rt.x * 0.15 : sho.end.x, pz = sho.blocked ? sho.end.z - rt.z * 0.15 : sho.end.z;
    // distância e ombro vêm das Opções; o ombro troca de lado com suavidade (a tecla C), sem teleportar a câmera
    const back = (CAM_DIST[prefs.distanciaCamera] ?? CAM_DIST.media) * sc, side = (prefs.ombro === "esquerda" ? -1 : 1) * (this.peek ? -1 : 1);
    this.shoulder += (side - this.shoulder) * (1 - Math.exp(-12 * dt));
    const lat = SHOULDER * sc * this.shoulder;
    const want = { x: head.x - fwdA.x * back + rt.x * lat, y: Math.max(0.4, head.y - fwdA.y * back + 0.2 * sc), z: head.z - fwdA.z * back + rt.z * lat };
    const pv = { x: px, y: head.y, z: pz };
    const arm = world.rayEnd(pv, want);
    const full = Math.hypot(want.x - pv.x, want.y - pv.y, want.z - pv.z) || 1;
    let reach = arm.blocked ? Math.max(0.6, Math.hypot(arm.end.x - pv.x, arm.end.y - pv.y, arm.end.z - pv.z) - 0.35) : full;
    reach = Math.min(reach, full);
    this.camReach = reach < this.camReach ? reach : this.camReach + (reach - this.camReach) * (1 - Math.exp(-6 * dt));
    const kk = this.camReach / full;
    camera.position.set(pv.x + (want.x - pv.x) * kk + (Math.random() - 0.5) * sh, pv.y + (want.y - pv.y) * kk + (Math.random() - 0.5) * sh, pv.z + (want.z - pv.z) * kk + (Math.random() - 0.5) * sh);
    const look = { x: head.x + fwdA.x * 14 + rt.x * lat, y: head.y + fwdA.y * 14 + this.recoilP * 14, z: head.z + fwdA.z * 14 + rt.z * lat };
    // abertura: durante a contagem a câmera orbita o herói (de frente na diagonal até as costas) e encaixa na câmera normal por amortecimento
    const introOn = prefs.efeitosCamera && !f.paused && f.phase === "countdown" && viewed === player && !f.specActive;
    const el = RULES.countdown - f.phaseT;
    this.introB = THREE.MathUtils.damp(this.introB, introOn && el < INTRO_ENCAIXE ? 1 : 0, 6, dt);
    if (this.introB > 0.003) {
      const o = { x: rpl.x, y: rpl.y + 1.1, z: rpl.z };
      const u = clamp(el / INTRO_ORBITA, 0, 1), e = u * u * (3 - 2 * u);
      const ang = 0.55 + e * (Math.PI - 0.55), R = 9 - 4.6 * e, H = 3.8 - 1.8 * e;
      const fw = flat(yawDir(yaw));
      const want2 = { x: o.x + (fw.x * Math.cos(ang) - fw.z * Math.sin(ang)) * R, y: o.y + H, z: o.z + (fw.x * Math.sin(ang) + fw.z * Math.cos(ang)) * R };
      const hit = world.rayEnd(o, want2);
      const ip = hit.blocked ? { x: o.x + (hit.end.x - o.x) * 0.92, y: o.y + (hit.end.y - o.y) * 0.92, z: o.z + (hit.end.z - o.z) * 0.92 } : want2;
      const w3 = e * e * e;
      const il = { x: o.x + (look.x - o.x) * w3, y: o.y + (look.y - o.y) * w3, z: o.z + (look.z - o.z) * w3 };
      const b = this.introB;
      camera.position.x += (ip.x - camera.position.x) * b; camera.position.y += (ip.y - camera.position.y) * b; camera.position.z += (ip.z - camera.position.z) * b;
      look.x += (il.x - look.x) * b; look.y += (il.y - look.y) * b; look.z += (il.z - look.z) * b;
    }
    if (this.debugOrbit) {
      // só depuração (varredura de locomoção): câmera em volta do herói, `ang` 0 = atrás, PI = de frente
      const { ang, dist, dy } = this.debugOrbit, o = { x: rpl.x, y: rpl.y + 1.0 + dy, z: rpl.z }, fw = flat(yawDir(yaw));
      camera.position.set(o.x - (fw.x * Math.cos(ang) - fw.z * Math.sin(ang)) * dist, o.y + 0.5, o.z - (fw.x * Math.sin(ang) + fw.z * Math.cos(ang)) * dist);
      look.x = o.x; look.y = o.y; look.z = o.z;
    }
    camera.lookAt(look.x, look.y, look.z);
    return { fwdA, rt };
  }
}
