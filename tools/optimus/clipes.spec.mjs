// Clipes do Optimus Prime: de qual clipe do Eternal War (nome original, minúsculo) sai cada um e como entra no clips.json.
//   de: [{ clip, t0, t1 (s), estica (>1 = mais lento), inverte, gira (graus da pelve; + = para a esquerda), ponte (quadros de ligação) }]
//   loop | suavizar (σ em quadros) | hyMax/hyMin (limites da altura do quadril, m: nos saltos só o agachar fica) | hyFlat
//   medeVelocidade: true (mede o próprio clipe) ou o nome de outro clipe; fator multiplica a medida (passada mais larga = pés deslizam menos no chão rápido)
// Os clipes do Eternal War andam no lugar e têm os ossos do canhão e do machado soltos do corpo (o GLB já os prende ao pulso).
/** Altura do quadril do Optimus 2007 em jogo (m): 0,89 do modelo x 1,08 da escala do herói. Define o comprimento da passada. */
export const QUADRIL_HEROI = 0.96;
const J = (clip, extra = {}) => ({ clip, ...extra });
export const CLIPES = [
  // ---- parada ----
  { nome: "combat_idle", de: [J("bidle01")], loop: true, suavizar: 1.5 },
  { nome: "lobby_idle", de: [J("idle01")], loop: true, suavizar: 1.5 },
  { nome: "lobby_idle_b", de: [J("idle02")], loop: true, suavizar: 1.5 },
  // ---- deslocamento: frente do Eternal War; trás = andar invertido; lados = pelve girada com o tronco de frente ----
  { nome: "mv_walk_f", de: [J("walk01")], loop: true, medeVelocidade: true, fator: 2.5 },
  { nome: "mv_walk_b", de: [J("walk01", { inverte: true })], loop: true, medeVelocidade: "walk01", fator: 2.5 },
  { nome: "mv_walk_l", de: [J("walk01", { gira: 90 })], loop: true, medeVelocidade: "walk01", fator: 2.5 },
  { nome: "mv_walk_r", de: [J("walk01", { gira: -90 })], loop: true, medeVelocidade: "walk01", fator: 2.5 },
  { nome: "mv_run_f", de: [J("brun01")], loop: true, medeVelocidade: true, fator: 3.2 },
  { nome: "mv_run_b", de: [J("walk01", { inverte: true })], loop: true, medeVelocidade: "brun01", fator: 3.2 },
  { nome: "mv_run_l", de: [J("brun01", { gira: 80 })], loop: true, medeVelocidade: true, fator: 3.2 },
  { nome: "mv_run_r", de: [J("brun01", { gira: -80 })], loop: true, medeVelocidade: true, fator: 3.2 },
  { nome: "mv_sprint_f", de: [J("run02")], loop: true, medeVelocidade: "brun01", fator: 4.3 },
  // ---- ar ----
  { nome: "jump_stand", de: [J("float01")], hyMax: 0.04, hyMin: -0.4 },
  { nome: "jump_run", de: [J("float01")], hyMax: 0.04, hyMin: -0.4 },
  { nome: "fall", de: [J("float02")], loop: true, hyFlat: 0 },
  { nome: "land", de: [J("float01", { t0: 0, t1: 0.16 })], hyMax: 0.04, hyMin: -0.3 },
  { nome: "land_hard", de: [J("rolling", { t0: 0.35, t1: 0.95 })] },
  { nome: "dodge", de: [J("rolling")] },
  { nome: "dodge_back", de: [J("back01")], hyMax: 0.04, hyMin: -0.4 },
  // ---- tiro (canhão) ----
  { nome: "atk_gun", de: [J("attack01")] },
  { nome: "atk_gun_b", de: [J("attack02")] },
  { nome: "cannon", de: [J("skill02")] },
  // ---- machado ----
  { nome: "atk_axe0", de: [J("skill01", { t0: 0.15, t1: 1.35 })] },
  { nome: "atk_axe1", de: [J("skill01a", { t0: 0.0, t1: 0.8 })] },
  { nome: "atk_axe2", de: [J("skill01", { t0: 1.3, t1: 2.5 })] },
  // ---- reações e cenas ----
  { nome: "hit_react", de: [J("gethit01")] },
  { nome: "hit_react_big", de: [J("gethit02")] },
  { nome: "death", de: [J("dead01")] },
  { nome: "victory", de: [J("win01")] },
  { nome: "intro", de: [J("show01")] },
  { nome: "stun", de: [J("stun01")], loop: true, suavizar: 1.5 },
  { nome: "getup", de: [J("getup01")] },
  { nome: "reborn", de: [J("reborn01")] },
];
