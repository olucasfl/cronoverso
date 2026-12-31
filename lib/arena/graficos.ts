/** Presets gráficos da partida. Puro (sem three nem DOM) para ter teste. */
export type Qualidade = "performance" | "medio" | "alto";
export const QUALIDADES: { id: Qualidade; nome: string; desc: string }[] = [
  { id: "performance", nome: "Desempenho", desc: "Sem brilho, sombras leves a 15 Hz, resolução 1.0x" },
  { id: "medio", nome: "Médio", desc: "Sem brilho, sombras a 20 Hz, resolução até 1.25x" },
  { id: "alto", nome: "Alto", desc: "Brilho (bloom) em meia resolução, sombras a 30 Hz, resolução até 1.5x" },
];
export const ESCALAS = [0.75, 1, 1.25, 1.5] as const;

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
  performance: { escala: 1, bloom: false, sombra: 512, sombraACada: 4 },
  medio: { escala: 1.25, bloom: false, sombra: 1024, sombraACada: 3 },
  alto: { escala: 1.5, bloom: true, sombra: 1024, sombraACada: 2 },
};

export const pixelRatioDe = (dpr: number, q: Qualidade, escala: number | null) => Math.max(0.5, Math.min(dpr || 1, escala ?? PRESETS[q].escala));
export const bloomAtivo = (q: Qualidade, ajuste: boolean | null) => ajuste ?? PRESETS[q].bloom;

/** Lê a qualidade guardada. "padrao" (versão antiga, com brilho em tudo) vira "medio": é o ajuste que tira o brilho de quem estava em 30–40 FPS. */
export function lerQualidade(raw: string | null, aparelhoFraco: boolean): Qualidade {
  if (raw === "performance" || raw === "medio" || raw === "alto") return raw;
  if (raw === "padrao") return "medio";
  return aparelhoFraco ? "performance" : "medio";
}

/**
 * Escalador de resolução dinâmico: a média dos últimos 30 quadros decide. Abaixo de 57 FPS por mais de 1 s a escala interna cai 12%
 * (piso 0,6x); com 59 FPS ou mais por 3 s ela volta 5% por vez, até 1x. Puro: recebe só o tempo de cada quadro.
 */
export const ESCALADOR = { janela: 30, baixo: 57, alto: 59, esperaBaixo: 1, esperaAlto: 3, passoBaixo: 0.88, passoAlto: 1.05, min: 0.6, max: 1 } as const;
export function criarEscalador() {
  const buf = new Float32Array(ESCALADOR.janela);
  let n = 0, i = 0, soma = 0, escala = 1, abaixo = 0, acima = 0, fundo = 0, corte = false;
  return {
    get escala() { return escala; },
    reset() { n = 0; i = 0; soma = 0; abaixo = 0; acima = 0; escala = 1; fundo = 0; corte = false; },
    /** Verdadeiro uma vez a cada 2 s que a escala já está no piso e o FPS continua baixo: hora de cortar outra coisa (brilho, sombra, multidão). */
    cortar(): boolean { const r = corte; corte = false; return r; },
    /** Devolve a nova escala se mudou, senão null. */
    quadro(dt: number): number | null {
      if (!(dt > 0) || dt > 0.25) { abaixo = 0; acima = 0; return null; } // pausa, aba em segundo plano ou travada de carga: não conta
      soma += dt - buf[i]; buf[i] = dt; i = (i + 1) % ESCALADOR.janela; if (n < ESCALADOR.janela) n++;
      if (n < ESCALADOR.janela) return null;
      const fps = n / soma;
      if (fps < ESCALADOR.baixo) { abaixo += dt; acima = 0; } else if (fps >= ESCALADOR.alto) { acima += dt; abaixo = 0; } else { abaixo = 0; acima = 0; }
      if (escala <= ESCALADOR.min && fps < ESCALADOR.baixo) { fundo += dt; if (fundo > 2) { fundo = 0; corte = true; } } else fundo = 0;
      if (abaixo > ESCALADOR.esperaBaixo && escala > ESCALADOR.min) { escala = Math.max(ESCALADOR.min, +(escala * ESCALADOR.passoBaixo).toFixed(3)); abaixo = 0; n = 0; i = 0; soma = 0; buf.fill(0); return escala; }
      if (acima > ESCALADOR.esperaAlto && escala < ESCALADOR.max) { escala = Math.min(ESCALADOR.max, +(escala * ESCALADOR.passoAlto).toFixed(3)); acima = 0; return escala; }
      return null;
    },
  };
}
