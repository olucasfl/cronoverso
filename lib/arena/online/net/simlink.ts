import type { NetMsg } from "./protocol.ts";
import type { Transport } from "./session.ts";

/** Rede falsa para os testes: atraso, jitter, perda, duplicação e reordenação, com relógio virtual e semente fixa. */
export class SimNet {
  now = 0;
  private q: { at: number; to: SimEndpoint; from: string; msg: NetMsg }[] = [];
  private r: () => number;
  sent = 0; dropped = 0;
  opts: { oneWay: number; jitter?: number; loss?: number; seed?: number };
  constructor(opts: { oneWay: number; jitter?: number; loss?: number; seed?: number }) {
    this.opts = opts;
    let a = (opts.seed ?? 7) >>> 0;
    this.r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  endpoint(id: string) { return new SimEndpoint(this, id); }
  eps = new Map<string, SimEndpoint>();
  deliver(from: string, to: string, msg: NetMsg) {
    this.sent++;
    if (this.r() < (this.opts.loss ?? 0)) { this.dropped++; return; }
    const dest = this.eps.get(to); if (!dest) return;
    const at = this.now + this.opts.oneWay + (this.opts.jitter ?? 0) * this.r();
    this.q.push({ at, to: dest, from, msg: JSON.parse(JSON.stringify(msg)) as NetMsg });
  }
  advance(dt: number) {
    this.now += dt;
    const due = this.q.filter((m) => m.at <= this.now).sort((a, b) => a.at - b.at);
    this.q = this.q.filter((m) => m.at > this.now);
    for (const m of due) m.to.cb?.(m.from, m.msg);
  }
}
export class SimEndpoint implements Transport {
  readonly kind = "sim";
  cb?: (from: string, msg: NetMsg) => void;
  private net: SimNet; readonly id: string;
  constructor(net: SimNet, id: string) { this.net = net; this.id = id; net.eps.set(id, this); }
  send(to: string, msg: NetMsg) { this.net.deliver(this.id, to, msg); }
  onMessage(cb: (from: string, msg: NetMsg) => void) { this.cb = cb; }
  close() { this.net.eps.delete(this.id); }
}
