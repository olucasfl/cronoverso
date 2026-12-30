/** Presets gráficos da partida. Puro (sem three nem DOM) para ter teste. */
export type Qualidade = "performance" | "medio" | "alto";
export const QUALIDADES: { id: Qualidade; nome: string; desc: string }[] = [
  { id: "performance", nome: "Desempenho", desc: "Sem brilho, sombras leves, resolução 1.0x" },
  { id: "medio", nome: "Médio", desc: "Sem brilho, sombras a 30 Hz, resolução até 1.25x" },
  { id: "alto", nome: "Alto", desc: "Brilho (bloom), sombras a cada quadro, resolução até 1.25x" },
];
export const ESCALAS = [0.75, 1, 1.25] as const;

export interface PresetGfx {
  /** Teto da escala de resolução (pixel ratio). O aparelho nunca passa do próprio devicePixelRatio. */
  escala: number;
  bloom: boolean;
  /** Lado do mapa de sombra (px). */
  sombra: number;
  /** Atualiza o mapa de sombra a cada N quadros: o cenário é fixo e o custo da passada de sombra cai em N vezes. */
  sombraACada: number;
}
export const PRESETS: Record<Qualidade, PresetGfx> = {
  performance: { escala: 1, bloom: false, sombra: 512, sombraACada: 3 },
  medio: { escala: 1.25, bloom: false, sombra: 1024, sombraACada: 2 },
  alto: { escala: 1.25, bloom: true, sombra: 1024, sombraACada: 1 },
};

export const pixelRatioDe = (dpr: number, q: Qualidade, escala: number | null) => Math.max(0.5, Math.min(dpr || 1, escala ?? PRESETS[q].escala));
export const bloomAtivo = (q: Qualidade, ajuste: boolean | null) => ajuste ?? PRESETS[q].bloom;

/** Lê a qualidade guardada. "padrao" (versão antiga, com brilho em tudo) vira "medio": é o ajuste que tira o brilho de quem estava em 30–40 FPS. */
export function lerQualidade(raw: string | null, aparelhoFraco: boolean): Qualidade {
  if (raw === "performance" || raw === "medio" || raw === "alto") return raw;
  if (raw === "padrao") return "medio";
  return aparelhoFraco ? "performance" : "medio";
}
