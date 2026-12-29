import type { HeroDefinition, HeroId } from "../core/types";
import { ARMADURA } from "./armadura";
import { BASTIAO } from "./bastiao";
import { ESTRONDO } from "./estrondo";
import { TECELAO } from "./tecelao";

export const HERO_ORDER: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo"];
export const HEROES: Record<HeroId, HeroDefinition> = {
  armadura: ARMADURA,
  tecelao: TECELAO,
  bastiao: BASTIAO,
  estrondo: ESTRONDO,
};
