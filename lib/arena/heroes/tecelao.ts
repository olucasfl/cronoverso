import type { HeroKit } from "../core/kit.ts";
import type { HeroDefinition } from "../core/types";
import { nullVisual, type VisualFactory } from "../render/visual.ts";

/** Tecelão (inspirado em Homem-Aranha). O comportamento de combate entra no Marco 2. */
export const TECELAO: HeroDefinition = {
  id: "tecelao",
  nome: "Tecelão",
  codinome: "Vizinho Amigo",
  funcao: "Assassino e mobilidade",
  cor: "#ff3355",
  glb: "/models/arena/tecelao.glb",
  hp: 225,
  velocidade: 8.6,
  velocidadePct: 115,
  basico: { nome: "Golpes Ágeis", dano: 32, texto: "Golpes rápidos de corpo a corpo." },
  danoIndice: 3,
  passiva: {
    nome: "Sentido Aranha",
    texto: "Arcos de alerta na tela sempre que um inimigo mira ou ataca pelas costas. Salto duplo acrobático e corrida fluida por paredes e plataformas.",
  },
  habilidades: [
    { key: "Q", nome: "Disparo de Teia", texto: "Projétil rápido que causa dano e prende o alvo: 60% de lentidão por 2 s, sem tirar a mira nem o escudo. Em alvo no ar, derruba por 1,5 s.", recarga: 6, numeros: "30 de dano + 60% de lentidão por 2 s" },
    { key: "E", nome: "Esquiva Acrobática", texto: "Salto evasivo para trás ou para o lado, com 0,35 s de intangibilidade e rastro visual.", recarga: 6, numeros: "0,35 s intangível" },
    { key: "SHIFT", nome: "Balanço de Teia", texto: "Lança uma linha elástica até o ponto mirado, a parede ou um inimigo, e puxa você em arco em alta velocidade.", recarga: 5, numeros: "Puxa até inimigo ou parede" },
    { key: "V", nome: "Armadilha de Teia", texto: "Núcleo no chão que explode em teia radial ao contato e prende quem pisar.", recarga: 8, numeros: "Prende por 1,5 s" },
    { key: "R", nome: "Rajada Sísmica de Teia", texto: "Salta girando e solta dezenas de fios em 360°, prendendo inimigos próximos ao chão.", recarga: 0, numeros: "140 de dano em 360° + imobiliza por 2 s" },
  ],
  dica: "Ataque de cima e de lado. Quem está preso na teia não escapa do seu próximo golpe.",
  contraJogo: {
    vantagem: "Mobilidade e teias",
    desvantagem: "Menor vida do elenco (225 HP) e a teia não impede de atirar",
    regras: [
      "Quem está preso na teia fica lento ou imóvel no chão, mas ainda gira a câmera, atira e ativa escudos (E).",
      "O Disparo de Teia (Q) em alvo no ar interrompe o voo por 1,5 s.",
    ],
  },
  rig: {
    hips: "rootx", spine: ["spine01x", "spine02x", "spine03x"], head: "headx",
    upperArmL: "armstretchl", foreArmL: "forearmstretchl", handL: "handl",
    upperArmR: "armstretchr", foreArmR: "forearmstretchr", handR: "handr",
    thighL: "thighstretchl", calfL: "legstretchl", footL: "footl", toeL: "toes01l",
    thighR: "thighstretchr", calfR: "legstretchr", footR: "footr", toeR: "toes01r",
  },
  materiais: {
    S_U_I_T: { metalness: 0.05, roughness: 0.55, emissive: "#3a0610", emissiveIntensity: 1, boost: 1.9 },
    M_A_S_K: { metalness: 0.05, roughness: 0.55, emissive: "#3a0610", emissiveIntensity: 1, boost: 1.9 },
    E_Y_E_S: { emissive: "#ffffff", emissiveIntensity: 1.4 },
  },
};

// ---- Marco 2: combate e visual. Os stubs abaixo são trocados pelo subagente do herói. ----
export const TECELAO_KIT: HeroKit = { id: "tecelao", init() {}, update() {} };
export const createTecelaoVisual: VisualFactory = nullVisual;
