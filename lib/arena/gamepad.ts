/** Leitura do controle (layout "standard"): sticks, gatilhos e botões viram o mesmo estado do teclado/mouse. */
export interface PadState {
  connected: boolean;
  moveX: number; moveY: number; lookX: number; lookY: number;
  fire: boolean; jump: boolean; pause: boolean;
  Q: boolean; E: boolean; SHIFT: boolean; V: boolean; R: boolean; RMB: boolean;
}

export const EMPTY_PAD: PadState = { connected: false, moveX: 0, moveY: 0, lookX: 0, lookY: 0, fire: false, jump: false, pause: false, Q: false, E: false, SHIFT: false, V: false, R: false, RMB: false };

export function deadzone(x: number, dz = 0.16) {
  const a = Math.abs(x);
  if (a < dz) return 0;
  return Math.sign(x) * ((a - dz) / (1 - dz));
}

export function readPad(): PadState {
  if (typeof navigator === "undefined" || !navigator.getGamepads) return EMPTY_PAD;
  const gp = [...navigator.getGamepads()].find((g) => g && g.connected && g.mapping === "standard"); // mouse, headset e dispositivos virtuais também se anunciam como controle e deixam um eixo preso, girando a câmera
  if (!gp) return EMPTY_PAD;
  const b = (i: number) => !!gp.buttons[i]?.pressed;
  const trig = (i: number) => (gp.buttons[i]?.value ?? 0) > 0.4;
  return {
    connected: true,
    moveX: deadzone(gp.axes[0] ?? 0), moveY: deadzone(gp.axes[1] ?? 0),
    lookX: deadzone(gp.axes[2] ?? 0, 0.2), lookY: deadzone(gp.axes[3] ?? 0, 0.2),
    fire: trig(7) || b(7), jump: b(0), pause: b(9),
    Q: b(2), E: b(1), SHIFT: b(4) || b(10), V: b(3), R: b(5), RMB: trig(6),
  };
}
