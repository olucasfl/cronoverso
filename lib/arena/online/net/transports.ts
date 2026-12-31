import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "../../../conta";
import type { NetMsg } from "./protocol.ts";
import type { Transport } from "./session.ts";

/**
 * Transporte híbrido da partida online.
 *  1. Tenta abrir um DataChannel WebRTC (não ordenado, sem retransmissão: o mais rápido que o navegador oferece sem servidor dedicado).
 *  2. Enquanto ele não abre (ou se cair, ou se a rede bloquear), tudo segue pelo Supabase Realtime (broadcast), que passa por qualquer firewall.
 * O Realtime também é o canal de sinalização do WebRTC.
 */
type Wire = { from: string; to: string; msg: NetMsg };
type Sig = { from: string; to: string; kind: "offer" | "answer" | "ice"; data: unknown };

const ICE: RTCConfiguration = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
/** O broadcast do Realtime tem limite de mensagens por segundo: as entradas viram ~20 pacotes/s (cada um repete os comandos recentes). */
const RT_INPUT_EVERY_MS = 50;
/** Snapshots pelo Realtime: 10/s por jogador. A 20/s, com 3 convidados, host e entradas passam do limite do canal e alguns jogadores ficam mudos. */
const RT_SNAP_EVERY_MS = 95;
/** DataChannel que abre mas deixa de entregar (NAT, troca de rede) continua "open" por muito tempo: sem nada chegando por ele, usa o Realtime. */
const DC_STALE_MS = 1500;
/** Enquanto o canal direto está mudo, ainda manda uma cópia por ele a cada tanto, para voltar a usá-lo se ele se recuperar. */
const DC_PROBE_MS = 1000;

export class HybridTransport implements Transport {
  readonly kind = "hybrid";
  private ch: RealtimeChannel;
  private cb?: (from: string, msg: NetMsg) => void;
  private peers = new Map<string, { pc: RTCPeerConnection; dc?: RTCDataChannel }>();
  private lastInputAt = 0; private pendingInput?: { to: string; msg: NetMsg };
  private rxDc = new Map<string, number>(); private probeAt = new Map<string, number>(); private snapRtAt = new Map<string, number>();
  private timer?: ReturnType<typeof setInterval>;
  /** Para a tela mostrar "P2P" ou "Servidor". */
  onRoute?: (peer: string, via: "rtc" | "realtime") => void;

  constructor(readonly selfId: string, roomId: string, private isHost: boolean, ready?: () => void) {
    if (!supabase) throw new Error("Supabase não configurado");
    this.ch = supabase.channel(`arena-net-${roomId}`, { config: { broadcast: { self: false, ack: false }, presence: { key: selfId } } });
    this.ch.on("broadcast", { event: "m" }, ({ payload }) => { const w = payload as Wire; if (w.to === this.selfId || w.to === "*") this.cb?.(w.from, w.msg); });
    this.ch.on("broadcast", { event: "sig" }, ({ payload }) => { void this.onSignal(payload as Sig); });
    this.ch.subscribe((st) => { if (st === "SUBSCRIBED") { ready?.(); if (!this.isHost) void this.connectTo("host"); } });
    this.timer = setInterval(() => this.flushInput(), RT_INPUT_EVERY_MS);
  }
  onMessage(cb: (from: string, msg: NetMsg) => void) { this.cb = cb; }

  /** O canal direto com `id` está aberto E entregando (chegou algo por ele há pouco)? */
  private dcSaudavel(id: string, dc: RTCDataChannel | undefined): dc is RTCDataChannel {
    if (!dc || dc.readyState !== "open") return false;
    return performance.now() - (this.rxDc.get(id) ?? 0) <= DC_STALE_MS;
  }
  send(to: string, msg: NetMsg) {
    const dc = this.peers.get(to)?.dc;
    if (this.dcSaudavel(to, dc)) { try { dc.send(JSON.stringify({ from: this.selfId, msg })); return; } catch { /* cai para o Realtime */ } }
    const agora = performance.now();
    if (dc && dc.readyState === "open" && agora - (this.probeAt.get(to) ?? 0) > DC_PROBE_MS) {
      this.probeAt.set(to, agora);
      try { dc.send(JSON.stringify({ from: this.selfId, msg })); } catch { /* sem teste desta vez */ }
    }
    if (msg.t === "in") { this.pendingInput = { to, msg }; return; }
    if (msg.t === "snap") { if (agora - (this.snapRtAt.get(to) ?? 0) < RT_SNAP_EVERY_MS) return; this.snapRtAt.set(to, agora); }
    void this.ch.send({ type: "broadcast", event: "m", payload: { from: this.selfId, to, msg } satisfies Wire });
  }
  private flushInput() {
    const p = this.pendingInput; if (!p || performance.now() - this.lastInputAt < RT_INPUT_EVERY_MS - 1) return;
    this.pendingInput = undefined; this.lastInputAt = performance.now();
    void this.ch.send({ type: "broadcast", event: "m", payload: { from: this.selfId, to: p.to, msg: p.msg } satisfies Wire });
  }

  // ---- WebRTC ----
  private peer(id: string) {
    let p = this.peers.get(id);
    if (p) return p;
    const pc = new RTCPeerConnection(ICE);
    p = { pc }; this.peers.set(id, p);
    pc.onicecandidate = (e) => { if (e.candidate) this.signal({ from: this.selfId, to: id, kind: "ice", data: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") { p!.dc = undefined; this.onRoute?.(id, "realtime"); } };
    pc.ondatachannel = (e) => this.bind(id, e.channel);
    return p;
  }
  private bind(id: string, dc: RTCDataChannel) {
    const p = this.peer(id); p.dc = dc;
    dc.onopen = () => { this.rxDc.set(id, performance.now()); this.onRoute?.(id, "rtc"); };
    dc.onclose = () => { p.dc = undefined; this.onRoute?.(id, "realtime"); };
    dc.onmessage = (e) => { this.rxDc.set(id, performance.now()); try { const w = JSON.parse(e.data as string) as { from: string; msg: NetMsg }; this.cb?.(w.from, w.msg); } catch { /* pacote inválido */ } };
  }
  private signal(s: Sig) { void this.ch.send({ type: "broadcast", event: "sig", payload: s }); }
  private async connectTo(id: string) {
    const p = this.peer(id);
    this.bind(id, p.pc.createDataChannel("arena", { ordered: false, maxRetransmits: 0 }));
    const offer = await p.pc.createOffer(); await p.pc.setLocalDescription(offer);
    this.signal({ from: this.selfId, to: id, kind: "offer", data: offer });
  }
  private async onSignal(s: Sig) {
    if (s.to !== this.selfId) return;
    const p = this.peer(s.from);
    try {
      if (s.kind === "offer") {
        await p.pc.setRemoteDescription(s.data as RTCSessionDescriptionInit);
        const ans = await p.pc.createAnswer(); await p.pc.setLocalDescription(ans);
        this.signal({ from: this.selfId, to: s.from, kind: "answer", data: ans });
      } else if (s.kind === "answer") await p.pc.setRemoteDescription(s.data as RTCSessionDescriptionInit);
      else await p.pc.addIceCandidate(s.data as RTCIceCandidateInit);
    } catch { /* a negociação falhou: o Realtime continua levando tudo */ }
  }

  /** Rota atual para um par, para o indicador de rede. */
  routeOf(id: string): "rtc" | "realtime" { return this.dcSaudavel(id, this.peers.get(id)?.dc) ? "rtc" : "realtime"; }
  close() {
    if (this.timer) clearInterval(this.timer);
    for (const p of this.peers.values()) { p.dc?.close(); p.pc.close(); }
    this.peers.clear();
    void supabase?.removeChannel(this.ch);
  }
}

/**
 * Transporte local (só para testar duas abas no mesmo navegador, sem Supabase): BroadcastChannel entre as janelas.
 * Ligado por `?netlocal=1` na URL da arena, e só fora de produção.
 */
export class LocalTransport implements Transport {
  readonly kind = "local";
  private ch: BroadcastChannel;
  private cb?: (from: string, msg: NetMsg) => void;
  readonly selfId: string;
  constructor(selfId: string, roomId: string) {
    this.selfId = selfId;
    this.ch = new BroadcastChannel(`arena-net-local-${roomId}`);
    this.ch.onmessage = (e) => { const w = e.data as Wire; if (w.to === this.selfId || w.to === "*") this.cb?.(w.from, w.msg); };
  }
  onMessage(cb: (from: string, msg: NetMsg) => void) { this.cb = cb; }
  send(to: string, msg: NetMsg) { this.ch.postMessage({ from: this.selfId, to, msg } satisfies Wire); }
  close() { this.ch.close(); }
}

/** Escolhe o transporte da partida: híbrido (WebRTC + Realtime) ou o local de testes. */
export function criarTransporte(selfId: string, roomId: string, isHost: boolean): Transport & { routeOf?(id: string): "rtc" | "realtime" | "local" } {
  if (typeof window !== "undefined" && process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).get("netlocal") === "1") {
    const t = new LocalTransport(isHost ? "host" : selfId, roomId);
    return Object.assign(t, { routeOf: () => "local" as const });
  }
  return new HybridTransport(isHost ? "host" : selfId, roomId, isHost);
}
