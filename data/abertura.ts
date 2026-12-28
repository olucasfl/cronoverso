/** Artes da abertura. x e y: onde está o rosto, em % da imagem, para todos caírem no mesmo ponto da tela. */
export type Quadro = { id: string; x: number; y: number; cor: string };

const q = (id: string, x: number, y: number, cor = "#7a0f1f"): Quadro => ({ id, x, y, cor });

// Páginas passando rápido.
export const PAGINAS = [
  q("peter-parker", 56, 19), q("natasha", 47, 30), q("tchalla", 50, 26), q("wanda", 50, 37), q("strange", 45, 40),
  q("carol", 50, 39), q("clint", 63, 38), q("visao", 50, 28), q("scott", 48, 45),
];
// Quatro heróis batendo na tela.
export const BAQUES = [q("tony-stark", 50, 45, "#e8262f"), q("bruce", 35, 34, "#1f9d55"), q("thor", 45, 38, "#e0a020"), q("steve-rogers", 52, 40, "#2f6bff")];
export const LETREIRO = "thanos";
