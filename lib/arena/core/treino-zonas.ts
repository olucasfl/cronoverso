import type { MinionCls } from "./horde.ts";

/**
 * Estações do Treino. Cada uma é um círculo no mapa com um tipo de inimigo; quem mora nela só acorda quando o jogador entra
 * em `r + acorda` metros do centro e volta para casa quando ele se afasta. Tudo é dado puro: o servidor, o minimapa e a cena leem daqui.
 */
export interface TreinoZona {
  id: "tiro" | "horda" | "sparring" | "percurso";
  nome: string; dica: string;
  x: number; z: number; r: number; cor: string;
  /** Desenha o disco no chão (o percurso é a escadaria, que já tem a própria forma). */
  disco: boolean;
}
export const TREINO_ZONAS: readonly TreinoZona[] = [
  { id: "tiro", nome: "Campo de Tiro", dica: "Alvos a 10, 20 e 30 m: parado, em zigue-zague e atirador", x: 0, z: -6, r: 13, cor: "#2fe6ff", disco: false },
  { id: "horda", nome: "Pátio da Horda", dica: "Batedores, saltador, blindado, atirador, franco-atirador e drone", x: -24, z: 12, r: 8, cor: "#7cff4d", disco: true },
  { id: "sparring", nome: "Arena de Sparring", dica: "Dois heróis de verdade, com vida e poderes", x: 19, z: -3, r: 6.5, cor: "#ff4057", disco: true },
  { id: "percurso", nome: "Percurso de Mobilidade", dica: "Escadas, telhados, mirantes e o pad de salto", x: 0, z: -20, r: 7, cor: "#ffc83d", disco: false },
];
export const zonaDe = (id: TreinoZona["id"]) => TREINO_ZONAS.find((z) => z.id === id)!;

/** Distância (além do raio da zona) em que os moradores acordam; ao passar de `acorda * LARGADA` eles desistem e voltam. */
export const TREINO_ACORDA = 9;
export const TREINO_LARGADA = 1.7;
/** Segundos com o corpo no chão e segundos até o inimigo voltar inteiro ao posto. */
export const TREINO_RESPAWN = { corpo: 2.5, volta: 6 };

/** Moradores do Pátio da Horda: um de cada classe, mais um batedor extra; o tema (i, p, c) escolhe o rosto como numa onda de verdade. */
export const TREINO_HORDA: readonly { cls: Exclude<MinionCls, "tower">; x: number; z: number; tema: "i" | "p" | "c" }[] = [
  { cls: "scout", x: -27, z: 9, tema: "i" }, { cls: "scout", x: -21, z: 8.5, tema: "p" },
  { cls: "leaper", x: -29, z: 14, tema: "i" }, { cls: "tank", x: -24, z: 16.5, tema: "c" },
  { cls: "gunner", x: -19.5, z: 14, tema: "p" }, { cls: "sniper", x: -26.5, z: 18, tema: "i" },
  { cls: "drone", x: -24, z: 11, tema: "c" },
];
/** Moradores da Arena de Sparring: heróis completos (o jogador enfrenta quem não é o herói dele). */
export const TREINO_SPARRING: readonly { x: number; z: number }[] = [{ x: 16.5, z: -5 }, { x: 22, z: -1 }];
