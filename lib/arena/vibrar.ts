/** Vibração curta em acerto, abate e dano recebido. Onde o aparelho não vibra (iPhone, desktop), tudo isso é silencioso. */
export type Toque = "botao" | "acerto" | "abate" | "dano";
const PADROES: Record<Toque, number | number[]> = { botao: 8, acerto: 12, abate: [22, 40, 34], dano: 38 };
/** Acertos de rajada não podem virar um zumbido contínuo: no mínimo este intervalo entre vibrações do mesmo tipo. */
const INTERVALO: Record<Toque, number> = { botao: 0, acerto: 90, abate: 250, dano: 160 };

export interface NavVibra { vibrate?: (p: number | number[]) => boolean }

export function criarVibrador(nav: NavVibra | undefined, agora: () => number = () => Date.now()) {
  let ligado = true;
  const ultimo = new Map<Toque, number>();
  return {
    ligar(on: boolean) { ligado = on; if (!on) { try { nav?.vibrate?.(0); } catch { /* ignora */ } } },
    get ligado() { return ligado; },
    /** Devolve true só se a vibração foi pedida ao aparelho. */
    vibrar(t: Toque): boolean {
      if (!ligado || typeof nav?.vibrate !== "function") return false;
      const t0 = agora();
      if (t0 - (ultimo.get(t) ?? -Infinity) < INTERVALO[t]) return false;
      ultimo.set(t, t0);
      try { return nav.vibrate(PADROES[t]) !== false; } catch { return false; }
    },
  };
}

export const vibrador = criarVibrador(typeof navigator !== "undefined" ? (navigator as NavVibra) : undefined);
export const vibrar = (t: Toque) => vibrador.vibrar(t);
