import type { AbilityKey, HeroId } from "./types";
import type { V } from "./math";

/** Contrato entre a simulação (SimWorld) e a lógica de cada herói. Só dados simples: roda igual no navegador e no `node --test`. */
export type Team = "a" | "b" | "solo";

export interface Status { until: number; value: number; /** Só para `tempHp`: quanto a vida bônus perde por segundo (0 = só expira pelo tempo). */ decay?: number }

export interface Combatant {
  id: string;
  team: Team;
  hero: HeroId | "dummy";
  pos: V; vel: V;
  /** Para onde o corpo olha (yaw 0 = -z). */
  yaw: number;
  radius: number; height: number;
  hp: number; maxHp: number; alive: boolean; grounded: boolean;
  /** Segundos que faltam para cada habilidade voltar. */
  cd: Record<AbilityKey, number>;
  /** Carga da Ultimate, 0 a 100. A R só dispara com 100. */
  ult: number;
  /** Efeitos temporários por nome ("slow", "root", "stun", "flightLock", "intangible", "dmgReduce"...). */
  status: Record<string, Status>;
  /** Multiplicador da gravidade (0 = voando). */
  gravityScale: number;
  /** Enquanto verdadeiro, a simulação não aplica andar/gravidade: o kit controla `vel`. */
  moveLock: boolean;
  /** Estado privado do kit do herói. */
  kit: Record<string, unknown>;
  ctrl: "player" | "bot" | "dummy" | "remote";
  /** Inimigos da Horda: classe própria (usam `hero: "dummy"` só para ficar fora de placar e retratos). */
  cls?: "scout" | "gunner" | "tank" | "leaper" | "sniper" | "tower" | "drone";
  /** Variante sombria de um herói (chefe da Horda): maior, com 3x de vida. */
  boss?: boolean;
  /** Versão sombria comum das ondas normais: herói corrompido, mais forte que um inimigo, mais fraco que o chefe. */
  elite?: boolean;
  /** Escala visual e de hitbox (chefe = 1,15). */
  scale?: number;
  /** Golpe rápido (F): recarga restante, golpe em andamento e quantos já saíram (alterna soco e chute no visual). */
  meleeCd?: number; melee?: import("./melee.ts").MeleeState; meleeN?: number; meleeFree?: number;
}

export interface Input {
  /** Direção desejada de andar, já no espaço do mundo (x,z), comprimento 0..1. */
  move: { x: number; z: number };
  /** Direção de mira (unitária, 3D). */
  aim: V;
  jump: boolean; jumpPressed: boolean;
  /** Dois toques rápidos no pulo no mesmo quadro. */
  doubleJump: boolean;
  lmb: boolean; lmbPressed: boolean;
  /** Tecla F apertada neste passo. */
  melee: boolean;
  /** Botão direito (defesa): segurado em `held.RMB`, clique em `pressed.RMB`. */
  pressed: Partial<Record<AbilityKey, boolean>>;
  held: Partial<Record<AbilityKey, boolean>>;
  /** Gesto pedido (vaga + 1; 0 = nenhum) e contador do pedido: o servidor só dispara quando o contador muda, então pacote repetido não repete o gesto. */
  emote?: number; emoteN?: number;
}

export const emptyInput = (): Input => ({
  move: { x: 0, z: 0 }, aim: { x: 0, y: 0, z: -1 }, jump: false, jumpPressed: false, doubleJump: false,
  lmb: false, lmbPressed: false, melee: false, pressed: {}, held: {},
});

export interface FxEvent { kind: string; t: number; owner: string; data: Record<string, unknown> }

export interface Projectile {
  id: number; owner: Combatant; tag: string;
  pos: V; vel: V; radius: number; life: number; gravity: number;
  /** Quem já foi atingido (projétil que atravessa não repete o alvo). */
  hit: Set<string>;
  /** Estado livre para o kit (homing, retorno...). */
  data: Record<string, unknown>;
  /** Retorna true se o projétil foi consumido. */
  onHit?(target: Combatant, p: Projectile, w: World): boolean;
  onExpire?(p: Projectile, w: World): void;
  /** Chamado todo passo antes de mover (mira, retorno ao dono...). */
  onUpdate?(p: Projectile, dt: number, w: World): void;
  dead: boolean;
}

export interface ProjectileSpec {
  owner: Combatant; tag: string; pos: V; vel: V; radius: number; life: number; gravity?: number;
  data?: Record<string, unknown>;
  onHit?: Projectile["onHit"]; onExpire?: Projectile["onExpire"]; onUpdate?: Projectile["onUpdate"];
}

export interface DamageOpts {
  /** Empurrão em m/s aplicado ao alvo. */
  knockback?: V;
  /** Ignora redução de dano (dano verdadeiro). */
  pierce?: boolean;
  /** Rótulo para testes e HUD ("basic", "Q", "chain"...). */
  tag?: string;
  /** De onde veio (para checar guarda frontal). Padrão: posição do atacante. */
  from?: V;
  /** Dano de projétil (o mundo preenche sozinho quando o golpe sai de um projétil); a Muralha do Capitão barra 90% disso e só 60% do resto. */
  ranged?: boolean;
}

export interface World {
  time: number; dt: number;
  combatants: Combatant[];
  projectiles: Projectile[];
  enemiesOf(c: Combatant): Combatant[];
  alliesOf(c: Combatant): Combatant[];
  /** Aplica dano; devolve o dano final depois das reduções. */
  damage(target: Combatant, amount: number, source: Combatant, opts?: DamageOpts): number;
  heal(target: Combatant, amount: number): void;
  applyStatus(target: Combatant, name: string, seconds: number, value?: number): void;
  hasStatus(c: Combatant, name: string): boolean;
  statusValue(c: Combatant, name: string, fallback?: number): number;
  clearStatus(c: Combatant, name: string): void;
  /** Alvos (vivos, inimigos do dono) dentro do círculo no plano XZ, com altura tolerada. */
  inCircle(owner: Combatant, center: V, radius: number): Combatant[];
  /** Alvos dentro de um cone horizontal. */
  inCone(owner: Combatant, origin: V, dir: V, range: number, halfAngle: number): Combatant[];
  /** Só nos mapas de malha (com limites): o chão livre e alcançável mais perto de (x,z), dentro do mundo. Nos outros mapas não existe. */
  standAt?(x: number, z: number): V;
  /** Alvos tocados por um segmento grosso (raio, feixe). */
  inCapsule(owner: Combatant, a: V, b: V, radius: number): Combatant[];
  rayEnd(a: V, b: V): { end: V; blocked: boolean };
  spawnProjectile(spec: ProjectileSpec): Projectile;
  /** Executa `fn` daqui a `seconds` (telegrafar antes de um impacto). */
  schedule(seconds: number, fn: (w: World) => void): void;
  /** Avisa a camada visual (anel, feixe, faísca...). */
  fx(kind: string, owner: Combatant, data?: Record<string, unknown>): void;
  rng(): number;
}

export interface HudInfo {
  /** Barras extras do herói (combustível, cargas, passiva). */
  resources: { label: string; value: number; max: number }[];
  /** Habilidades com cargas (ver charges.ts): a HUD mostra os pontos de carga perto da mira e no ícone. `t` = segundos até a próxima. */
  charges?: { key: AbilityKey; n: number; max: number; t: number }[];
}

export interface HeroKit {
  id: HeroId;
  /** Põe o estado inicial do herói em `self.kit`. */
  init(self: Combatant): void;
  /** Um passo de simulação a 60 Hz: lê o Input, dispara habilidades, mexe em `vel`/`status`/`cd`. */
  update(self: Combatant, input: Input, w: World): void;
  /**
   * Heróis cujo ícone vem de cargas (ver charges.ts) refazem `cd` a cada quadro a partir delas; por isso qualquer bônus que
   * encurte recarga (Treino, coleta, abate no Caos, Sobrecarga, fúria) tem de chegar às cargas, senão o ícone diz "pronto"
   * e a carga continua vazia. `cutCooldown` e `clearCooldowns` (kits.ts) chamam estes ganchos.
   */
  cutCd?(self: Combatant, key: AbilityKey, seconds: number): void;
  /** Enche as cargas e zera os intervalos (Treino sem recarga, recomeço). */
  refillCd?(self: Combatant): void;
  /** Reduz (ou reflete) um dano que vai entrar. Devolve o valor final. Não aplique dano aqui. */
  mitigate?(self: Combatant, amount: number, source: Combatant, w: World, opts: DamageOpts): number;
  /** Verdadeiro enquanto a defesa do botão direito está erguida: o dano que ela barra carrega a Ultimate. */
  guarding?(self: Combatant): boolean;
  /** Chamado quando este herói acerta alguém (para passivas que contam acertos). */
  onHit?(self: Combatant, target: Combatant, amount: number, w: World, opts: DamageOpts): void;
  /** Campo de visão desejado nesse instante (padrão 65°). */
  fov?(self: Combatant): number;
  hud?(self: Combatant): HudInfo;
}
