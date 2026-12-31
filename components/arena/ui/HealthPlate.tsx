"use client";
import { HEROES } from "@/lib/arena/heroes";
import type { HeroId } from "@/lib/arena/core/types";
import { Portrait } from "./Portrait";

const HP_PER_SEG = 25;

/** Canto inferior esquerdo: retrato, vida em blocos de 25 HP (vermelho pulsando abaixo de 25%), número grande e nome do herói. */
export function HealthPlate({ hero, hp, maxHp, bonus = 0 }: { hero: HeroId; hp: number; maxHp: number; bonus?: number }) {
  const h = HEROES[hero];
  const segs = Math.max(1, Math.ceil(maxHp / HP_PER_SEG));
  const low = hp / maxHp < 0.25;
  return (
    <div className="ux-hp" data-low={low ? "1" : "0"} style={{ ["--hc" as string]: h.cor }}>
      <Portrait hero={hero} />
      <div className="ux-hp-body">
        <p className="ux-hp-num"><b>{Math.ceil(hp)}</b><span>/ {maxHp}</span>{bonus > 0.5 && <em className="ux-hp-plus">+{Math.ceil(bonus)}</em>}</p>
        <div className="ux-hp-bar" role="meter" aria-label="Vida" aria-valuenow={Math.ceil(hp)} aria-valuemax={maxHp}>
          {Array.from({ length: segs }, (_, i) => {
            const f = Math.max(0, Math.min(1, (hp - i * HP_PER_SEG) / HP_PER_SEG));
            return <i key={i}><u style={{ transform: `scaleX(${f})` }} /></i>;
          })}
        </div>
        <div className="ux-hp-bonus" data-on={bonus > 0.5 ? "1" : "0"} aria-hidden="true"><u style={{ transform: `scaleX(${Math.min(1, bonus / maxHp)})` }} /></div>
        <p className="ux-hp-name"><b>{h.nome}</b><small>{h.passiva.nome}</small></p>
      </div>
    </div>
  );
}
