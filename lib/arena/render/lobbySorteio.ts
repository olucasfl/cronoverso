/** Sorteio sem repetir o último e sem voltar a um gesto antes de passar por todos (saco embaralhado). */
export function proximoDoSaco(bag: number[], n: number, ultimo: number, rnd: () => number = Math.random): number {
  if (bag.length === 0) {
    for (let i = 0; i < n; i++) bag.push(i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (n > 1 && bag[bag.length - 1] === ultimo) { const k = Math.floor(rnd() * (n - 1)); [bag[bag.length - 1], bag[k]] = [bag[k], bag[bag.length - 1]]; }
  }
  return bag.pop()!;
}
