/**
 * Posição e tamanho dos botões de toque, ajustáveis pelo jogador. Cada botão guarda só a diferença para o lugar de fábrica:
 * deslocamento em fração da largura/altura da tela (serve em qualquer aparelho e ao girar) e escala.
 */
export type BotaoId = "fire" | "jump" | "melee" | "Q" | "E" | "SHIFT" | "V" | "R" | "RMB";
export const BOTOES: readonly BotaoId[] = ["fire", "jump", "melee", "Q", "E", "SHIFT", "V", "R", "RMB"];
export interface Ajuste { dx: number; dy: number; s: number }
export type Layout = Partial<Record<BotaoId, Ajuste>>;

export const LIMITES = { desloc: 0.7, escalaMin: 0.6, escalaMax: 1.6, passoEscala: 0.1 } as const;
export const AJUSTE_PADRAO: Ajuste = { dx: 0, dy: 0, s: 1 };
const KEY = "cronoverso.arena.toque.layout";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const num = (n: unknown, padrao: number) => (typeof n === "number" && Number.isFinite(n) ? n : padrao);

/** Qualquer valor vira um ajuste válido: número ruim volta ao padrão, fora do limite é encostado no limite. */
export function limitar(a: Partial<Ajuste> | null | undefined): Ajuste {
  return {
    dx: clamp(num(a?.dx, 0), -LIMITES.desloc, LIMITES.desloc),
    dy: clamp(num(a?.dy, 0), -LIMITES.desloc, LIMITES.desloc),
    s: clamp(num(a?.s, 1), LIMITES.escalaMin, LIMITES.escalaMax),
  };
}

/** Lê o que está salvo; texto quebrado, botão desconhecido ou valor absurdo nunca derrubam a tela. */
export function lerLayout(raw: string | null): Layout {
  if (!raw) return {};
  let o: unknown;
  try { o = JSON.parse(raw); } catch { return {}; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return {};
  const out: Layout = {};
  for (const id of BOTOES) {
    const a = (o as Record<string, unknown>)[id];
    if (a && typeof a === "object") out[id] = limitar(a as Partial<Ajuste>);
  }
  return out;
}

export function carregarLayout(): Layout {
  try { return lerLayout(localStorage.getItem(KEY)); } catch { return {}; }
}
export function salvarLayout(l: Layout) {
  try { if (Object.keys(l).length === 0) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* armazenamento indisponível */ }
}

/** Arrasto em pixels vira deslocamento em fração da tela. */
export function mover(a: Ajuste | undefined, dxPx: number, dyPx: number, vw: number, vh: number): Ajuste {
  const b = a ?? AJUSTE_PADRAO;
  return limitar({ ...b, dx: b.dx + dxPx / Math.max(1, vw), dy: b.dy + dyPx / Math.max(1, vh) });
}

export function escalar(a: Ajuste | undefined, passos: number): Ajuste {
  const b = a ?? AJUSTE_PADRAO;
  return limitar({ ...b, s: Math.round((b.s + passos * LIMITES.passoEscala) * 100) / 100 });
}

/**
 * Depois de soltar o botão: se ele passou da borda da tela (com a margem), volta para dentro.
 * `rect` é onde o botão está agora, já com o ajuste atual aplicado.
 */
export function manterNaTela(a: Ajuste, rect: { left: number; top: number; right: number; bottom: number }, vw: number, vh: number, margem = 8): Ajuste {
  let ddx = 0, ddy = 0;
  if (rect.left < margem) ddx = margem - rect.left; else if (rect.right > vw - margem) ddx = vw - margem - rect.right;
  if (rect.top < margem) ddy = margem - rect.top; else if (rect.bottom > vh - margem) ddy = vh - margem - rect.bottom;
  return ddx || ddy ? mover(a, ddx, ddy, vw, vh) : a;
}

export const mudou = (a: Ajuste | undefined) => !!a && (a.dx !== 0 || a.dy !== 0 || a.s !== 1);

/** Variáveis CSS que o botão lê (`translate` e `scale` somam com o `transform` de pressionar). */
export function varsCss(a: Ajuste | undefined): Record<string, string> {
  const b = limitar(a);
  return { "--dx": String(b.dx), "--dy": String(b.dy), "--s": String(b.s) };
}
