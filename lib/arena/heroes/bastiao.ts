import type { HeroKit } from "../core/kit.ts";
import type { HeroDefinition } from "../core/types";
import { nullVisual, type VisualFactory } from "../render/visual.ts";

/** Bastião (inspirado em Capitão América). O comportamento de combate entra no Marco 2. */
export const BASTIAO: HeroDefinition = {
  id: "bastiao",
  nome: "Bastião",
  codinome: "Sentinela da Liberdade",
  funcao: "Tanque na linha de frente",
  cor: "#3b82ff",
  glb: "/models/arena/bastiao.glb",
  hp: 375,
  velocidade: 7.9,
  velocidadePct: 105,
  basico: { nome: "Socos e Escudo", dano: 38, texto: "Combo de socos e escudadas de médio-curto alcance." },
  danoIndice: 3,
  passiva: {
    nome: "Defesa Inabalável",
    texto: "Segurar a guarda reduz o dano frontal. Ativar a guarda nos primeiros 0,25 s antes de um golpe faz o Parry Perfeito: reflete projéteis ao atacante com uma onda de choque azul e branca.",
  },
  habilidades: [
    { key: "Q", nome: "Arremesso de Escudo", texto: "Lança o escudo girando, com rastro tricolor e mira magnética, ricocheteando em até 3 alvos. Em alvo no ar, derruba por 1,5 s.", recarga: 6, numeros: "65 de dano, ricocheteia em até 3 alvos" },
    { key: "E", nome: "Postura Defensiva", texto: "Ergue o escudo e cria uma barreira frontal. Nos primeiros 0,25 s vale como Parry Perfeito.", recarga: 7, numeros: "-65% de dano frontal" },
    { key: "SHIFT", nome: "Investida de Escudo", texto: "Avança com o escudo à frente, atropela e empurra o primeiro inimigo atingido.", recarga: 6, numeros: "50 de dano + empurrão forte" },
    { key: "V", nome: "Impacto Sísmico", texto: "Bate o escudo no chão e abre um cone frontal de energia que levanta os inimigos.", recarga: 8, numeros: "55 de dano + levanta inimigos" },
    { key: "R", nome: "Onda de Choque Vibranium", texto: "Salta e golpeia o solo com força máxima: anel de choque azul e branco de longo alcance.", recarga: 0, numeros: "150 de dano em cone largo + atordoa por 1,8 s" },
  ],
  dica: "Guarda no tempo certo vale mais que dano: o Parry Perfeito devolve o golpe e abre espaço.",
  contraJogo: {
    vantagem: "Tanque, parry e ricochete",
    desvantagem: "Não voa e o ataque básico tem alcance curto",
    regras: [
      "É o maior contra-jogo de quem atira de longe: o parry devolve o golpe e o escudo derruba voadores.",
      "O Arremesso de Escudo (Q) em alvo no ar interrompe o voo por 1,5 s.",
    ],
  },
  rig: {
    hips: "mixamorighips", spine: ["mixamorigspine", "mixamorigspine1", "mixamorigspine2"], head: "mixamorighead",
    upperArmL: "mixamorigleftarm", foreArmL: "mixamorigleftforearm", handL: "mixamoriglefthand",
    upperArmR: "mixamorigrightarm", foreArmR: "mixamorigrightforearm", handR: "mixamorigrighthand",
    thighL: "mixamorigleftupleg", calfL: "mixamorigleftleg", footL: "mixamorigleftfoot", toeL: "mixamoriglefttoebase",
    thighR: "mixamorigrightupleg", calfR: "mixamorigrightleg", footR: "mixamorigrightfoot", toeR: "mixamorigrighttoebase",
  },
  materiais: {
    cap_suit: { metalness: 0.0, roughness: 0.62, envMap: 0.7 },
    shield: { metalness: 0.9, roughness: 0.28, envMap: 1.3 },
  },
};

// ---- Marco 2: combate e visual. Os stubs abaixo são trocados pelo subagente do herói. ----
export const BASTIAO_KIT: HeroKit = { id: "bastiao", init() {}, update() {} };
export const createBastiaoVisual: VisualFactory = nullVisual;
