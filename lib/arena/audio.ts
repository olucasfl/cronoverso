/** Efeitos sonoros 100% procedurais (Web Audio): nenhum arquivo de áudio, nenhuma música. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<string, number>();
  muted = false;
  volume = 0.5;

  /** Precisa de um gesto do usuário (clique em JOGAR) para o navegador liberar o áudio. */
  resume() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor(); this.master.connect(comp); comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate; this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume();
  }
  setVolume(v: number) { this.volume = v; if (this.master) this.master.gain.value = this.muted ? 0 : v; }
  setMuted(m: boolean) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : this.volume; }

  private gate(name: string, gap: number) { const n = performance.now(); if (n - (this.last.get(name) ?? -1e9) < gap) return false; this.last.set(name, n); return true; }
  private tone(freq: number, dur: number, o: { type?: OscillatorType; to?: number; vol?: number; delay?: number; pan?: number } = {}) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + (o.delay ?? 0);
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = o.type ?? "sine"; osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    const v = o.vol ?? 0.2; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out: AudioNode = g;
    if (o.pan !== undefined && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    osc.connect(g); out.connect(this.master); osc.start(t); osc.stop(t + dur + 0.02);
  }
  private noise(dur: number, o: { f?: number; to?: number; q?: number; vol?: number; delay?: number; type?: BiquadFilterType } = {}) {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime + (o.delay ?? 0);
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = o.type ?? "bandpass"; f.frequency.setValueAtTime(o.f ?? 1200, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur); f.Q.value = o.q ?? 1;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol ?? 0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + dur + 0.02);
  }

  shot(hero: string) {
    if (!this.gate("shot" + hero, 70)) return;
    if (hero === "armadura") { this.tone(900, 0.09, { type: "sawtooth", to: 260, vol: 0.12 }); this.noise(0.06, { f: 4000, vol: 0.07 }); }
    else if (hero === "tecelao") this.noise(0.1, { f: 2500, to: 700, vol: 0.12 });
    else if (hero === "bastiao") { this.noise(0.12, { f: 600, to: 200, vol: 0.18, type: "lowpass" }); this.tone(130, 0.1, { type: "triangle", vol: 0.14 }); }
    else { this.noise(0.14, { f: 500, to: 160, vol: 0.2, type: "lowpass" }); this.tone(90, 0.14, { type: "sawtooth", to: 60, vol: 0.16 }); }
  }
  ability(key: string) {
    if (!this.gate("ab" + key, 90)) return;
    if (key === "Q") { this.tone(300, 0.22, { type: "sawtooth", to: 900, vol: 0.14 }); this.noise(0.2, { f: 1800, vol: 0.1 }); }
    else if (key === "E") { this.tone(220, 0.35, { type: "sine", to: 440, vol: 0.18 }); this.tone(330, 0.35, { type: "triangle", to: 660, vol: 0.1 }); }
    else if (key === "SHIFT") this.noise(0.3, { f: 400, to: 3000, vol: 0.2 });
    else if (key === "V") { this.tone(160, 0.3, { type: "square", to: 70, vol: 0.12 }); this.noise(0.28, { f: 900, to: 200, vol: 0.14 }); }
    else if (key === "R") { this.tone(80, 0.9, { type: "sawtooth", to: 400, vol: 0.2 }); this.noise(0.9, { f: 200, to: 2400, vol: 0.18 }); this.tone(660, 0.6, { type: "sine", to: 1320, vol: 0.1, delay: 0.3 }); }
  }
  /** Passo: o timbre muda com o piso (pedra da praça, madeira das galerias, água do chafariz). */
  step(surface: "pedra" | "madeira" | "agua", speed = 1) {
    if (!this.gate("step", 90)) return;
    const v = Math.min(1, 0.55 + speed * 0.12);
    if (surface === "pedra") { this.noise(0.05, { f: 1800 + Math.random() * 500, to: 600, vol: 0.05 * v, type: "bandpass", q: 2 }); this.tone(110 + Math.random() * 20, 0.05, { type: "sine", vol: 0.04 * v }); }
    else if (surface === "madeira") { this.tone(190 + Math.random() * 30, 0.07, { type: "triangle", to: 120, vol: 0.07 * v }); this.noise(0.04, { f: 900, vol: 0.04 * v, type: "bandpass", q: 3 }); }
    else this.noise(0.09, { f: 3200, to: 1200, vol: 0.06 * v, type: "highpass" });
  }
  /** Pouso: mais forte quanto maior a queda. */
  land(force: number) {
    if (!this.gate("land", 150)) return;
    const f = Math.max(0.2, Math.min(1, force / 14));
    this.tone(80, 0.18, { type: "sine", to: 45, vol: 0.22 * f }); this.noise(0.1, { f: 700, to: 200, vol: 0.2 * f, type: "lowpass" });
  }
  hit(big = false) { if (!this.gate("hit", 40)) return; this.tone(big ? 160 : 260, 0.08, { type: "square", to: 90, vol: big ? 0.2 : 0.12 }); this.noise(0.06, { f: 2200, vol: 0.1 }); }
  hurt() { if (!this.gate("hurt", 120)) return; this.tone(120, 0.18, { type: "sawtooth", to: 60, vol: 0.2 }); this.noise(0.12, { f: 400, type: "lowpass", vol: 0.18 }); }
  kill() { this.tone(520, 0.12, { type: "triangle", vol: 0.2 }); this.tone(780, 0.2, { type: "triangle", vol: 0.18, delay: 0.09 }); }
  death() { this.tone(300, 0.6, { type: "sawtooth", to: 50, vol: 0.2 }); this.noise(0.5, { f: 600, to: 120, vol: 0.2 }); }
  boom() { this.tone(70, 0.6, { type: "sine", to: 30, vol: 0.4 }); this.noise(0.5, { f: 900, to: 120, vol: 0.3, type: "lowpass" }); }
  parry() { this.tone(1400, 0.3, { type: "triangle", vol: 0.2 }); this.tone(2100, 0.3, { type: "sine", vol: 0.12 }); this.noise(0.05, { f: 5000, vol: 0.14 }); }
  orb() { this.tone(660, 0.1, { vol: 0.16 }); this.tone(990, 0.16, { vol: 0.16, delay: 0.07 }); }
  ready() { this.tone(880, 0.07, { type: "triangle", vol: 0.1 }); }
  countdown(go: boolean) { this.tone(go ? 880 : 440, go ? 0.5 : 0.15, { type: "square", vol: 0.14 }); }
  banner() { this.tone(180, 0.4, { type: "sawtooth", to: 360, vol: 0.12 }); this.noise(0.4, { f: 500, to: 4000, vol: 0.1 }); }
  victory() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, { type: "triangle", vol: 0.2, delay: i * 0.12 })); }
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, { type: "triangle", vol: 0.2, delay: i * 0.15 })); }
  click() { this.tone(500, 0.05, { type: "square", vol: 0.08 }); }
}
