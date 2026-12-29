import type { HeroDefinition, HeroId } from "../core/types";
import { ARMADURA } from "./armadura.ts";
import { BASTIAO } from "./bastiao.ts";
import { ESTRONDO } from "./estrondo.ts";
import { TECELAO } from "./tecelao.ts";

export const HERO_ORDER: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo"];
export const HEROES: Record<HeroId, HeroDefinition> = {
  armadura: ARMADURA,
  tecelao: TECELAO,
  bastiao: BASTIAO,
  estrondo: ESTRONDO,
};
