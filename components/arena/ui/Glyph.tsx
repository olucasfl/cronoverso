"use client";
import { createElement } from "react";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";
import { abilityIcon, MELEE_ICON } from "./abilityIcons";

/** Ícone de um poder do herói. */
export function AbilityGlyph({ hero, k, className, size }: { hero: HeroId | "dummy"; k: AbilityKey | "melee"; className?: string; size?: number }) {
  return createElement(k === "melee" ? MELEE_ICON : abilityIcon(hero, k), { className, size, strokeWidth: 2.2, "aria-hidden": true });
}
