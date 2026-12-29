import type { HeroKit } from "../core/kit.ts";
import type { HeroDefinition } from "../core/types";
import { nullVisual, type VisualFactory } from "../render/visual.ts";

/** Estrondo (inspirado em Thor). O comportamento de combate entra no Marco 2. */
export const ESTRONDO: HeroDefinition = {
  id: "estrondo",
  nome: "Estrondo",
  codinome: "Senhor das Tempestades",
  funcao: "Lutador de dano em área",
  cor: "#4fd1ff",
  glb: "/models/arena/estrondo.glb",
  hp: 325,
  velocidade: 7.1,
  velocidadePct: 95,
  basico: { nome: "Golpe de Mjölnir", dano: 48, texto: "Golpe de martelo em arco amplo." },
  danoIndice: 5,
  passiva: {
    nome: "Condutor de Tempestade",
    texto: "Cada golpe corpo a corpo ou habilidade carrega o Mjölnir com energia estática. A cada 3 acertos, o próximo ataque dispara arcos elétricos em cadeia entre inimigos próximos.",
  },
  habilidades: [
    { key: "Q", nome: "Arremesso do Mjölnir", texto: "Lança o martelo em linha reta com rastro de relâmpagos, atravessa inimigos e volta à mão.", recarga: 7, numeros: "60 de dano na ida + 40 na volta" },
    { key: "E", nome: "Campo Eletromagnético", texto: "Aura de tempestade por 3 s: dano contínuo a quem chega perto e repulsão dos inimigos.", recarga: 9, numeros: "25 de dano/s + empurrão em área" },
    { key: "SHIFT", nome: "Voo do Martelo", texto: "Gira o Mjölnir e arranca em voo direcional rápido, com rastro elétrico.", recarga: 7, numeros: "Arrancada longa + 45 de dano no caminho" },
    { key: "V", nome: "Golpe Trovão", texto: "Invoca um relâmpago vertical no ponto mirado. Um círculo no chão avisa 0,6 s antes do impacto.", recarga: 8, numeros: "75 de dano em área no alvo" },
    { key: "R", nome: "Despertar do Trovão", texto: "Ergue o Mjölnir por 0,6 s, salta alto e desaba como meteoro elétrico. Um círculo no chão avisa 0,6 s antes do impacto.", recarga: 0, numeros: "200 de dano no centro + raios em área" },
  ],
  dica: "Três golpes seguidos carregam o martelo: o quarto ataque salta de inimigo em inimigo.",
  contraJogo: {
    vantagem: "Dano massivo em área",
    desvantagem: "Golpes lentos, telegrafados e hitbox maior",
    regras: [
      "O Golpe Trovão (V) e a Ultimate (R) mostram um indicador circular no chão por 0,6 s antes do impacto: dá tempo de esquivar ou bloquear.",
      "O Voo do Martelo (Shift) vai em linha reta, sem curvas fechadas.",
    ],
  },
  rig: {
    hips: "bip001pelvis", spine: ["bip001spine", "bip001spine1", "bip001spine2"], head: "bip001head",
    upperArmL: "bip001lupperarm", foreArmL: "bip001lforearm", handL: "bip001lhand",
    upperArmR: "bip001rupperarm", foreArmR: "bip001rforearm", handR: "bip001rhand",
    thighL: "bip001lthigh", calfL: "bip001lcalf", footL: "bip001lfoot", toeL: "bip001ltoe0",
    thighR: "bip001rthigh", calfR: "bip001rcalf", footR: "bip001rfoot", toeR: "bip001rtoe0",
  },
  materiais: {
    thor_body: { metalness: 0.35, roughness: 0.48, envMap: 1.0 },
    thor_cape: { roughness: 0.85 },
  },
};

// ---- Marco 2: combate e visual. Os stubs abaixo são trocados pelo subagente do herói. ----
export const ESTRONDO_KIT: HeroKit = { id: "estrondo", init() {}, update() {} };
export const createEstrondoVisual: VisualFactory = nullVisual;
