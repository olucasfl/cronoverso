import type { Combatant } from "../core/kit";
import { clamp } from "../core/math";
import type { VisualPose } from "./visual";

/** Pose padrão de andar/parar (braços soltos). Cada herói pode trocar por uma própria em `HeroVisual.pose`. */
export function locoPose(c: Combatant, t: number): VisualPose {
  const sp = Math.hypot(c.vel.x, c.vel.z);
  const k = clamp(sp / 7, 0, 1);
  if (!c.grounded) return { thighL: [0.08, -1, 0.3], calfL: [0.05, -0.8, -0.5], thighR: [-0.08, -1, 0.1], calfR: [-0.05, -0.9, -0.4], upperArmL: [0.4, -0.85, 0.2], foreArmL: [0.2, -0.6, 0.7], upperArmR: [-0.4, -0.85, 0.2], foreArmR: [-0.2, -0.6, 0.7] };
  const s = Math.sin(t * (4 + sp * 0.9)) * k;
  const a = s * 0.7, b = -s * 0.7;
  const bend = (x: number) => Math.max(0, -x) * 0.9;
  return {
    thighL: [0.08, -Math.cos(a), Math.sin(a)], calfL: [0.05, -Math.cos(a - bend(a)), Math.sin(a - bend(a))],
    thighR: [-0.08, -Math.cos(b), Math.sin(b)], calfR: [-0.05, -Math.cos(b - bend(b)), Math.sin(b - bend(b))],
    upperArmL: [0.26, -0.95, -b * 0.5], foreArmL: [0.14, -0.62, 0.78 - b * 0.3],
    upperArmR: [-0.26, -0.95, -a * 0.5], foreArmR: [-0.14, -0.62, 0.78 - a * 0.3],
  };
}

