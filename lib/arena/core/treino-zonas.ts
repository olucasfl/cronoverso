import type { MinionCls } from "./horde.ts";

/**
 * Estações do Treino. Cada uma é um círculo no mapa com um tipo de inimigo; quem mora nela só acorda quando o jogador entra
 * em `r + acorda` metros do centro e volta para casa quando ele se afasta. Tudo é dado puro: o servidor, o minimapa e a cena leem daqui.
 */
export type TreinoZonaId = "tiro" | "corpo" | "atiradores" | "aereos" | "sparring" | "percurso";
export interface TreinoZona {
  id: TreinoZonaId;
  nome: string; dica: string;
  /** Inicial mostrada no minimapa (duas zonas começam com C e duas com A/P, então não dá para tirar do nome). */
  letra: string;
  x: number; z: number; r: number; cor: string;
  /** Desenha o disco no chão (o percurso é a escadaria, que já tem a própria forma). */
  disco: boolean;
}
/**
 * O jogador nasce em (0, 14) olhando para o norte. O Campo de Tiro e o Percurso ficam colados ao pátio; cada tipo de inimigo
 * mora sozinho numa ponta do mapa, a 50 m ou mais das outras, para nunca acordarem juntos (corpo a corpo, tiro e voo não se misturam).
 */
export const TREINO_ZONAS: readonly TreinoZona[] = [
  { id: "tiro", nome: "Campo de Tiro", dica: "Alvos a 10, 20 e 30 m: parado, em zigue-zague e atirador", letra: "T", x: 0, z: -6, r: 13, cor: "#2fe6ff", disco: false },
  { id: "percurso", nome: "Percurso de Mobilidade", dica: "Escadas, telhados, mirantes e o pad de salto", letra: "P", x: 0, z: -20, r: 7, cor: "#ffc83d", disco: false },
  { id: "corpo", nome: "Corpo a Corpo", dica: "Batedores, saltador e blindado: só atacam de perto", letra: "C", x: -52, z: 16, r: 9, cor: "#7cff4d", disco: true },
  { id: "atiradores", nome: "Atiradores", dica: "Soldado e franco-atirador atrás de cobertura", letra: "A", x: 52, z: 14, r: 10, cor: "#ff8a3d", disco: true },
  { id: "aereos", nome: "Patrulha de Drones", dica: "Drones bombardeiros: olhe para cima", letra: "D", x: 46, z: -42, r: 8, cor: "#b784ff", disco: true },
  { id: "sparring", nome: "Arena de Sparring", dica: "Dois heróis de verdade, com vida e poderes", letra: "S", x: 0, z: 54, r: 8.5, cor: "#ff4057", disco: true },
];
export const zonaDe = (id: TreinoZonaId) => TREINO_ZONAS.find((z) => z.id === id)!;

/** Distância (além do raio da zona) em que os moradores acordam; ao passar de `acorda * LARGADA` eles desistem e voltam. */
export const TREINO_ACORDA = 9;
export const TREINO_LARGADA = 1.7;
/** Segundos com o corpo no chão e segundos até o inimigo voltar inteiro ao posto. */
export const TREINO_RESPAWN = { corpo: 2.5, volta: 6 };

/** Moradores das zonas de inimigos da Horda; o tema (i, p, c) escolhe o rosto como numa onda de verdade. Cada posto fica dentro do raio da própria zona. */
export const TREINO_HORDA: readonly { zona: Exclude<TreinoZonaId, "tiro" | "percurso" | "sparring">; cls: Exclude<MinionCls, "tower">; x: number; z: number; tema: "i" | "p" | "c" }[] = [
  { zona: "corpo", cls: "scout", x: -55.5, z: 11.5, tema: "i" }, { zona: "corpo", cls: "scout", x: -47.5, z: 11, tema: "p" },
  { zona: "corpo", cls: "leaper", x: -57, z: 20, tema: "i" }, { zona: "corpo", cls: "tank", x: -50, z: 21.5, tema: "c" },
  { zona: "atiradores", cls: "gunner", x: 46.5, z: 12, tema: "p" }, { zona: "atiradores", cls: "sniper", x: 59, z: 19, tema: "i" },
  { zona: "aereos", cls: "drone", x: 42.5, z: -40, tema: "c" }, { zona: "aereos", cls: "drone", x: 50, z: -45, tema: "p" },
];
/** Moradores da Arena de Sparring: heróis completos (o jogador enfrenta quem não é o herói dele). */
export const TREINO_SPARRING: readonly { x: number; z: number }[] = [{ x: -3.5, z: 51.5 }, { x: 3.5, z: 56.5 }];
