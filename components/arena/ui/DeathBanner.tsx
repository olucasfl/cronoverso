"use client";
import type { KillEntry } from "@/lib/arena/core/match";
import { heroName } from "./Portrait";

/** Faixa curta e translúcida abaixo da mira: quem te eliminou e quando você volta. Substitui o painel que cobria a tela. */
export function DeathBanner({ kills, respawnIn, onReplay }: { kills: KillEntry[]; respawnIn: number; onReplay?: () => void }) {
  const k = [...kills].reverse().find((x) => x.me);
  return (
    <div className="ux-dead" role="status">
      <p className="ux-dead-by">{k ? <>ELIMINADO POR <b>{k.killerName}</b><small>{heroName(k.killerHero)}</small></> : "ELIMINADO"}</p>
      {respawnIn > 0 && <p className="ux-dead-back">VOLTA EM <b>{Math.ceil(respawnIn)}s</b></p>}
      <p className="ux-dead-keys"><kbd>TAB</kbd> Placar e dano{onReplay && <> <button type="button" onClick={onReplay}>Ver repetição</button></>}</p>
    </div>
  );
}
