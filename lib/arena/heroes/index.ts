import type { HeroDefinition, HeroId } from "../core/types";
import { ARMADURA } from "./armadura.ts";
import { BASTIAO } from "./bastiao.ts";
import { COLOSSO } from "./colosso.ts";
import { ESTRONDO } from "./estrondo.ts";
import { OPTIMUS } from "./optimus.ts";
import { TECELAO } from "./tecelao.ts";

export const HERO_ORDER: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo", "colosso", "optimus"];
export const HEROES: Record<HeroId, HeroDefinition> = {
  armadura: ARMADURA,
  tecelao: TECELAO,
  bastiao: BASTIAO,
  estrondo: ESTRONDO,
  colosso: COLOSSO,
  optimus: OPTIMUS,
};
