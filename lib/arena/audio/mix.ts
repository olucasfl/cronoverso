// Lógica pura do mixer da arena (sem Howler, sem DOM): limite de vozes, prioridade/ducking,
// variação orgânica, filtro de vida baixa, preferências. Fica separada para ser testada em Node.

/** P1 = 100 % (sempre à frente) · P2 = 75 % · P3 = 35–50 % (bots; nunca mascaram o jogador). */
export type Tier = 1 | 2 | 3;
export const TIER_GAIN: Record<Tier, number> = { 1: 1, 2: 0.75, 3: 0.42 };
/** Quanto cada nível cede enquanto um P1 toca (ducking). */
const DUCK_BY_P1: Record<Tier, number> = { 1: 1, 2: 0.85, 3: 0.6 };
export const DUCK_HOLD = 0.35;

export class Ducker {
  private until = 0;
  /** Chame ao tocar um som P1; os níveis abaixo ficam mais baixos por `DUCK_HOLD` s. */
  trigger(now: number, hold = DUCK_HOLD) { this.until = Math.max(this.until, now + hold); }
  factor(tier: Tier, now: number) { return now < this.until ? DUCK_BY_P1[tier] : 1; }
  gain(tier: Tier, now: number) { return TIER_GAIN[tier] * this.factor(tier, now); }
}

export type VoiceGroup = "shot" | "step";
export const VOICE_CAP: Record<VoiceGroup, number> = { shot: 3, step: 4 };

/** Cada grupo guarda as vozes em ordem de início; passando do teto, a mais antiga sai (com fade, a cargo de quem chamou). */
export class VoiceLimiter {
  private live: Record<VoiceGroup, number[]> = { shot: [], step: [] };
  private cap: Record<VoiceGroup, number>;
  constructor(cap: Record<VoiceGroup, number> = VOICE_CAP) { this.cap = cap; }
  /** Registra a voz `id` e devolve as que devem ser cortadas. */
  acquire(group: VoiceGroup, id: number): number[] {
    const l = this.live[group]; l.push(id);
    return l.length > this.cap[group] ? l.splice(0, l.length - this.cap[group]) : [];
  }
  release(group: VoiceGroup, id: number) { const l = this.live[group], i = l.indexOf(id); if (i >= 0) l.splice(i, 1); }
  count(group: VoiceGroup) { return this.live[group].length; }
}

export const RATE_RANGE: [number, number] = [0.94, 1.06];
export const VOL_JITTER = 0.08;
/** `r1`,`r2` ∈ [0,1): fonte de aleatoriedade (Math.random no jogo, fixa nos testes). Só camada visual: nunca use `world.rng`. */
export function variar(r1: number, r2: number, vol = 1) {
  return { rate: RATE_RANGE[0] + (RATE_RANGE[1] - RATE_RANGE[0]) * r1, vol: vol * (1 + (r2 * 2 - 1) * VOL_JITTER) };
}

/** Low-pass dinâmico: aberto acima de 25 % de vida; abaixo, fecha até ~600 Hz (abafado, "zunindo") em 0 %. */
export const LOWPASS_OPEN = 22000, LOWPASS_MIN = 600, LOW_HP = 0.25;
export function lowpassFreq(hpFrac: number): number {
  if (hpFrac >= LOW_HP) return LOWPASS_OPEN;
  const t = Math.max(0, hpFrac) / LOW_HP;
  return Math.round(LOWPASS_MIN * Math.pow(LOWPASS_OPEN / LOWPASS_MIN, t * t));
}

/** Contatos do pé: fases (0..1) dos mínimos locais do quadril no ciclo (curva `hy` do clipe); mantém os 2 mais fundos e separados. */
export function footContacts(hy: ArrayLike<number>): number[] {
  const n = hy.length; if (n < 6) return [];
  const mins: { i: number; v: number }[] = [];
  for (let i = 0; i < n; i++) { const a = hy[(i + n - 1) % n], b = hy[i], c = hy[(i + 1) % n]; if (b <= a && b < c) mins.push({ i, v: b }); }
  mins.sort((x, y) => x.v - y.v);
  const out: number[] = [];
  for (const m of mins) { const p = m.i / n; if (out.every((q) => { const d = Math.abs(q - p); return Math.min(d, 1 - d) > 0.25; })) out.push(p); if (out.length === 2) break; }
  return out.sort((a, b) => a - b);
}
/** Marcas cruzadas ao ir de `prev` a `cur` (fases 0..1, com volta de ciclo). */
export function crossed(prev: number, cur: number, marks: number[]): number[] {
  const wrap = cur < prev;
  return marks.filter((m) => (wrap ? m > prev || m <= cur : m > prev && m <= cur));
}

/** Quatro canais: geral (master), música (lobby e pódio), efeitos de combate e interface. Cada um tem volume e mudo próprios. */
export type Canal = "geral" | "musica" | "efeitos" | "ui";
export const CANAIS: Canal[] = ["geral", "musica", "efeitos", "ui"];
export interface AudioPrefs { geral: number; musica: number; efeitos: number; ui: number; mudo: Record<Canal, boolean> }
export const PREFS_KEY = "cronoverso.arena.audio.v2";
const PREFS_KEY_V1 = "cronoverso.arena.audio.v1";
export const PREFS_DEFAULT: AudioPrefs = { geral: 0.8, musica: 0.6, efeitos: 1, ui: 0.7, mudo: { geral: false, musica: false, efeitos: false, ui: false } };
export const prefsPadrao = (): AudioPrefs => ({ ...PREFS_DEFAULT, mudo: { ...PREFS_DEFAULT.mudo } });
const c01 = (x: unknown, d: number) => typeof x === "number" && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : d;
export function parsePrefs(raw: string | null | undefined): AudioPrefs {
  try {
    const j = raw ? JSON.parse(raw) as Record<string, unknown> : {};
    const m = (j.mudo && typeof j.mudo === "object" ? j.mudo : {}) as Record<string, unknown>;
    const todos = j.mudo === true; // formato antigo: um mudo só
    return {
      geral: c01(j.geral, PREFS_DEFAULT.geral), musica: c01(j.musica, PREFS_DEFAULT.musica), efeitos: c01(j.efeitos, PREFS_DEFAULT.efeitos), ui: c01(j.ui, PREFS_DEFAULT.ui),
      mudo: { geral: todos || m.geral === true, musica: m.musica === true, efeitos: m.efeitos === true, ui: m.ui === true },
    };
  } catch { return prefsPadrao(); }
}
/** Ganho efetivo de um canal (0 se o canal ou o geral estão mudos). O geral já multiplica no master do Howler; aqui entra só o canal. */
export const ganhoCanal = (p: AudioPrefs, c: Canal) => (p.mudo.geral || p.mudo[c] ? 0 : p[c]);
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }
export const loadPrefs = (s: KV | null | undefined) => { try { return parsePrefs(s?.getItem(PREFS_KEY) ?? s?.getItem(PREFS_KEY_V1)); } catch { return prefsPadrao(); } };
export const savePrefs = (s: KV | null | undefined, p: AudioPrefs) => { try { s?.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* storage cheio ou bloqueado: segue sem salvar */ } };
