import {
  ArrowDownToLine, Axe, Repeat, RotateCw, Truck, ChevronsUp, CircleDot, CloudLightning, Crosshair, Footprints, Flame, Hand, Mountain, Eye, Grid3x3, Hammer, HandFist, Megaphone, Network, Orbit, Radio, Rocket, Shield, ShieldCheck, Skull, Sun, Waypoints, Wind, Zap, Link2,
  type LucideIcon,
} from "lucide-react";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";

/** Um ícone vetorial por poder de cada herói (a ordem de leitura do jogo: o ícone diz o que o poder faz, a tecla vem em um selo à parte). */
const ICONS: Record<HeroId, Partial<Record<AbilityKey, LucideIcon>>> = {
  armadura: { Q: Zap, RMB: Shield, E: Radio, SHIFT: Rocket, V: Crosshair, R: Sun },
  tecelao: { RMB: Eye, Q: Link2, E: Crosshair, SHIFT: Waypoints, V: Grid3x3, R: Network },
  bastiao: { Q: CircleDot, RMB: Shield, E: Megaphone, SHIFT: ChevronsUp, V: ArrowDownToLine, R: ShieldCheck },
  estrondo: { RMB: Shield, Q: Hammer, E: Orbit, SHIFT: Wind, V: Zap, R: CloudLightning },
  colosso: { RMB: Shield, Q: Radio, E: Mountain, SHIFT: Footprints, V: Hand, R: Flame },
  optimus: { RMB: Repeat, Q: Crosshair, E: Truck, SHIFT: RotateCw, V: Axe, R: Zap },
};

export const MELEE_ICON: LucideIcon = HandFist;

export function abilityIcon(hero: HeroId | "dummy", key: AbilityKey): LucideIcon {
  if (hero === "dummy") return Skull;
  return ICONS[hero][key] ?? Zap;
}

/** Legenda curta (uma palavra) para os botões do celular. */
const SHORT: Record<HeroId, Partial<Record<AbilityKey, string>>> = {
  armadura: { Q: "Canhão", RMB: "Escudo", E: "Overdrive", SHIFT: "Voo", V: "Mísseis", R: "Unibeam" },
  tecelao: { RMB: "Reflexo", Q: "Casulo", E: "Estilingue", SHIFT: "Balanço", V: "Campo", R: "Teia Total" },
  bastiao: { Q: "Arremesso", RMB: "Muralha", E: "Formação", SHIFT: "Salto", V: "Golpe", R: "Liberdade" },
  estrondo: { RMB: "Barreira", Q: "Martelo", E: "Campo", SHIFT: "Voo", V: "Trovão", R: "Despertar" },
  colosso: { RMB: "Guarda", Q: "Palmada", E: "Salto", SHIFT: "Investida", V: "Agarrão", R: "Fúria" },
  optimus: { RMB: "Arma", Q: "Canhão", E: "Atropelar", SHIFT: "Rolar", V: "Machado", R: "Comboio" },
};
export function shortName(hero: HeroId | "dummy", key: AbilityKey): string {
  return hero === "dummy" ? "" : SHORT[hero][key] ?? "";
}
