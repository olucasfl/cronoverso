import type { Combatant, HeroKit } from "./core/kit.ts";
import type { AbilityKey, HeroId } from "./core/types";
import { ARMADURA_KIT, createArmaduraVisual } from "./heroes/armadura.ts";
import { BASTIAO_KIT, createBastiaoVisual } from "./heroes/bastiao.ts";
import { COLOSSO_KIT, createColossoVisual } from "./heroes/colosso.ts";
import { ESTRONDO_KIT, createEstrondoVisual } from "./heroes/estrondo.ts";
import { OPTIMUS_KIT, createOptimusVisual } from "./heroes/optimus.ts";
import { TECELAO_KIT, createTecelaoVisual } from "./heroes/tecelao.ts";
import type { VisualFactory } from "./render/visual.ts";

export const KITS: Record<HeroId, HeroKit> = { armadura: ARMADURA_KIT, tecelao: TECELAO_KIT, bastiao: BASTIAO_KIT, estrondo: ESTRONDO_KIT, colosso: COLOSSO_KIT, optimus: OPTIMUS_KIT };
export const VISUALS: Record<HeroId, VisualFactory> = { armadura: createArmaduraVisual, tecelao: createTecelaoVisual, bastiao: createBastiaoVisual, estrondo: createEstrondoVisual, colosso: createColossoVisual, optimus: createOptimusVisual };

const kitOf = (c: Combatant): HeroKit | undefined => (KITS as Partial<Record<string, HeroKit>>)[c.hero];
/**
 * Encurta a recarga de `key` em `seconds`. Sempre por aqui (e não mexendo em `cd` direto): heróis com cargas refazem o
 * ícone a cada quadro a partir delas, então só o `cd` encurtado fazia o ícone dizer "pronto" com a carga ainda vazia.
 */
export function cutCooldown(c: Combatant, key: AbilityKey, seconds: number): void {
  c.cd[key] = Math.max(0, c.cd[key] - seconds);
  kitOf(c)?.cutCd?.(c, key, seconds);
}
/** Zera todas as recargas e enche as cargas (Treino, recomeço, atalhos de teste). */
export function clearCooldowns(c: Combatant, keys: readonly AbilityKey[] = Object.keys(c.cd) as AbilityKey[]): void {
  for (const k of keys) c.cd[k] = 0;
  kitOf(c)?.refillCd?.(c);
}
