// Tabela de slots de som da arena. `src: null` = gancho sem arquivo: existe, mas não toca nada.
import type { Tier, VoiceGroup } from "./mix.ts";

export interface SlotDef { src: string | null; tier: Tier; group?: VoiceGroup; loop?: boolean; vol?: number }
const f = (p: string) => `/audio/${p}.mp3`;

export const SLOTS: Record<string, SlotDef> = {
  "shared/footstep_1": { src: f("shared/footstep_1"), tier: 3, group: "step", vol: 0.9 },
  "shared/footstep_2": { src: f("shared/footstep_2"), tier: 3, group: "step", vol: 0.9 },
  "shared/footstep_3": { src: f("shared/footstep_3"), tier: 3, group: "step", vol: 0.9 },
  "shared/footstep_4": { src: f("shared/footstep_4"), tier: 3, group: "step", vol: 0.9 },
  "shared/footstep_5": { src: f("shared/footstep_5"), tier: 3, group: "step", vol: 0.9 },
  "shared/hit_crit": { src: f("shared/hit_crit"), tier: 1 },
  "armadura/repulsor_fire": { src: f("armadura/repulsor_fire"), tier: 2, group: "shot", vol: 0.8 },
  "armadura/pulse_blast": { src: f("armadura/pulse_blast"), tier: 1 },
  "armadura/unibeam_ult": { src: f("armadura/unibeam_ult"), tier: 1 },
  "armadura/thruster_loop": { src: f("armadura/thruster_loop"), tier: 2, loop: true, vol: 0.55 },
  "tecelao/web_shot": { src: f("tecelao/web_shot"), tier: 2, group: "shot" },
  "tecelao/acrobatic_whoosh": { src: f("tecelao/acrobatic_whoosh"), tier: 2, vol: 0.8 },
  "tecelao/web_swing": { src: f("tecelao/web_swing"), tier: 2 },
  "bastiao/shield_bash": { src: f("bastiao/shield_bash"), tier: 2 },
  "bastiao/shield_throw": { src: f("bastiao/shield_throw"), tier: 2 },
  "bastiao/shield_ricochet": { src: f("bastiao/shield_ricochet"), tier: 2 },
  "bastiao/shield_block": { src: f("bastiao/shield_block"), tier: 2 },
  "bastiao/shield_block_heavy": { src: f("bastiao/shield_block_heavy"), tier: 1 },
  "estrondo/mjolnir_swing": { src: f("estrondo/mjolnir_swing"), tier: 2 },
  "shared/melee_swing": { src: f("shared/melee_swing"), tier: 2, vol: 0.5 }, "shared/melee_hit": { src: f("shared/melee_hit"), tier: 1, vol: 0.85 }, "bastiao/melee_hit": { src: f("bastiao/melee_hit"), tier: 1, vol: 0.9 },
  "armadura/pierce_shot": { src: f("armadura/pierce_shot"), tier: 1, vol: 0.8 }, "armadura/lock_on": { src: f("armadura/lock_on"), tier: 2, vol: 0.5 }, "armadura/shield_pulse": { src: f("armadura/shield_pulse"), tier: 2, vol: 0.8 },
  "armadura/crash_land": { src: f("armadura/crash_land"), tier: 1, vol: 1 }, "armadura/missile_salvo": { src: f("armadura/missile_salvo"), tier: 2, vol: 0.7 }, "armadura/missile_boom": { src: f("armadura/missile_boom"), tier: 3, vol: 0.5 },
  "bastiao/quake_slam": { src: f("bastiao/quake_slam"), tier: 1, vol: 1 }, "bastiao/discharge": { src: f("bastiao/discharge"), tier: 1, vol: 0.9 },
  "estrondo/mjolnir_basic": { src: f("estrondo/mjolnir_basic"), tier: 2, vol: 0.55 },
  "estrondo/bolt_zap": { src: f("estrondo/bolt_zap"), tier: 2, vol: 0.32 },
  "estrondo/mjolnir_hit": { src: f("estrondo/mjolnir_hit"), tier: 2, vol: 0.5 },
  "estrondo/lightning_call": { src: f("estrondo/lightning_call"), tier: 1 },
  "estrondo/thunder_slam": { src: f("estrondo/thunder_slam"), tier: 1 },
  // ---- Optimus Prime (tools/audio/optimus.py): robô pesado, machado, canhão de íons e o caminhão ----
  "optimus/step_1": { src: f("optimus/step_1"), tier: 3, group: "step", vol: 0.8 }, "optimus/step_2": { src: f("optimus/step_2"), tier: 3, group: "step", vol: 0.8 },
  "optimus/step_3": { src: f("optimus/step_3"), tier: 3, group: "step", vol: 0.8 }, "optimus/step_4": { src: f("optimus/step_4"), tier: 3, group: "step", vol: 0.8 },
  "optimus/ion_shot": { src: f("optimus/ion_shot"), tier: 2, group: "shot", vol: 0.7 },
  "optimus/cannon": { src: f("optimus/cannon"), tier: 1, vol: 0.95 },
  "optimus/axe_swing": { src: f("optimus/axe_swing"), tier: 2, vol: 0.75 },
  "optimus/axe_hit": { src: f("optimus/axe_hit"), tier: 2, vol: 0.85 },
  "optimus/slam": { src: f("optimus/slam"), tier: 1, vol: 1 },
  "optimus/weapon_switch": { src: f("optimus/weapon_switch"), tier: 2, vol: 0.6 },
  "optimus/dodge": { src: f("optimus/dodge"), tier: 2, vol: 0.7 },
  "optimus/truck_start": { src: f("optimus/truck_start"), tier: 2, vol: 0.85 },
  "optimus/ram_rev": { src: f("optimus/ram_rev"), tier: 2, vol: 0.6 },
  "optimus/ram_hit": { src: f("optimus/ram_hit"), tier: 2, vol: 0.9 },
  "optimus/transform_back": { src: f("optimus/transform_back"), tier: 2, vol: 0.8 },
  "optimus/transform_ult": { src: f("optimus/transform_ult"), tier: 1, vol: 0.9 },
  "optimus/truck_loop": { src: f("optimus/truck_loop"), tier: 2, loop: true, vol: 0.5 },
  // ---- Fase 2: interface e movimento (Kenney, CC0). Volumes relativos: a interface fica discreta; o pouso e o golpe comum, presentes sem cobrir os tiros ----
  "ui/hover": { src: f("ui/hover"), tier: 2, vol: 0.35 }, "ui/click": { src: f("ui/click"), tier: 2, vol: 0.6 }, "ui/hero_select": { src: f("ui/hero_select"), tier: 2, vol: 0.7 },
  "ui/countdown": { src: f("ui/countdown"), tier: 1, vol: 0.7 },
  "shared/jump": { src: f("shared/jump"), tier: 3, vol: 0.45 }, "shared/land": { src: f("shared/land"), tier: 3, vol: 0.7 }, "shared/hit_normal": { src: f("shared/hit_normal"), tier: 2, vol: 0.6 },
  // ui/victory e ui/defeat continuam sem arquivo: quem faz esse papel é a trilha em music/victory|defeat.
  "ui/victory": { src: null, tier: 1 }, "ui/defeat": { src: null, tier: 1 },
  // Dentro da partida não há música (clareza dos efeitos e passos): `music/combat` fica propositalmente sem arquivo.
  "music/combat": { src: null, tier: 2, loop: true },
  // ---- Fase 2: trilhas oficiais (só lobby/seleção e tela final) ----
  "music/lobby": { src: f("music/lobby_theme"), tier: 2, loop: true },
  "music/victory": { src: f("music/victory"), tier: 2 },
  "music/defeat": { src: f("music/defeat"), tier: 2 },
};
export const PHASE2_SLOTS = Object.keys(SLOTS).filter((k) => SLOTS[k].src === null);

export interface EventSound { slot: string; /** só vale para o jogador/ameaça próxima: força P1 */ p1?: boolean; /** habilidade (não tiro comum) */ ability?: boolean }
/** Evento da simulação → som(ns). Só os mapeados na Fase 1; o resto fica sem som novo. */
export function soundsForEvent(hero: string, kind: string, data: Record<string, unknown>): EventSound[] {
  if (kind === "meleeSwing") return [{ slot: "shared/melee_swing" }];
  if (kind === "meleeHit") return [{ slot: hero === "bastiao" ? "bastiao/melee_hit" : "shared/melee_hit", p1: true }];
  switch (hero) {
    case "armadura":
      if (kind === "shot") return [data.tag === "pierce" ? { slot: "armadura/pierce_shot", ability: true, p1: true } : data.tag === "Q" ? { slot: "armadura/pulse_blast", ability: true } : { slot: "armadura/repulsor_fire" }];
      if (kind === "pulse") return [{ slot: "armadura/pulse_blast", ability: true }];
      if (kind === "lockOn") return [{ slot: "armadura/lock_on", p1: true }];
      if (kind === "shieldPulse") return [{ slot: "armadura/shield_pulse" }];
      if (kind === "crash") return [{ slot: "armadura/crash_land", ability: true, p1: true }];
      if (kind === "salvo") return [{ slot: "armadura/missile_salvo", ability: true }];
      if (kind === "boom") return [{ slot: "armadura/missile_boom" }];
      if (kind === "beamStart") return [{ slot: "armadura/unibeam_ult", p1: true, ability: true }];
      return [];
    case "tecelao":
      if (kind === "webshot") return [{ slot: "tecelao/web_shot" }];
      if (kind === "zip") return [{ slot: "tecelao/web_swing", ability: true }];
      if (kind === "swingJump") return [{ slot: "tecelao/acrobatic_whoosh", ability: true }];
      if (kind === "webPop") return [{ slot: "shared/melee_hit", p1: true }];
      if (kind === "flip" || kind === "wallJump" || kind === "dodge") return [{ slot: "tecelao/acrobatic_whoosh" }];
      return [];
    case "bastiao":
      if (kind === "bastiao_throw") return [{ slot: "bastiao/shield_throw", ability: true }];
      if (kind === "bastiao_bounce") return [{ slot: "bastiao/shield_ricochet" }];
      if (kind === "bastiao_block") return [{ slot: "bastiao/shield_block" }];
      if (kind === "bastiao_parry") return [{ slot: "bastiao/shield_block_heavy", p1: true }];
      if (kind === "bastiao_dashhit" || kind === "bastiao_swing_hit") return [{ slot: "bastiao/shield_bash" }];
      if (kind === "bastiao_slam") return [{ slot: "bastiao/quake_slam", ability: true, p1: true }];
      if (kind === "bastiao_discharge") return [{ slot: "bastiao/discharge", ability: true, p1: true }];
      if (kind === "bastiao_crack") return [{ slot: "bastiao/shield_block_heavy" }];
      if (kind === "bastiao_shatter") return [{ slot: "bastiao/quake_slam", ability: true, p1: true }];
      if (kind === "bastiao_ult_start") return [{ slot: "bastiao/shield_throw", ability: true, p1: true }];
      if (kind === "bastiao_eternal") return [{ slot: "bastiao/discharge", ability: true, p1: true }];
      if (kind === "bastiao_ult_hit") return [{ slot: "bastiao/shield_block_heavy", ability: true }];
      return [];
    case "estrondo":
      if (kind === "swing") return [{ slot: "estrondo/mjolnir_basic" }];
      if (kind === "hammerThrow") return [{ slot: "estrondo/mjolnir_swing", ability: true }];
      if (kind === "swingHit") return [{ slot: "estrondo/mjolnir_hit" }];
      if (kind === "thunder") return [{ slot: "estrondo/lightning_call", ability: true }];
      if (kind === "boltShot") return [{ slot: "estrondo/bolt_zap" }]; // tiro básico: curto e baixo, sem trovão
      if (kind === "ultCast") return [{ slot: "estrondo/lightning_call", p1: true, ability: true }];
      if (kind === "ultImpact") return [{ slot: "estrondo/thunder_slam", p1: true, ability: true }];
      if (kind === "detonate") return [{ slot: "estrondo/lightning_call", ability: true }];
      if (kind === "barrierWave") return [{ slot: "estrondo/mjolnir_swing", ability: true }];
      if (kind === "hammerTurn" && data?.recalled) return [{ slot: "estrondo/mjolnir_swing", ability: true }];
      return [];
    case "optimus":
      if (kind === "optimus_shot") return [{ slot: "optimus/ion_shot" }];
      if (kind === "optimus_cannon") return [{ slot: "optimus/cannon", ability: true, p1: true }];
      if (kind === "optimus_swing") return [{ slot: "optimus/axe_swing" }];
      if (kind === "optimus_axe_hit") return [{ slot: "optimus/axe_hit", p1: true }];
      if (kind === "optimus_switch") return [{ slot: "optimus/weapon_switch" }];
      if (kind === "optimus_dodge") return [{ slot: "optimus/dodge" }];
      if (kind === "optimus_slam") return [{ slot: "optimus/slam", ability: true, p1: true }];
      if (kind === "optimus_ram") return [{ slot: "optimus/truck_start", ability: true, p1: true }, { slot: "optimus/ram_rev", ability: true }];
      if (kind === "optimus_ram_hit") return [{ slot: "optimus/ram_hit", p1: true }];
      if (kind === "optimus_untransform") return [{ slot: "optimus/transform_back", ability: true }];
      if (kind === "optimus_ult") return [{ slot: "optimus/transform_ult", ability: true, p1: true }];
      return [];
    default: return [];
  }
}
