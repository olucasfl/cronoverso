/** Contratos da Arena de Heróis. Sem dependência de three nem de React: a simulação roda em Node. */

export type HeroId = "armadura" | "tecelao" | "bastiao" | "estrondo" | "colosso" | "optimus";
export type AbilityKey = "Q" | "E" | "SHIFT" | "V" | "R" | "RMB";
export type GameModeId = "treino" | "duelo" | "arena2v2" | "dominacao" | "caos" | "horda";
export type Difficulty = "facil" | "medio" | "dificil";
export type ArenaMapId = "bifrost" | "heliporto" | "neon" | "santuario" | "simulacao";
export type ScreenState = "LOADING" | "LOBBY" | "HERO_SELECT" | "IN_MATCH" | "PAUSED" | "MATCH_SUMMARY";

export type StatusKind = "slow" | "stun" | "webbed" | "shield" | "boost" | "invuln" | "charged";

export interface StatusEffect {
  kind: StatusKind;
  /** Segundos restantes. */
  left: number;
  /** Intensidade: 0.6 = 60% de lentidão, por exemplo. */
  power: number;
  source?: number;
}

export interface DamageEvent {
  from: number;
  to: number;
  amount: number;
  /** Quem causou: habilidade ou ataque básico. */
  ability: AbilityKey | "melee";
  crit: boolean;
  blocked: number;
  at: number;
}

export interface CombatState {
  id: number;
  hero: HeroId;
  team: number;
  hp: number;
  maxHp: number;
  ult: number;
  /** Recarga restante de cada habilidade, em segundos. */
  cooldown: Record<Exclude<AbilityKey, "R">, number>;
  status: StatusEffect[];
  alive: boolean;
  respawn: number;
}

/** Padrões para achar os ossos de cada rig (nome normalizado: minúsculo, só letras e números). */
export interface RigMap {
  hips: string;
  spine: string[];
  head: string;
  upperArmL: string; foreArmL: string; handL: string;
  upperArmR: string; foreArmR: string; handR: string;
  thighL: string; calfL: string; footL: string; toeL: string;
  thighR: string; calfR: string; footR: string; toeR: string;
}

export interface AbilityInfo {
  key: AbilityKey;
  nome: string;
  texto: string;
  /** Recarga em segundos; a Ultimate usa a carga (0 = só pela barra). */
  recarga: number;
  /** Resumo dos números da tabela de balanceamento, para o lobby. */
  numeros: string;
}

export interface HeroDefinition {
  id: HeroId;
  nome: string;
  codinome: string;
  funcao: string;
  cor: string;
  glb: string;
  /** Vida máxima (HP) da tabela de balanceamento. */
  hp: number;
  /** Velocidade base em m/s e em % da Armadura (referência = 100%). */
  velocidade: number;
  velocidadePct: number;
  /** Ataque básico (botão esquerdo do mouse). */
  basico: { nome: string; dano: number; texto: string };
  /** Só corpo a corpo (Hulk, Capitão): alcance do ataque básico em metros. No celular o botão vira "Bater" e o golpe automático só dispara quando o inimigo está ao alcance; sem este campo o herói atira de longe. */
  alcanceCorpo?: number;
  /** Índice de dano de 1 a 5, só para a barra do lobby. */
  danoIndice: number;
  passiva: { nome: string; texto: string };
  habilidades: AbilityInfo[];
  dica: string;
  /** Vantagem, desvantagem e as travas anti-apelação (tabela de contra-jogo). */
  contraJogo: { vantagem: string; desvantagem: string; regras: string[] };
  rig: RigMap;
  /** Ajustes visuais por material (nome do material no GLB). */
  materiais: Record<string, { metalness?: number; roughness?: number; emissive?: string; emissiveIntensity?: number; envMap?: number; boost?: number;
    /** Relevo procedural (trama de tecido, malha hexagonal, escovado radial) e sua força. */
    trama?: "weave" | "hex" | "brushed" | "cloth"; tramaForca?: number;
    /** Verniz (vira MeshPhysicalMaterial). */
    clearcoat?: number; clearcoatRoughness?: number;
    /** Acabamentos por zona de cor do atlas: o primeiro que casar vale (ver `render/pbr.ts`). */
    /** Só os texels do atlas que casam com este teste brilham (emissão limpa em vez do corpo todo). */
    emissivaQuando?: (h: number, s: number, v: number) => boolean;
    zonas?: { quando: (h: number, s: number, v: number) => boolean; metalness: number; roughness: number; cor?: string }[];
  }>;
}

export interface GameModeInfo {
  id: GameModeId;
  nome: string;
  resumo: string;
  jogadores: string;
}

export interface DifficultyInfo {
  id: Difficulty;
  nome: string;
  resumo: string;
}
