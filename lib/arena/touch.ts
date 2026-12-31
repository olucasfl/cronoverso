/**
 * Estado dos controles de toque. O componente TouchControls escreve aqui; o laço do jogo lê e
 * trata como um controle: movimento analógico, mira por arrasto e botões (mesmas ações do teclado).
 */
export interface TouchState {
  active: boolean;
  moveX: number; moveY: number;
  /** Arrasto de mira acumulado desde o último quadro (pixels); o jogo consome e zera. */
  lookDX: number; lookDY: number;
  fire: boolean; jump: boolean; /** Golpe rápido (F no teclado). */ melee: boolean; Q: boolean; E: boolean; SHIFT: boolean; V: boolean; R: boolean; RMB: boolean;
  /** Mira assistida: puxa a mira para o inimigo mais próximo do centro. */
  assist: boolean;
  /** Tiro automático: atira sozinho quando há inimigo na mira. */
  autoFire: boolean;
}

export const touch: TouchState = {
  active: false, moveX: 0, moveY: 0, lookDX: 0, lookDY: 0,
  fire: false, jump: false, melee: false, Q: false, E: false, SHIFT: false, V: false, R: false, RMB: false,
  assist: true, autoFire: true,
};

export function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  const force = (window as unknown as { __arenaTouch?: boolean }).__arenaTouch;
  if (force !== undefined) return force;
  return window.matchMedia("(pointer: coarse)").matches && navigator.maxTouchPoints > 0;
}

export function resetTouch() {
  touch.moveX = touch.moveY = touch.lookDX = touch.lookDY = 0;
  touch.fire = touch.jump = touch.melee = touch.Q = touch.E = touch.SHIFT = touch.V = touch.R = touch.RMB = false;
}

const KEY = "cronoverso.arena.toque";
export function loadTouchPrefs() {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<TouchState>; if (typeof o.assist === "boolean") touch.assist = o.assist; if (typeof o.autoFire === "boolean") touch.autoFire = o.autoFire; } catch { /* sem preferências salvas */ }
}
export function saveTouchPrefs() {
  try { localStorage.setItem(KEY, JSON.stringify({ assist: touch.assist, autoFire: touch.autoFire })); } catch { /* armazenamento indisponível */ }
}

/** Mira assistida: devolve o novo yaw/pitch puxado para o alvo (ou os mesmos valores). */
export function assistAim(
  yaw: number, pitch: number, eye: { x: number; y: number; z: number },
  foes: { x: number; y: number; z: number }[], strength: number, coneRad: number, range: number, onTargetRad = 0.1,
): { yaw: number; pitch: number; onTarget: boolean } {
  let best: { dy: number; dp: number; ang: number } | null = null;
  for (const f of foes) {
    const dx = f.x - eye.x, dy = f.y - eye.y, dz = f.z - eye.z, len = Math.hypot(dx, dy, dz);
    if (len < 0.5 || len > range) continue;
    const ty = Math.atan2(-dx, -dz), tp = Math.asin(dy / len);
    let dyaw = ty - yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    const dp = tp - pitch, ang = Math.hypot(dyaw, dp);
    if (ang < coneRad && (!best || ang < best.ang)) best = { dy: dyaw, dp, ang };
  }
  if (!best) return { yaw, pitch, onTarget: false };
  return { yaw: yaw + best.dy * strength, pitch: pitch + best.dp * strength, onTarget: best.ang < onTargetRad };
}
