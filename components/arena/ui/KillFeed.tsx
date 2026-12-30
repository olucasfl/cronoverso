"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { KillEntry } from "@/lib/arena/core/match";
import { HEROES } from "@/lib/arena/heroes";
import { Skull } from "lucide-react";
import { AbilityGlyph } from "./Glyph";
import { Portrait } from "./Portrait";

const LIFE_MS = 4000;

/** Canto superior direito: atacante, ícone do poder, vítima. Cada linha some sozinha depois de 4 s. */
export function KillFeed({ kills }: { kills: KillEntry[] }) {
  const [gone, setGone] = useState<ReadonlySet<number>>(new Set());
  const scheduled = useRef(new Set<number>());
  useEffect(() => {
    const ids: number[] = [];
    for (const k of kills) {
      if (scheduled.current.has(k.id)) continue;
      scheduled.current.add(k.id);
      ids.push(window.setTimeout(() => setGone((g) => new Set(g).add(k.id)), LIFE_MS));
    }
    // sem limpeza dos timers: eles só marcam uma linha como vencida e valem mesmo se a lista mudar antes
  }, [kills]);
  const shown = kills.filter((k) => !gone.has(k.id)).slice(-5);
  return (
    <ul className="ux-feed" aria-label="Abates">
      <AnimatePresence initial={false}>
        {shown.map((k) => {
          const def = k.killerHero === "dummy" ? null : HEROES[k.killerHero];
          const ab = def?.habilidades.find((x) => x.nome === k.tag);
          return (
            <motion.li key={k.id} layout initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.16 }}
              data-mine={k.mine ? "1" : "0"} data-me={k.me ? "1" : "0"} data-side={k.killerTeam === "b" ? "foe" : "ally"}>
              <em>{k.killerName}</em><Portrait hero={k.killerHero} size="sm" />
              {ab ? <AbilityGlyph hero={k.killerHero} k={ab.key} className="ux-feed-ic" size={16} /> : <Skull className="ux-feed-ic" size={16} strokeWidth={2.4} aria-label={k.tag || "Golpe"} />}
              <Portrait hero={k.victimHero} size="sm" /><em>{k.victimName}</em>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
