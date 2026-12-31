// Lista dos clipes do Colosso: de onde vem cada um (Hulk 2003 por nome, sem o prefixo `hlk_`; ou arquivo do Mixamo) e como entra no clips.json.
//   clip/mixamo + t0/t1 (s; t0:"crouch" = a partir do ponto mais baixo do quadril) | loop | medeVelocidade (mede m/s pelo deslocamento do quadril)
//   hyMax/hyMin = limites da altura do quadril (m): nos saltos só o agachar fica, o arco de altura é da simulação.
export const MIXAMO = {};
const J = (clip, extra = {}) => ({ clip, ...extra });
const M = (mixamo, extra = {}) => ({ mixamo, ...extra });
export const CLIPES = [
  // ---- parada e deslocamento ----
  { nome: "combat_idle", de: [J("amb_a")], loop: true },
  { nome: "lobby_idle", de: [M("MutantIdle2.fbx")], loop: true },
  { nome: "mv_walk_f", de: [J("loco_grap_hmn_walk_n")], loop: true, medeVelocidade: true },
  { nome: "mv_walk_b", de: [J("loco_grap_hmn_walk_s")], loop: true, medeVelocidade: true },
  { nome: "mv_walk_l", de: [J("loco_grap_hmn_walk_w")], loop: true, medeVelocidade: true },
  { nome: "mv_walk_r", de: [J("loco_grap_hmn_walk_e")], loop: true, medeVelocidade: true },
  { nome: "mv_run_f", de: [J("loco_run_n")], loop: true, medeVelocidade: true },
  { nome: "mv_run_b", de: [J("loco_walk_s")], loop: true, medeVelocidade: true },
  { nome: "mv_run_l", de: [J("loco_tgt_walk_w")], loop: true, medeVelocidade: true },
  { nome: "mv_run_r", de: [J("loco_tgt_walk_e")], loop: true, medeVelocidade: true },
  { nome: "mv_sprint_f", de: [J("loco_run_n")], loop: true, medeVelocidade: true },
  // ---- ar ----
  { nome: "jump_stand", de: [J("loco_jump_launch", { t0: "crouch" }), J("loco_jump_air")], hyMax: 0.04, hyMin: -0.4 },
  { nome: "jump_run", de: [J("loco_run_n_jump_launch", { t0: "crouch" }), J("loco_run_n_jump_air")], hyMax: 0.04, hyMin: -0.4 },
  { nome: "fall", de: [J("loco_jump_air")], loop: true, hyMax: 0.04, hyMin: -0.1 },
  { nome: "land", de: [J("loco_jump_land")], hyMax: 0.04, hyMin: -0.45 },
  { nome: "land_hard", de: [M("Jumping_Down.fbx", { t0: 1.45, t1: 2.63 })] },
  // ---- golpes ----
  { nome: "atk0", de: [J("pnch_jab_r")] },
  { nome: "atk1", de: [J("pnch_gut_l")] },
  { nome: "atk2", de: [J("pnch_2hnd_upper")] },
  { nome: "atk3", de: [J("pnch_overhead_smash")] },
  { nome: "fury0", de: [M("Fist_Fight_A.fbx", { t0: 0.4, t1: 1.0 })] },
  { nome: "fury1", de: [M("Fist_Fight_A.fbx", { t0: 1.0, t1: 1.55 })] },
  { nome: "fury2", de: [M("Fist_Fight_A.fbx", { t0: 1.8, t1: 2.5 })] },
  { nome: "fury3", de: [M("Fist_Fight_A.fbx", { t0: 2.45, t1: 3.15 })] },
  { nome: "charge", de: [J("loco_run_shoulder_charge")] },
  { nome: "clap", de: [J("pnch_2hnd_raise"), J("pnch_sonic_clap")] },
  { nome: "grab", de: [J("grap_hmn_gv")] },
  { nome: "throw", de: [J("grap_hmn_throw_n_gv")] },
  { nome: "slam_grab", de: [J("grap_hmn_gamma_slam_gv")] },
  { nome: "roar", de: [J("amb_rage_2")] },
  { nome: "smash_air", de: [J("pnch_air_spike")], hyMax: 0.04, hyMin: -0.45 },
  { nome: "smash_land", de: [J("pnch_jump_g_crusher_land")] },
  { nome: "victory", de: [M("Flexing.fbx")] },
  // ---- reações ----
  { nome: "hit_react", de: [J("gethit_stnd_n")] },
  { nome: "hit_react_big", de: [J("gethit_knckdwn_n")] },
  { nome: "death", de: [J("gethit_knckdwn_n"), J("gethit_amb_grnd_n")] },
];
