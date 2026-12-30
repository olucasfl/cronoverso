import { Howl, Howler } from "howler";
import { Ducker, VoiceLimiter, ganhoCanal, loadPrefs, lowpassFreq, prefsPadrao, savePrefs, variar, type AudioPrefs, type Canal, type Tier, type VoiceGroup } from "./mix.ts";
import { SLOTS, type SlotDef } from "./slots.ts";

/** Teto de alcance: além disso o som nem é disparado (economiza voz e CPU). */
const MAX_HEARD = 70;
const PANNER = { panningModel: "HRTF", distanceModel: "inverse", refDistance: 4, rolloffFactor: 1.3, maxDistance: 90 } as const;
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;

interface Voice { howl: Howl; id: number; group?: VoiceGroup; slot: string }
export interface PlayOpts {
  /** Som do próprio jogador: sem espacialização. Fora disso, usa `pos` (m) com atenuação por distância. */
  own?: boolean; pos?: { x: number; y: number; z: number };
  tier?: Tier; vol?: number;
}

/**
 * Motor de áudio da arena (Howler). Só camada de apresentação: nada aqui toca a simulação determinística,
 * e a aleatoriedade usa Math.random (nunca `world.rng`).
 * - Ouvinte: `setListener` copia câmera → Howler.pos/orientation todo quadro.
 * - Mix: P1/P2/P3 + ducking, 3 tiros e 4 passos simultâneos, variação de taxa/volume.
 * - Low-pass no master quando a vida do jogador cai abaixo de 25 %.
 * - Música: `playMusic` faz crossfade de 1,5 s (a Fase 2 só precisa preencher `music/*` em slots.ts).
 */
export class SoundEngine {
  private howls = new Map<string, Howl>();
  private voices = new Map<number, Voice>();
  private limiter = new VoiceLimiter();
  private ducker = new Ducker();
  private loops = new Map<string, Voice>();
  private music: { slot: string; howl: Howl; id: number } | null = null;
  private filter: BiquadFilterNode | null = null;
  private lpTarget = 22000;
  prefs: AudioPrefs;

  constructor(storage?: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null) {
    this.storage = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    this.prefs = loadPrefs(this.storage);
    this.applyPrefs();
    for (const [slot, def] of Object.entries(SLOTS)) if (def.src && !def.loop && !slot.startsWith("music/")) this.howlFor(slot, def);
  }
  private storage: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null;

  private howlFor(slot: string, def: SlotDef): Howl {
    let h = this.howls.get(slot);
    if (!h) { h = new Howl({ src: [def.src!], preload: true, loop: !!def.loop, volume: 1 }); this.howls.set(slot, h); }
    return h;
  }

  /** Precisa de gesto do jogador (JOGAR): destrava o contexto e liga o low-pass no master. */
  resume() {
    const ctx = Howler.ctx;
    if (!ctx) return;
    void ctx.resume();
    if (!this.filter && Howler.masterGain) {
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 22000; f.Q.value = 0.7;
      Howler.masterGain.disconnect(); Howler.masterGain.connect(f); f.connect(ctx.destination);
      this.filter = f;
    }
  }

  setPrefs(p: Partial<AudioPrefs>) { this.prefs = { ...this.prefs, ...p }; savePrefs(this.storage, this.prefs); this.applyPrefs(); }
  private applyPrefs() {
    Howler.volume(this.prefs.geral); Howler.mute(this.prefs.mudo.geral);
    if (this.music) this.music.howl.volume(ganhoCanal(this.prefs, "musica"), this.music.id);
    // laços já tocando acompanham o canal de efeitos
    for (const v of this.loops.values()) { const d = SLOTS[v.slot]; v.howl.volume((d?.vol ?? 1) * ganhoCanal(this.prefs, "efeitos"), v.id); }
  }
  restaurarPadrao() { this.prefs = prefsPadrao(); savePrefs(this.storage, this.prefs); this.applyPrefs(); }
  /** Tique curto ao soltar um slider (ou clicar): efeitos usam um tiro do repulsor; interface, um clique mínimo gerado na hora. */
  preview(canal: Canal) {
    if (canal === "efeitos") this.play("armadura/repulsor_fire", { own: true, tier: 2 });
    else if (canal === "ui") this.uiClick();
    else if (canal === "musica" && !this.music) this.playMusic("music/lobby");
  }
  /** O único som de interface da Fase 1/2: clique mínimo (os `ui/*` de arquivo continuam mudos). */
  uiClick() {
    const g = ganhoCanal(this.prefs, "ui"), ctx = Howler.ctx;
    if (g <= 0 || !ctx || ctx.state !== "running") return;
    const o = ctx.createOscillator(), a = ctx.createGain(), t = ctx.currentTime;
    o.type = "square"; o.frequency.value = 520; a.gain.setValueAtTime(0.1 * g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(a); a.connect(Howler.masterGain ?? ctx.destination); o.start(t); o.stop(t + 0.06);
  }

  /** Ouvinte = câmera do jogador. `fwd` unitário; o "up" é sempre +Y. */
  setListener(p: { x: number; y: number; z: number }, fwd: { x: number; y: number; z: number }) {
    Howler.pos(p.x, p.y, p.z);
    Howler.orientation(fwd.x, fwd.y, fwd.z, 0, 1, 0);
    this.listener = p;
  }
  private listener = { x: 0, y: 0, z: 0 };
  private lastOwn = -9;
  /** O jogador acabou de ouvir um som próprio (últimos `s` segundos)? Usado para não empilhar o som procedural antigo. */
  recentOwn(s = 0.2) { return now() - this.lastOwn < s; }

  /** Vida do jogador (0..1): abaixo de 25 % o master abafa, suave. */
  setHealth(frac: number) {
    const hz = lowpassFreq(frac);
    if (hz === this.lpTarget || !this.filter || !Howler.ctx) return;
    this.lpTarget = hz;
    this.filter.frequency.setTargetAtTime(hz, Howler.ctx.currentTime, 0.25);
  }

  /** Toca um slot. Slot da Fase 2 (sem arquivo) é silêncio por definição. */
  play(slot: string, o: PlayOpts = {}): number | null {
    const def = SLOTS[slot];
    const gCanal = ganhoCanal(this.prefs, slot.startsWith("ui/") ? "ui" : "efeitos");
    if (!def || !def.src || gCanal <= 0) return null;
    const own = o.own ?? false, tier = o.tier ?? def.tier;
    if (!own && o.pos) {
      const d = Math.hypot(o.pos.x - this.listener.x, o.pos.y - this.listener.y, o.pos.z - this.listener.z);
      if (d > MAX_HEARD) return null;
    }
    const t = now();
    if (own) this.lastOwn = t;
    if (tier === 1) this.ducker.trigger(t);
    const h = this.howlFor(slot, def);
    const v = variar(Math.random(), Math.random(), (def.vol ?? 1) * (o.vol ?? 1) * gCanal * this.ducker.gain(tier, t));
    const id = h.play();
    h.rate(v.rate, id); h.volume(v.vol, id);
    if (!own && o.pos) { h.pannerAttr({ ...PANNER }, id); h.pos(o.pos.x, o.pos.y, o.pos.z, id); }
    else h.stereo(0, id);
    const voice: Voice = { howl: h, id, group: def.group, slot };
    this.voices.set(id, voice);
    if (def.group) for (const old of this.limiter.acquire(def.group, id)) this.cut(old);
    h.once("end", () => this.drop(id), id);
    return id;
  }

  /** Passo `n` (0..4 sorteado se omitido). */
  footstep(o: PlayOpts & { variant?: number } = {}) {
    return this.play(`shared/footstep_${1 + (o.variant ?? Math.floor(Math.random() * 5))}`, o);
  }

  /** Corta a voz mais antiga com um fade curto (nunca de golpe, para não estalar). */
  private cut(id: number) {
    const v = this.voices.get(id); if (!v) return;
    this.voices.delete(id);
    v.howl.fade(v.howl.volume(id) as number, 0, 70, id);
    setTimeout(() => v.howl.stop(id), 80);
  }
  private drop(id: number) { const v = this.voices.get(id); if (!v) return; this.voices.delete(id); if (v.group) this.limiter.release(v.group, id); }

  /** Laço (propulsor): uma voz por `key`; se já tocava, só atualiza a posição. */
  startLoop(key: string, slot: string, o: PlayOpts = {}) {
    const def = SLOTS[slot], gc = ganhoCanal(this.prefs, "efeitos"); if (!def?.src || gc <= 0) return;
    const cur = this.loops.get(key);
    if (cur) { if (!o.own && o.pos) cur.howl.pos(o.pos.x, o.pos.y, o.pos.z, cur.id); return; }
    const h = new Howl({ src: [def.src], loop: true, volume: 0 });
    const id = h.play(); const vol = (def.vol ?? 1) * gc * (o.vol ?? 1);
    if (!o.own && o.pos) { h.pannerAttr({ ...PANNER }, id); h.pos(o.pos.x, o.pos.y, o.pos.z, id); } else h.stereo(0, id);
    h.fade(0, vol * ((o.tier ?? def.tier) === 3 ? 0.42 : 1), 220, id);
    this.loops.set(key, { howl: h, id, slot });
  }
  stopLoop(key: string) {
    const v = this.loops.get(key); if (!v) return;
    this.loops.delete(key);
    v.howl.fade(v.howl.volume(v.id) as number, 0, 250, v.id);
    setTimeout(() => { v.howl.stop(v.id); v.howl.unload(); }, 280);
  }
  stopAllLoops() { for (const k of [...this.loops.keys()]) this.stopLoop(k); }

  /**
   * Crossfade entre faixas (1,5 s por padrão). `null` só desce a atual (ex.: entrar na partida: nenhuma música em jogo).
   * Respeita o bloqueio de autoplay: se o navegador ainda não liberou o áudio, guarda o pedido e toca no primeiro gesto.
   */
  playMusic(slot: string | null, fade = 1.5) {
    this.wantMusic = slot;
    const ms = Math.round(fade * 1000), prev = this.music;
    if (prev && prev.slot === slot) return;
    if (prev) { prev.howl.fade(prev.howl.volume(prev.id) as number, 0, ms, prev.id); setTimeout(() => { if (this.music?.id !== prev.id || this.music?.howl !== prev.howl) prev.howl.stop(prev.id); }, ms + 50); this.music = null; }
    const def = slot ? SLOTS[slot] : null;
    if (!slot || !def?.src) return;
    const ctx = Howler.ctx;
    if (ctx && ctx.state !== "running") { this.armUnlock(); return; }
    this.startMusic(slot, def, ms);
  }
  private startMusic(slot: string, def: SlotDef, ms: number) {
    if (this.music?.slot === slot) return;
    // faixas ficam carregadas: voltar ao lobby ou ao pódio troca na hora, sem baixar o arquivo de novo
    let h = this.musicHowls.get(slot);
    if (!h) { h = new Howl({ src: [def.src!], loop: !!def.loop, volume: 0, preload: true }); this.musicHowls.set(slot, h); }
    const id = h.play(); h.stereo(0, id); h.volume(0, id);
    h.fade(0, ganhoCanal(this.prefs, "musica"), ms, id);
    this.music = { slot, howl: h, id };
  }
  private musicHowls = new Map<string, Howl>();
  private wantMusic: string | null = null; private unlockArmed = false;
  private armUnlock() {
    if (this.unlockArmed || typeof window === "undefined") return;
    this.unlockArmed = true;
    const go = () => {
      window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); window.removeEventListener("touchend", go);
      this.unlockArmed = false; this.resume();
      const slot = this.wantMusic, def = slot ? SLOTS[slot] : null;
      if (slot && def?.src && !this.music) this.startMusic(slot, def, 1500);
    };
    window.addEventListener("pointerdown", go); window.addEventListener("keydown", go); window.addEventListener("touchend", go);
  }

  dispose() {
    this.stopAllLoops(); this.playMusic(null, 0.1);
    for (const h of this.howls.values()) h.unload();
    for (const h of this.musicHowls.values()) h.unload();
    this.musicHowls.clear();
    this.howls.clear(); this.voices.clear();
    if (this.filter && Howler.masterGain && Howler.ctx) { try { Howler.masterGain.disconnect(); Howler.masterGain.connect(Howler.ctx.destination); this.filter.disconnect(); } catch { /* contexto já fechado */ } this.filter = null; }
  }
}

let compartilhado: SoundEngine | null = null;
/** Um motor só para o site da arena (lobby e partida): a música continua entre as telas. */
export function soundEngine(): SoundEngine { return (compartilhado ??= new SoundEngine()); }
