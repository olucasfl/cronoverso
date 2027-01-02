import * as THREE from "three";

const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();

/**
 * Camada de clipes (AnimationMixer) por cima do `HeroPoser`: o poser monta a pose procedural, depois esta camada
 * toca o clipe e mistura osso a osso com peso suave. Só rotações entram (a posição do corpo é da simulação).
 */
export class ClipLayer {
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private bonesOf = new Map<string, { bone: THREE.Object3D; it: THREE.Interpolant; pos?: THREE.Vector3 }[]>();
  /** Clipes com trilha de posição (transformação do Optimus): rodas e painéis deslizam; a posição de repouso volta quando o clipe sai. */
  private withPos = false;
  private rest = new Map<THREE.Object3D, THREE.Vector3>();
  private cur: string | null = null;
  private w = 0;
  private target = 0;
  /** Segundos para entrar/sair do clipe. */
  fade = 0.12;
  /** Tempo do clipe tocando agora (para o visual sincronizar fio, efeitos e câmera). */
  get time() { return this.cur ? this.actions.get(this.cur)!.time : 0; }
  get weight() { return this.w; }
  get active() { return this.cur !== null && (this.target > 0 || this.w > 0.001); }
  get playing() { return this.cur; }
  duration(name: string) { return this.actions.get(name)?.getClip().duration ?? 0; }

  constructor(model: THREE.Object3D, clips: THREE.AnimationClip[], o: { positions?: boolean } = {}) {
    this.mixer = new THREE.AnimationMixer(model);
    this.withPos = !!o.positions;
    for (const src of clips) {
      const clip = src.clone();
      clip.tracks = clip.tracks.filter((t) => t.name.endsWith(".quaternion") || (this.withPos && t.name.endsWith(".position")));
      const a = this.mixer.clipAction(clip);
      a.clampWhenFinished = true;
      a.weight = 0; // o mixer só conta o tempo; quem escreve nos ossos é `apply`, com o peso próprio
      this.actions.set(clip.name, a);
      const bones: { bone: THREE.Object3D; it: THREE.Interpolant; pos?: THREE.Vector3 }[] = [];
      for (const t of clip.tracks) {
        const isPos = t.name.endsWith(".position"), o = model.getObjectByName(t.name.slice(0, -(isPos ? ".position" : ".quaternion").length));
        if (!o) continue;
        let rest = this.rest.get(o); if (isPos && !rest) { rest = o.position.clone(); this.rest.set(o, rest); }
        bones.push({ bone: o, it: (t as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant(), pos: isPos ? rest : undefined });
      }
      this.bonesOf.set(clip.name, bones);
    }
  }

  has(name: string) { return this.actions.has(name); }

  /** Começa (ou segue) um clipe. `from` reinicia no tempo dado; sem ele, só reinicia se era outro clipe. */
  play(name: string, o: { loop?: boolean; speed?: number; from?: number; fade?: number } = {}) {
    const a = this.actions.get(name); if (!a) return;
    if (this.cur !== name) {
      if (this.cur) this.actions.get(this.cur)!.enabled = false;
      a.reset(); a.time = o.from ?? 0; a.setLoop(o.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.play();
      this.cur = name;
    } else if (o.from !== undefined) a.time = o.from;
    a.timeScale = o.speed ?? 1;
    this.target = 1;
    if (o.fade !== undefined) this.fade = o.fade;
  }

  /** Segura o clipe parado neste tempo (pose de pêndulo, por exemplo). */
  hold(t: number) { if (!this.cur) return; const a = this.actions.get(this.cur)!; a.paused = true; a.time = t; }
  /** Volta a tocar (opcionalmente a partir de outro tempo). */
  resume(from?: number, speed?: number) { if (!this.cur) return; const a = this.actions.get(this.cur)!; a.paused = false; if (from !== undefined) a.time = from; if (speed !== undefined) a.timeScale = speed; }

  /** Sai do clipe com a transição suave. */
  stop(fade?: number) { this.target = 0; if (fade !== undefined) this.fade = fade; }

  /** Congela o clipe no tempo dado (depuração e retratos de lobby). */
  scrub(name: string, time: number, weight = 1) {
    this.play(name); const a = this.actions.get(name)!; a.paused = true; a.time = time; this.w = weight; this.target = weight;
  }

  /** Chamar depois da pose procedural, com as matrizes já atualizadas. */
  apply(dt: number) {
    if (!this.cur) return;
    const a = this.actions.get(this.cur)!;
    const bones = this.bonesOf.get(this.cur)!;
    const k = this.fade > 0 ? Math.min(1, dt / this.fade) : 1;
    this.w += Math.sign(this.target - this.w) * Math.min(Math.abs(this.target - this.w), k);
    if (this.target === 0 && this.w <= 0.001) { this.w = 0; a.enabled = false; this.cur = null; for (const { bone, pos } of bones) if (pos) bone.position.copy(pos); return; }
    // O mixer cuida do tempo (laço, fim do clipe, velocidade). Os valores eu leio direto dos interpoladores no tempo dele:
    // o PropertyMixer do three só escreve no osso quando o valor muda, e num clipe parado (ou depois de eu sobrescrever o osso) ele não escreve.
    this.mixer.update(a.paused ? 0 : dt);
    const t = a.time;
    for (const { bone, it, pos } of bones) {
      const r = it.evaluate(t);
      if (pos) { _p.set(r[0], r[1], r[2]); bone.position.copy(pos).lerp(_p, this.w); continue; } // parte do repouso: outra camada não mexe em posição
      _q.set(r[0], r[1], r[2], r[3]);
      bone.quaternion.slerp(_q, this.w);
    }
  }

  dispose() { this.mixer.stopAllAction(); }
}
