import { actionsFor, type Bindings } from "./core/keybinds";
import type { AbilityKey } from "./core/types";

/**
 * Estado de entrada do jogador local: ângulos da mira, teclas e botões seguros, e o que foi "apertado neste quadro"
 * (habilidades, pulo, clique), que o laço consome ao montar o `Input` da simulação. Teclado, mouse, toque e controle
 * escrevem aqui; ninguém mais mexe nesses campos.
 */
export class InputManager {
  yaw = Math.PI; pitch = -0.12;
  readonly down = new Set<string>();
  readonly pressedQ: Partial<Record<AbilityKey, boolean>> = {};
  /** Gesto pedido (vaga + 1) e contador do pedido; vão na entrada para o anfitrião disparar o evento. */
  emote = 0; emoteN = 0;
  lmbDown = false; rmbDown = false; lmbPressed = false; meleePressed = false; jumpPressed = false; doubleJump = false; lastJump = -9;
  padPrev = { jump: false, fire: false, pause: false, Q: false, E: false, SHIFT: false, V: false, R: false, RMB: false };

  constructor(private binds: () => Bindings, private isPaused: () => boolean) {}

  /** Roteia uma tecla ou botão do mouse pelas ações que o jogador configurou. Devolve true se alguma ação usa o código. */
  route(code: string, d: boolean): boolean {
    const acts = actionsFor(this.binds(), code), paused = this.isPaused();
    for (const a of acts) {
      if (a === "jump") { if (d && !paused) { this.jumpPressed = true; const n = performance.now(); if (n - this.lastJump < 280) this.doubleJump = true; this.lastJump = n; } }
      else if (a === "lmb") { if (d) { if (!paused) { this.lmbDown = true; this.lmbPressed = true; } } else this.lmbDown = false; }
      else if (a === "melee") { if (d && !paused) this.meleePressed = true; }
      else if (a === "rmb") { if (d) { if (!paused) { this.rmbDown = true; this.pressedQ.RMB = true; } } else this.rmbDown = false; }
      else if (a === "Q" || a === "E" || a === "SHIFT" || a === "V" || a === "R") { if (d && !paused) this.pressedQ[a] = true; }
    }
    return acts.length > 0;
  }
}
