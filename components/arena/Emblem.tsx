import type { HeroId } from "@/lib/arena/core/types";

/** Emblemas desenhados no traço dos ícones do Cronoverso (sem imagem externa). */
const DESENHOS: Record<HeroId, string[]> = {
  armadura: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 7.5l4.2 7.3H7.8z", "M12 11.4v.1"],
  tecelao: ["M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4", "M12 7.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6z", "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z"],
  bastiao: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 6.6a5.4 5.4 0 1 0 0 10.8 5.4 5.4 0 0 0 0-10.8z", "M12 8.8l1 2.2 2.4.3-1.8 1.6.5 2.3-2.1-1.2-2.1 1.2.5-2.3-1.8-1.6 2.4-.3z"],
  estrondo: ["M13.5 2.5L5 13.5h6l-1 8 8.5-11h-6z"],
  optimus: ["M4 17V9a1 1 0 0 1 1-1h8v9M13 11h4l3 3v3M3 17h18M7.500 19.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM16.500 19.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3Z"],
  colosso: ["M8 20v-6.5a3 3 0 0 1-2-2.8V8a1.6 1.6 0 0 1 3.2 0v1.5M9.2 9.5V6.2a1.6 1.6 0 0 1 3.2 0v3.3M12.4 9.5V6.8a1.6 1.6 0 0 1 3.2 0v3.6M15.6 10.4V8.4a1.6 1.6 0 0 1 3.2 0v3.6c0 3.600-1 5.400-2.800 6.400V20H8"],
};

export function Emblem({ id, className }: { id: HeroId; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
      {DESENHOS[id].map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}
