import type { HeroKit } from "./core/kit.ts";
import type { HeroId } from "./core/types";
import { ARMADURA_KIT, createArmaduraVisual } from "./heroes/armadura.ts";
import { BASTIAO_KIT, createBastiaoVisual } from "./heroes/bastiao.ts";
import { ESTRONDO_KIT, createEstrondoVisual } from "./heroes/estrondo.ts";
import { TECELAO_KIT, createTecelaoVisual } from "./heroes/tecelao.ts";
import type { VisualFactory } from "./render/visual.ts";

export const KITS: Record<HeroId, HeroKit> = { armadura: ARMADURA_KIT, tecelao: TECELAO_KIT, bastiao: BASTIAO_KIT, estrondo: ESTRONDO_KIT };
export const VISUALS: Record<HeroId, VisualFactory> = { armadura: createArmaduraVisual, tecelao: createTecelaoVisual, bastiao: createBastiaoVisual, estrondo: createEstrondoVisual };
