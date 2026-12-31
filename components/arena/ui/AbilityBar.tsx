"use client";
import { useEffect, useRef, useState } from "react";
import type { HudSnap } from "@/lib/arena/core/match";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";
import { HEROES } from "@/lib/arena/heroes";
import { shortLabel, type Action, type Bindings } from "@/lib/arena/core/keybinds";
import { AbilityGlyph } from "./Glyph";

export const ACTION_OF: Record<AbilityKey, Action> = { Q: "Q", E: "E", SHIFT: "SHIFT", V: "V", R: "R", RMB: "rmb" };
const R_PX = 21, CIRC = 2 * Math.PI * R_PX;

/** Um poder: ícone, anel de recarga que se enche, número de segundos e selo da tecla; faz um clarão quando volta a ficar pronto. */
function Slot({ hero, k, remaining, total, label, name, charges }: { hero: HeroId; k: AbilityKey | "melee"; remaining: number; total: number; label: string; name: string; charges?: { n: number; max: number } }) {
  const ready = remaining <= 0.05;
  const was = useRef(ready);
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    if (ready && !was.current) { setFlash((n) => n + 1); const id = window.setTimeout(() => setFlash(0), 650); was.current = ready; return () => window.clearTimeout(id); }
    was.current = ready;
  }, [ready]);
  const p = ready ? 1 : 1 - Math.min(1, remaining / Math.max(0.01, total));
  return (
    <div className="ux-ab" data-ready={ready ? "1" : "0"} title={name}>
      <span className="ux-ab-ic">
        <svg viewBox="0 0 48 48" aria-hidden="true"><circle className="ux-ab-track" cx="24" cy="24" r={R_PX} /><circle className="ux-ab-ring" cx="24" cy="24" r={R_PX} strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - p)} transform="rotate(-90 24 24)" /></svg>
        <AbilityGlyph hero={hero} k={k} className="ux-ab-glyph" />
        {!ready && <b className="ux-ab-cd">{remaining >= 10 ? Math.ceil(remaining) : remaining.toFixed(1)}</b>}
        {flash > 0 && <em key={flash} className="ux-ab-flash" aria-hidden="true" />}
      </span>
      {charges && <span className="ux-ab-pips" aria-label={`${charges.n} de ${charges.max} cargas`}>{Array.from({ length: charges.max }, (_, i) => <i key={i} data-on={i < charges.n ? "1" : "0"} />)}</span>}
      <kbd>{label}</kbd>
    </div>
  );
}

/** Canto inferior direito: poderes com ícones próprios e a Ultimate em um medidor circular que acende em dourado aos 100%. */
export function AbilityBar({ hero, snap, binds }: { hero: HeroId; snap: HudSnap; binds: Bindings }) {
  const h = HEROES[hero];
  const ready = snap.ult >= 100;
  const ultName = h.habilidades.find((x) => x.key === "R")?.nome ?? "Ultimate";
  return (
    <div className="ux-abs" style={{ ["--hc" as string]: h.cor }}>
      <div className="ux-abs-row">
        {snap.abilities.filter((a) => a.key !== "RMB").map((a) => (
          <Slot key={a.key} hero={hero} k={a.key} remaining={a.remaining} total={a.total} label={shortLabel(binds[ACTION_OF[a.key]])} name={h.habilidades.find((x) => x.key === a.key)?.nome ?? ""} charges={snap.charges.find((c) => c.key === a.key)} />
        ))}
        {/* o golpe rápido (F) e a defesa do botão direito não entram na barra do teclado: aparecem nos controles; no celular têm botão próprio */}
      </div>
      <div className="ux-ult" data-ready={ready ? "1" : "0"} title={ultName}>
        <svg viewBox="0 0 64 64" aria-hidden="true"><circle className="ux-ult-track" cx="32" cy="32" r="28" /><circle className="ux-ult-ring" cx="32" cy="32" r="28" strokeDasharray={2 * Math.PI * 28} strokeDashoffset={2 * Math.PI * 28 * (1 - Math.min(1, snap.ult / 100))} transform="rotate(-90 32 32)" /></svg>
        {ready ? <AbilityGlyph hero={hero} k="R" className="ux-ult-glyph" /> : <b className="ux-ult-pct">{Math.floor(snap.ult)}<small>%</small></b>}
        <kbd>{ready ? shortLabel(binds.R) : "ULT"}</kbd>
      </div>
    </div>
  );
}
