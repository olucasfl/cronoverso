import { emptyInput, type Input } from "../../core/kit.ts";
import type { Match, OnlineSlot } from "../../core/match.ts";
import type { HeroId } from "../../core/types";
import { KITS } from "../../kits.ts";
import { matchAuthority } from "./matchAuthority.ts";
import { ReplicaDriver } from "./replica.ts";
import { ClientSession, HostSession, type Transport } from "./session.ts";
import { criarTransporte } from "./transports";

export interface NetBoot { role: "host" | "guest" | "spectator"; myId: string; roomId: string; clients: string[] }
type Routed = Transport & { routeOf?(id: string): "rtc" | "realtime" | "local" };

/** Cola da partida online no Game.tsx: o anfitrião serve, o convidado prevê e o espectador só assiste. */
export function createGameNet(match: Match, boot: NetBoot) {
  const transport = criarTransporte(boot.myId, boot.roomId, boot.role === "host") as Routed;
  const w = match.world;
  let hostInput: Input = emptyInput();
  let host: HostSession | undefined, client: ClientSession | undefined, driver: ReplicaDriver | undefined, timer: ReturnType<typeof setInterval> | undefined;
  let clients = new Set(boot.clients);
  if (boot.role === "host") {
    host = new HostSession(matchAuthority(match, () => hostInput), transport);
    for (const id of clients) host.addClient(id);
  } else {
    const me = boot.role === "guest" ? match.me : null;
    const hero = (me?.hero ?? "armadura") as HeroId;
    client = new ClientSession(boot.myId, hero, me?.team ?? "a", KITS[hero], { obstacles: w.obstacles, terrain: w.terrain, arenaRadius: w.arenaRadius, bounds: w.bounds }, transport, "host");
    client.setClock(() => performance.now() / 1000);
    if (me) client.me.pos = { ...me.pos };
    driver = new ReplicaDriver(match, client, boot.role === "guest" ? boot.myId : null);
    if (boot.role === "spectator") timer = setInterval(() => client!.keepalive(), 100);
  }
  const routeText = () => {
    const ids = host ? [...clients] : ["host"];
    const rs = ids.map((i) => transport.routeOf?.(i) ?? "realtime");
    if (!rs.length) return "—";
    if (rs.every((r) => r === "local")) return "Local";
    return rs.every((r) => r === "rtc") ? "P2P (WebRTC)" : rs.some((r) => r === "rtc") ? "Misto" : "Servidor (Realtime)";
  };
  return {
    role: boot.role,
    /** Um passo de 1/60 s com a entrada local. */
    tick(input: Input) { if (host) { hostInput = input; host.tick(); } else if (client && boot.role === "guest") client.step(input); },
    /** Uma vez por quadro de tela. */
    frame(now: number, dt: number) { driver?.frame(now, dt); },
    /** O primeiro snapshot já chegou? (a réplica só desenha depois) */
    get ready() { return !client || !!client.buffer.latest; },
    /** Segundos sem notícia do anfitrião (sempre 0 para quem é o anfitrião). */
    silencio() { return client ? client.silencio(performance.now() / 1000) : 0; },
    get pingMs() { return host ? 0 : Math.round((client?.rtt ?? 0) * 1000); },
    get route() { return routeText(); },
    label() { return host ? `Anfitrião · ${clients.size} conectado${clients.size === 1 ? "" : "s"} · ${routeText()}` : `${Math.round((client?.rtt ?? 0) * 1000)} ms · ${routeText()}`; },
    /** Anfitrião: quem entrou/saiu da sala. */
    setClients(ids: string[]) {
      if (!host) return;
      for (const id of ids) if (!clients.has(id)) host.addClient(id);
      for (const id of clients) if (!ids.includes(id)) host.removeClient(id);
      clients = new Set(ids);
    },
    syncRoster(slots: OnlineSlot[]) { match.syncRoster(slots); },
    close() { if (timer) clearInterval(timer); transport.close(); },
  };
}
