/** Busca sem diferenciar acento, maiúscula ou pontuação: "homem aranha" acha "Homem-Aranha". */
const limpa = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9 ]/g, " ");

/** Todas as palavras pedidas precisam aparecer em algum dos nomes. "homemaranha" também vale. */
export function casa(termo: string, nomes: string[]) {
  const junto = limpa(nomes.join(" "));
  const semEspaco = junto.replace(/ /g, "");
  return limpa(termo).split(" ").filter(Boolean).every((p) => junto.includes(p) || semEspaco.includes(p));
}
