/** Preferências da Arena que o jogador liga e desliga. Guardadas à parte do resto para um valor quebrado nunca afetar o jogo. */
export interface Prefs {
  vibracao: boolean; efeitosCamera: boolean;
  /** Olhar para cima ao puxar para baixo (mouse, toque e analógico). */
  invertirY: boolean;
  /** Graus somados ao campo de visão de cada herói (negativo fecha, positivo abre). */
  campoDeVisao: number;
  /** Brilho (bloom): `null` segue o preset gráfico (liga só no Alto). */
  bloom: boolean | null;
  /** Escala de resolução: `null` segue o preset. */
  escalaRes: number | null;
  mostrarFps: boolean;
  /** Números de dano flutuando na tela. */
  numerosDano: boolean;
  /** Magnetismo de mira nos seus tiros (só vale onde a simulação roda: solo e anfitrião). */
  magnetismo: boolean;
  /** Multiplicador da sensibilidade da mira. */
  sensibilidade: number;
  /** Quem pode te convidar para uma sala. */
  convites: "todos" | "amigos";
  /** Distância da câmera atrás do herói e o ombro em que ela fica (a tecla C troca o ombro na partida). */
  distanciaCamera: "perto" | "media" | "longe";
  ombro: "direita" | "esquerda";
}
/** Metros atrás da cabeça para cada distância. */
export const CAM_DIST = { perto: 2.4, media: 3.0, longe: 3.8 } as const;
export const SENS_LIMITES = { min: 0.3, max: 2.5 } as const;
export const FOV_LIMITES = { min: -10, max: 20 } as const;
export const PREFS_PADRAO: Prefs = { vibracao: true, efeitosCamera: true, invertirY: false, campoDeVisao: 0, bloom: null, escalaRes: null, mostrarFps: true, numerosDano: true, magnetismo: true, sensibilidade: 1, convites: "todos", distanciaCamera: "media", ombro: "direita" };
const KEY = "cronoverso.arena.prefs";

export function lerPrefs(raw: string | null): Prefs {
  const out = { ...PREFS_PADRAO };
  if (!raw) return out;
  try {
    const o = JSON.parse(raw) as Record<string, unknown> | null;
    if (o && typeof o === "object") {
      for (const k of ["vibracao", "efeitosCamera", "invertirY", "mostrarFps", "numerosDano", "magnetismo"] as const) if (typeof o[k] === "boolean") out[k] = o[k] as boolean;
      if (typeof o.bloom === "boolean") out.bloom = o.bloom;
      if (typeof o.escalaRes === "number" && [0.75, 1, 1.25].includes(o.escalaRes)) out.escalaRes = o.escalaRes;
      if (typeof o.sensibilidade === "number" && Number.isFinite(o.sensibilidade)) out.sensibilidade = Math.min(SENS_LIMITES.max, Math.max(SENS_LIMITES.min, o.sensibilidade));
      if (o.convites === "todos" || o.convites === "amigos") out.convites = o.convites;
      if (o.distanciaCamera === "perto" || o.distanciaCamera === "media" || o.distanciaCamera === "longe") out.distanciaCamera = o.distanciaCamera;
      if (o.ombro === "direita" || o.ombro === "esquerda") out.ombro = o.ombro;
      const f = o.campoDeVisao;
      if (typeof f === "number" && Number.isFinite(f)) out.campoDeVisao = Math.min(FOV_LIMITES.max, Math.max(FOV_LIMITES.min, Math.round(f)));
    }
  } catch { /* texto quebrado: fica com o padrão */ }
  return out;
}

/** Estado vivo: o laço do jogo lê daqui a cada quadro, sem passar por props. */
export const prefs: Prefs = { ...PREFS_PADRAO };

export function carregarPrefs() {
  try { Object.assign(prefs, lerPrefs(localStorage.getItem(KEY))); } catch { /* sem armazenamento */ }
  return prefs;
}
export function definirPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  prefs[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
}
