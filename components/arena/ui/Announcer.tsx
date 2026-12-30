"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Alert, Banner } from "@/lib/arena/core/match";

const LONG = new Set(["victory", "defeat", "round", "sudden", "boss"]);

/** Nível 1: anúncio tático no terço superior, ~1,8 s, uma faixa luminosa que some sozinha (sem botão de fechar). */
export function Announcer({ banners }: { banners: Banner[] }) {
  const last = banners.filter((b) => !(b.kind === "start" && b.text === "LUTEM!")).at(-1);
  const [cur, setCur] = useState<Banner | null>(null);
  useEffect(() => {
    if (!last) return;
    setCur(last);
    const id = window.setTimeout(() => setCur((c) => (c && c.id === last.id ? null : c)), LONG.has(last.kind) ? 2400 : 1800);
    return () => window.clearTimeout(id);
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="ux-announce" aria-live="polite">
      <AnimatePresence>
        {cur && (
          <motion.div key={cur.id} data-kind={cur.kind} initial={{ opacity: 0, scaleX: 0.7 }} animate={{ opacity: 1, scaleX: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            <h2>{cur.text}</h2>{cur.sub && <p>{cur.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Nível 2: pílulas translúcidas no canto superior direito, abaixo do kill feed. Somem sozinhas e nunca pedem clique. */
export function ToastStack({ items, className = "" }: { items: { id: number; text: string; tone?: Alert["tone"] }[]; className?: string }) {
  return (
    <ul className={`ux-toasts ${className}`} role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.li key={t.id} layout data-tone={t.tone ?? "info"} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>{t.text}</motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
