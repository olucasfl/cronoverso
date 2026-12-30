import type * as THREE from "three";
import type { Combatant, FxEvent, World } from "../core/kit";
import type { HeroInstance } from "./AssetPipeline";
import type { PoseSpec } from "./Rig";

/** Pose pedida pelo herói a cada quadro. Direções no espaço do personagem (+x esquerda, +y cima, +z frente). */
export type VisualPose = PoseSpec & {
  /** Inclinação do corpo para a frente (rad, positivo = nariz para baixo), usada no voo. */
  pitch?: number;
  /** Rolagem lateral do corpo (rad). */
  roll?: number;
  /** Giro extra em Y (rad), ex.: mortal e rodopios. */
  spin?: number;
  /** Mortal para a frente (rad acumulados, aplicado em torno do centro do corpo). */
  flip?: number;
  /** Peso (0 a 1) dos braços procedurais por cima da animação: >0 força a pose dos braços, ex.: a guarda do escudo. */
  arms?: number;
};

export interface VisualCtx {
  inst: HeroInstance;
  /** Grupo na raiz da cena, em coordenadas do mundo: ponha aqui feixes, anéis, trilhas, relâmpagos. */
  fxRoot: THREE.Group;
  camera: THREE.PerspectiveCamera;
  world: World;
  /** Textura de ruído pronta (64x64, RepeatWrapping) para shaders. */
  noise: THREE.Texture;
}

/** Camada visual de um herói: roda no navegador, a cada quadro, lendo o estado da simulação. */
export interface HeroVisual {
  /** Pose do corpo. Devolva null para usar a pose padrão de andar/parar. */
  pose?(self: Combatant, t: number, dt: number): VisualPose | null;
  /** Atualiza efeitos. `events` são os FxEvents novos desde o quadro anterior. Sem alocar objetos a cada quadro: use pools. */
  update(self: Combatant, events: FxEvent[], dt: number, t: number): void;
  dispose(): void;
}

export type VisualFactory = (ctx: VisualCtx) => HeroVisual;

export const nullVisual: VisualFactory = () => ({ update() {}, dispose() {} });
