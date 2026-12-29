import type { HeroKit } from "../core/kit.ts";
import type { HeroDefinition } from "../core/types";
import { nullVisual, type VisualFactory } from "../render/visual.ts";

/** Armadura (inspirado em Homem de Ferro). O comportamento de combate entra no Marco 2. */
export const ARMADURA: HeroDefinition = {
  id: "armadura",
  nome: "Armadura",
  codinome: "Tecnologia de Combate",
  funcao: "Atirador aéreo",
  cor: "#e5b654",
  glb: "/models/arena/armadura.glb",
  hp: 250,
  velocidade: 7.5,
  velocidadePct: 100,
  basico: { nome: "Tiros Repulsores", dano: 28, texto: "Disparos de plasma de longo alcance." },
  danoIndice: 4,
  passiva: {
    nome: "Propulsão Tática",
    texto: "Toque duplo no pulo, no ar, faz um air-dash com rastro de plasma. No ar os poderes recarregam 35% mais rápido. Cada habilidade que acerta acumula Sobrecarga do Reator: +8% de dano por carga, até 3.",
  },
  habilidades: [
    { key: "Q", nome: "Rajada Repulsora", texto: "Disparo rápido de plasma ciano das palmas, com faíscas no impacto.", recarga: 5, numeros: "55 de dano" },
    { key: "E", nome: "Escudo de Energia", texto: "Cúpula holográfica hexagonal ao redor do corpo: reduz 50% do dano por 3 s.", recarga: 9, numeros: "-50% de dano por 3 s" },
    { key: "SHIFT", nome: "Voo Supersônico", texto: "Arrancada aérea livre em alta velocidade, com trilhas nos propulsores. Combustível de 4,0 s; recarrega ao tocar o chão.", recarga: 6, numeros: "45 de energia" },
    { key: "V", nome: "Salva de Micro-Mísseis", texto: "Quatro mini-mísseis teleguiados dos ombros, com explosão em área.", recarga: 8, numeros: "4 x 22 de dano" },
    { key: "R", nome: "Unibeam Máximo", texto: "Carrega o reator por 0,7 s e dispara um feixe contínuo e largo que atravessa a arena.", recarga: 0, numeros: "180 de dano contínuo" },
  ],
  dica: "Fique no ar: é lá que seus poderes voltam mais rápido e o Unibeam fica mais difícil de ser interrompido.",
  contraJogo: {
    vantagem: "Voo e alcance",
    desvantagem: "Alvo exposto, sem cobertura, com combustível limitado",
    regras: [
      "O voo (Shift) tem barra de combustível de 4,0 s e entra em recarga ao tocar o chão.",
      "Derrubada aérea: levar o Arremesso de Escudo do Bastião ou o Disparo de Teia do Tecelão no ar interrompe o voo por 1,5 s.",
    ],
  },
  rig: {
    hips: "pelvis", spine: ["spine01", "spine02", "spine03", "spine04", "spine05"], head: "head",
    upperArmL: "upperarml", foreArmL: "lowerarml", handL: "handl",
    upperArmR: "upperarmr", foreArmR: "lowerarmr", handR: "handr",
    thighL: "thighl", calfL: "calfl", footL: "footl", toeL: "balll",
    thighR: "thighr", calfR: "calfr", footR: "footr", toeR: "ballr",
  },
  materiais: {
    armor_body: { metalness: 0.75, roughness: 0.32, emissive: "#6fd8ff", emissiveIntensity: 1.6, envMap: 1.2 },
    armor_face: { metalness: 0.7, roughness: 0.3, emissive: "#9fe6ff", emissiveIntensity: 2.2, envMap: 1.2 },
  },
};

// ---- Marco 2: combate e visual. Os stubs abaixo são trocados pelo subagente do herói. ----
export const ARMADURA_KIT: HeroKit = { id: "armadura", init() {}, update() {} };
export const createArmaduraVisual: VisualFactory = nullVisual;
