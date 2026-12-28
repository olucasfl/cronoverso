/** Artes da abertura. x e y: onde está o rosto, em % da imagem, para todos caírem no mesmo ponto da tela. */
export type Quadro = { id: string; x: number; y: number };

const q = (id: string, x: number, y: number): Quadro => ({ id, x, y });

// Todas entram do mesmo jeito, nesta ordem.
export const QUADROS = [
  q("peter-parker", 56, 19), q("natasha", 47, 30), q("tchalla", 50, 26), q("wanda", 50, 37), q("strange", 45, 40),
  q("carol", 50, 39), q("clint", 63, 38), q("visao", 50, 28), q("scott", 48, 45),
  q("tony-stark", 50, 45), q("bruce", 35, 34), q("thor", 45, 38), q("steve-rogers", 52, 40),
];
export const LETREIRO = "thanos";
