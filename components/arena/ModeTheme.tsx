import type { GameModeId } from "@/lib/arena/core/types";

/** Identidade de cada modo: cor, mapa de fundo, frase de uma linha e ícone desenhado (sem emoji). */
export const MODE_THEME: Record<GameModeId, { cor: string; cor2: string; frase: string; mapa: string }> = {
  treino: { cor: "#2fc4ff", cor2: "#12408a", frase: "Aprenda os golpes sem pressa", mapa: "Sala de simulação" },
  duelo: { cor: "#ff4057", cor2: "#7a1224", frase: "Você contra um rival, melhor de 3", mapa: "Santuário" },
  arena2v2: { cor: "#4f8bff", cor2: "#1a2f78", frase: "Dupla contra dupla, reviva o parceiro", mapa: "Heliporto" },
  dominacao: { cor: "#ffc21a", cor2: "#7a4a08", frase: "Segure a zona e encha a barra", mapa: "Cidade neon" },
  caos: { cor: "#ff7a2a", cor2: "#6e2410", frase: "Todos contra todos, 12 abates", mapa: "Bifrost" },
  horda: { cor: "#b66bff", cor2: "#3f1672", frase: "Resista a ondas e chefes com 3 aliados", mapa: "Praça Velha" },
};

export function ModeIcon({ id }: { id: GameModeId }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="ar-mi">
      {id === "treino" && <><circle cx="16" cy="16" r="11" {...p} /><circle cx="16" cy="16" r="6" {...p} /><circle cx="16" cy="16" r="1.6" fill="currentColor" /></>}
      {id === "duelo" && <><path d="M6 6l12 12M26 6L14 18" {...p} /><path d="M5 27l5-5M27 27l-5-5M10 22l2 2M22 22l-2 2" {...p} /></>}
      {id === "arena2v2" && <><circle cx="10" cy="11" r="3.4" {...p} /><circle cx="22" cy="11" r="3.4" {...p} /><path d="M4 26c0-4 3-7 6-7s6 3 6 7M16 26c0-4 3-7 6-7s6 3 6 7" {...p} /></>}
      {id === "dominacao" && <><path d="M8 28V5" {...p} /><path d="M8 6h16l-4 5 4 5H8" {...p} /></>}
      {id === "caos" && <path d="M16 3l3 8 8-3-5 7 7 4-8 2 2 8-7-5-7 5 2-8-8-2 7-4-5-7 8 3z" {...p} />}
      {id === "horda" && <><path d="M3 22c3-6 5-6 8 0s5 6 8 0 5-6 8 0" {...p} /><path d="M3 14c3-6 5-6 8 0s5 6 8 0 5-6 8 0" {...p} opacity="0.55" /></>}
    </svg>
  );
}
