/** Preferências da Arena que o jogador liga e desliga. Guardadas à parte do resto para um valor quebrado nunca afetar o jogo. */
export interface Prefs { vibracao: boolean; efeitosCamera: boolean }
export const PREFS_PADRAO: Prefs = { vibracao: true, efeitosCamera: true };
const KEY = "cronoverso.arena.prefs";

export function lerPrefs(raw: string | null): Prefs {
  const out = { ...PREFS_PADRAO };
  if (!raw) return out;
  try {
    const o = JSON.parse(raw) as Record<string, unknown> | null;
    if (o && typeof o === "object") for (const k of Object.keys(out) as (keyof Prefs)[]) if (typeof o[k] === "boolean") out[k] = o[k] as boolean;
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
