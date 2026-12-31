import type { Alert, Banner, HudSnap, KillEntry, Match } from "./core/match";
import type { Combatant } from "./core/kit";
import { prefs } from "./prefs";
import type { Pop } from "@/components/arena/GameUi";

type Set<T> = (f: T | ((p: T) => T)) => void;
export interface HudSetters {
  setSnap: Set<HudSnap | null>; setBanners: Set<Banner[]>; setAlerts: Set<Alert[]>; setPops: Set<Pop[]>; setKills: Set<KillEntry[]>;
}
type Drain = ReturnType<Match["drainUi"]>;

/**
 * Ponte entre o laço do jogo (60+ quadros por segundo) e a interface em React: o estado só é publicado a ~15 Hz, ou na hora
 * quando há banner, aviso ou número de dano. Também limpa banners, avisos e números com o tempo.
 */
/** Faixas que ficam mais tempo na tela (resultado, rodada, chefe). */
const BANNER_MS = new Set((["victory", "defeat", "round", "sudden", "boss"]));

export class HudBridge {
  private acc = 0;
  /** Um temporizador por faixa e por aviso: cada um vive o tempo certo desde que entra (antes, um relógio global tirava o primeiro da fila em qualquer instante). */
  private timers = new Set<number>();
  private later(ms: number, fn: () => void) { const id = window.setTimeout(() => { this.timers.delete(id); fn(); }, ms); this.timers.add(id); }
  constructor(private s: HudSetters, private toScreen: (x: number, y: number, z: number) => { x: number; y: number; on: boolean }, private onBanner: () => void) {}

  flush(dt: number, ui: Drain, match: Match, paused: boolean, subject?: Combatant) {
    this.acc += dt;
    const dirty = ui.banners.length || ui.alerts.length || ui.pops.length;
    if (this.acc < 1 / 15 && !dirty) return;
    this.acc = 0;
    const s = this.s;
    if (!paused) s.setSnap(match.snapshot(subject));
    if (ui.banners.length) {
      s.setBanners((b) => [...b, ...ui.banners].slice(-3)); this.onBanner();
      for (const b of ui.banners) this.later(BANNER_MS.has(b.kind) ? 3000 : 2200, () => s.setBanners((x) => x.filter((y) => y.id !== b.id)));
    }
    if (ui.alerts.length) {
      s.setAlerts((a) => [...a, ...ui.alerts].slice(-4));
      for (const a of ui.alerts) this.later(2600, () => s.setAlerts((x) => x.filter((y) => y.id !== a.id)));
    }
    if (ui.pops.length && prefs.numerosDano) {
      const add: Pop[] = ui.pops.map((p) => { const sc = this.toScreen(p.at.x, p.at.y + 1.7, p.at.z); return { id: p.id, amount: Math.round(p.amount), kill: p.kill, kind: p.kind, x: sc.x + (Math.random() - 0.5) * 30, y: sc.y - 10, on: sc.on }; }).filter((p) => p.on);
      if (add.length) s.setPops((a) => [...a, ...add].slice(-14));
    }
    s.setKills((k) => (k.length === match.kills.length && k[k.length - 1]?.id === match.kills[match.kills.length - 1]?.id ? k : match.kills.slice(-5)));
  }

  /** Limpa os números de dano com o tempo (banners e avisos têm temporizador próprio). Devolve a função que para tudo. */
  startGc(): () => void {
    const b = window.setInterval(() => this.s.setPops((p) => (p.length ? p.slice(-6) : p)), 1800);
    return () => { clearInterval(b); for (const t of this.timers) clearTimeout(t); this.timers.clear(); };
  }
}
