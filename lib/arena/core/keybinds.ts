/** Controles personalizáveis da Arena. Cada ação tem uma tecla (ou botão do mouse), guardada no navegador. */
export type Action = "forward" | "back" | "left" | "right" | "jump" | "lmb" | "rmb" | "melee" | "Q" | "E" | "SHIFT" | "V" | "R";
export type Bindings = Record<Action, string>;

export const ACTIONS: Action[] = ["forward", "back", "left", "right", "jump", "lmb", "rmb", "melee", "Q", "E", "SHIFT", "V", "R"];

export const DEFAULT_BINDINGS: Bindings = {
  forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", jump: "Space",
  lmb: "Mouse0", rmb: "Mouse2", melee: "KeyF", Q: "KeyQ", E: "KeyE", SHIFT: "ShiftLeft", V: "KeyV", R: "KeyR",
};

/** Teclas fixas: pausa, troca de ombro da câmera (C) e atalhos do Treino não podem ser usadas em ações. */
export const RESERVED = ["Escape", "KeyP", "KeyH", "KeyU", "KeyC", "KeyT", "KeyB"]; // KeyB: roda de gestos

export const STORAGE = "cronoverso:arena:keys:v1";

const isShift = (c: string) => c === "ShiftLeft" || c === "ShiftRight";

/** Ações ligadas a este código (Shift esquerdo e direito contam como o mesmo). */
export function actionsFor(b: Bindings, code: string): Action[] {
  return ACTIONS.filter((a) => b[a] === code || (isShift(code) && isShift(b[a])));
}

/** Mantido (pressionado) agora? `down` guarda códigos de teclas e "Mouse0..4". */
export function isHeld(b: Bindings, a: Action, down: ReadonlySet<string>): boolean {
  const c = b[a];
  return down.has(c) || (isShift(c) && (down.has("ShiftLeft") || down.has("ShiftRight")));
}

export interface RebindResult { bindings: Bindings; swapped?: Action; rejected?: "reservado" }

/** Troca a tecla de uma ação. Se outra ação já usa essa tecla, as duas trocam de lugar (nunca fica ação sem tecla). */
export function rebind(b: Bindings, action: Action, code: string): RebindResult {
  if (RESERVED.includes(code)) return { bindings: b, rejected: "reservado" };
  const other = ACTIONS.find((a) => a !== action && (b[a] === code || (isShift(code) && isShift(b[a]))));
  const next = { ...b, [action]: code };
  if (other) next[other] = b[action];
  return { bindings: next, swapped: other };
}

const LABELS: Record<string, string> = {
  Space: "Espaço", ShiftLeft: "Shift", ShiftRight: "Shift dir.", ControlLeft: "Ctrl", ControlRight: "Ctrl dir.", AltLeft: "Alt", AltRight: "Alt dir.", Tab: "Tab", CapsLock: "Caps",
  Enter: "Enter", Backspace: "Backspace", ArrowUp: "Seta ↑", ArrowDown: "Seta ↓", ArrowLeft: "Seta ←", ArrowRight: "Seta →",
  Mouse0: "Botão esquerdo", Mouse1: "Botão do meio", Mouse2: "Botão direito", Mouse3: "Botão lateral 1", Mouse4: "Botão lateral 2",
  Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\",
};
/** Nome legível de uma tecla ou botão do mouse. */
export function codeLabel(code: string): string {
  if (LABELS[code]) return LABELS[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  return code;
}
/** Versão curta para o cap da HUD (cabe em 44 px). */
export function shortLabel(code: string): string {
  const m: Record<string, string> = { Mouse0: "LMB", Mouse1: "MMB", Mouse2: "RMB", Mouse3: "M4", Mouse4: "M5", Space: "Esp", ShiftLeft: "Shift", ShiftRight: "Shift", ControlLeft: "Ctrl", ControlRight: "Ctrl", AltLeft: "Alt", AltRight: "Alt" };
  return m[code] ?? codeLabel(code).replace("Seta ", "");
}

function valid(x: unknown): x is Bindings {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  const codes = ACTIONS.map((a) => o[a]);
  if (!codes.every((c) => typeof c === "string" && c.length > 0 && c.length < 24)) return false;
  return new Set((codes as string[]).map((c) => (isShift(c) ? "Shift" : c))).size === ACTIONS.length && !(codes as string[]).some((c) => RESERVED.includes(c));
}

export function loadBindings(storage: Pick<Storage, "getItem"> | null = typeof localStorage !== "undefined" ? localStorage : null): Bindings {
  try {
    const raw = storage?.getItem(STORAGE);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Bindings>;
      let m = { ...DEFAULT_BINDINGS, ...p };
      // controles salvos antes do golpe rápido não têm `melee`: ele ganha a primeira tecla livre, sem desfazer o que o jogador remapeou
      if (!p.melee) { const usadas = new Set(Object.values(p)); m = { ...m, melee: ["KeyF", "KeyG", "KeyX", "KeyZ", "KeyV"].find((c) => !usadas.has(c)) ?? "KeyF" }; }
      if (valid(m)) return m;
    }
  } catch { /* dados corrompidos: volta ao padrão */ }
  return { ...DEFAULT_BINDINGS };
}
export function saveBindings(b: Bindings, storage: Pick<Storage, "setItem"> | null = typeof localStorage !== "undefined" ? localStorage : null) {
  try { storage?.setItem(STORAGE, JSON.stringify(b)); } catch { /* sem armazenamento */ }
}
export const isDefault = (b: Bindings) => ACTIONS.every((a) => b[a] === DEFAULT_BINDINGS[a]);
