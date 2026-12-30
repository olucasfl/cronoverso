import type { Alert, Banner, HudSnap, KillEntry, Match } from "./core/match";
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
export class HudBridge {
  private acc = 0;
  constructor(private s: HudSetters, private toScreen: (x: number, y: number, z: number) => { x: number; y: number; on: boolean }, private onBanner: () => void) {}

  flush(dt: number, ui: Drain, match: Match, paused: boolean) {
    this.acc += dt;
    const dirty = ui.banners.length || ui.alerts.length || ui.pops.length;
    if (this.acc < 1 / 15 && !dirty) return;
    this.acc = 0;
    const s = this.s;
    if (!paused) s.setSnap(match.snapshot());
    if (ui.banners.length) { s.setBanners((b) => [...b, ...ui.banners].slice(-3)); this.onBanner(); }
    if (ui.alerts.length) s.setAlerts((a) => [...a, ...ui.alerts].slice(-4));
    if (ui.pops.length && prefs.numerosDano) {
      const add: Pop[] = ui.pops.map((p) => { const sc = this.toScreen(p.at.x, p.at.y + 1.7, p.at.z); return { id: p.id, amount: Math.round(p.amount), kill: p.kill, kind: p.kind, x: sc.x + (Math.random() - 0.5) * 30, y: sc.y - 10, on: sc.on }; }).filter((p) => p.on);
      if (add.length) s.setPops((a) => [...a, ...add].slice(-14));
    }
    s.setKills((k) => (k.length === match.kills.length && k[k.length - 1]?.id === match.kills[match.kills.length - 1]?.id ? k : match.kills.slice(-5)));
  }

  /** Limpa banners, avisos e números com o tempo. Devolve a função que para os temporizadores. */
  startGc(): () => void {
    const a = window.setInterval(() => this.s.setBanners((b) => (b.length ? b.slice(1) : b)), 2600);
    const b = window.setInterval(() => { this.s.setAlerts((x) => (x.length ? x.slice(1) : x)); this.s.setPops((p) => (p.length ? p.slice(-6) : p)); }, 1800);
    return () => { clearInterval(a); clearInterval(b); };
  }
}
