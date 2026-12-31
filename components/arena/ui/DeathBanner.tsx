"use client";
import { useState } from "react";
import { Skull } from "lucide-react";
import type { KillEntry } from "@/lib/arena/core/match";
import { Portrait, heroName } from "./Portrait";

/**
 * Morte contada com imagem: clarão vermelho, tela escurecida com borda pulsando, caveira que estoura no centro,
 * o rosto de quem te eliminou e a volta como contagem + barra que esvazia (a barra é só CSS, sem estado por quadro).
 */
export function DeathBanner({ kills, respawnIn, onReplay }: { kills: KillEntry[]; respawnIn: number; onReplay?: () => void }) {
  const k = [...kills].reverse().find((x) => x.me);
  const [total] = useState(() => Math.max(respawnIn, 0)); // o painel nasce na morte: o primeiro valor é o tempo todo
  return (
    <div className="ux-dead" role="status" aria-label={k ? `Você morreu. Eliminado por ${k.killerName}` : "Você morreu"}>
      <i className="ux-dead-flash" /><i className="ux-dead-dark" /><i className="ux-dead-vig" />
      <div className="ux-dead-core">
        <div className="ux-dead-skull"><i /><i /><Skull aria-hidden="true" strokeWidth={1.6} /></div>
        {k && (
          <div className="ux-dead-killer">
            <Portrait hero={k.killerHero} size="md" />
            <span><small>Eliminado por</small><b>{k.killerName}</b><em>{heroName(k.killerHero)}</em></span>
          </div>
        )}
        {respawnIn > 0 && (
          <div className="ux-dead-back" aria-label={`Volta em ${Math.ceil(respawnIn)} segundos`}>
            <b>{Math.ceil(respawnIn)}<small>s</small></b>
            {total > 0 && <span className="ux-dead-bar"><u style={{ ["--t" as string]: `${total}s` }} /></span>}
          </div>
        )}
        <p className="ux-dead-keys"><kbd>TAB</kbd> Placar e dano{onReplay && <> <button type="button" onClick={onReplay}>Ver repetição</button></>}</p>
      </div>
    </div>
  );
}
