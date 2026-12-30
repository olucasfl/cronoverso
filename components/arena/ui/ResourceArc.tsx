"use client";
import type { HudSnap } from "@/lib/arena/core/match";

/** Abaixo da mira: arco translúcido com a carga restante de recursos contínuos (combustível, sobrecarga, guarda). Some quando está cheio e parado. */
export function ResourceArc({ resources }: { resources: HudSnap["resources"] }) {
  return (
    <div className="ux-arcs" aria-hidden="true">
      {resources.map((r) => {
        const f = Math.max(0, Math.min(1, r.value / r.max));
        const hot = r.label === "Superaquecido" || r.label === "Sobrecarga";
        const shown = hot ? f > 0.02 : f < 0.995;
        return (
          <div key={r.label} className="ux-arc" data-on={shown ? "1" : "0"} data-hot={hot ? "1" : "0"} data-low={!hot && f < 0.3 ? "1" : "0"}>
            <svg viewBox="0 0 120 34"><path className="ux-arc-track" d="M8 6 Q60 36 112 6" pathLength={1} /><path className="ux-arc-fill" d="M8 6 Q60 36 112 6" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - f} /></svg>
            <small>{r.label}</small>
          </div>
        );
      })}
    </div>
  );
}
