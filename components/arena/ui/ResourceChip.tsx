"use client";
import type { HudSnap } from "@/lib/arena/core/match";
import type { HeroId } from "@/lib/arena/core/types";

/**
 * Indicador mínimo de recurso: UM símbolo e uma barra fina por herói, sem texto, no canto inferior esquerdo.
 * Só aparece quando importa (combustível gasto, guarda carregando...). As cargas de habilidade (ex.: fios de teia) ficam no próprio botão.
 */
const PRIMARIO: Record<HeroId, { label: RegExp; glyph: "flame" | "shield" | "bolt" } | null> = {
  armadura: null, // a energia do voo agora é a EnergyBar
  bastiao: { label: /Energia/, glyph: "shield" },
  estrondo: { label: /Tempestade/, glyph: "bolt" },
  tecelao: null,
  colosso: { label: /Fúria/, glyph: "flame" },
  optimus: null, // a arma em uso aparece no próprio botão direito
};
const GLYPH = {
  flame: "M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z",
  shield: "M12 2l8 3v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5z",
  bolt: "M13 2L5 14h6l-1 8 8-12h-6z",
} as const;

export function ResourceChip({ hero, resources }: { hero: HeroId; resources: HudSnap["resources"] }) {
  const cfg = PRIMARIO[hero];
  const r = cfg ? resources.find((x) => cfg.label.test(x.label)) : undefined;
  if (!cfg || !r) return null;
  const f = Math.max(0, Math.min(1, r.value / r.max));
  const hot = r.label === "Superaquecido";
  // armadura: só quando gastou combustível ou superaqueceu; escudo e raio: só quando há carga
  const show = cfg.glyph === "flame" ? hot || f < 0.995 : f > 0.02;
  return (
    <div className="ux-chip" data-on={show ? "1" : "0"} data-hot={hot ? "1" : "0"} data-low={!hot && cfg.glyph === "flame" && f < 0.3 ? "1" : "0"} data-full={f > 0.995 ? "1" : "0"} role="img" aria-label={`${r.label}: ${Math.round(f * 100)}%`}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPH[cfg.glyph]} /></svg>
      <i><b style={{ transform: `scaleX(${f})` }} /></i>
    </div>
  );
}

/** Energia que acaba (combustível do voo, fôlego na parede): barra bem simples no centro de baixo. Só aparece quando começa a gastar,
 *  regenera à vista e some de novo quando volta a 100%. Fica vermelha ao superaquecer e amarela quando está acabando. */
const ENERGIA: Partial<Record<HeroId, RegExp>> = { armadura: /Combust|Superaquec/, tecelao: /Fôlego/ };
export function EnergyBar({ hero, resources }: { hero: HeroId; resources: HudSnap["resources"] }) {
  const re = ENERGIA[hero];
  const r = re ? resources.find((x) => re.test(x.label)) : undefined;
  if (!r) return null;
  const f = Math.max(0, Math.min(1, r.value / r.max)), hot = r.label === "Superaquecido";
  const show = hot || f < 0.995;
  return (
    <div className="ux-energia" data-on={show ? "1" : "0"} data-hot={hot ? "1" : "0"} data-low={!hot && f < 0.3 ? "1" : "0"} role="img" aria-label={`Energia: ${Math.round(f * 100)}%`}>
      <small>{hot ? "Superaquecido" : "Energia"}</small>
      <i><b style={{ transform: `scaleX(${f})` }} /></i>
    </div>
  );
}
