import herois from "../data/herois.json" with { type: "json" };
import { MCU } from "../data/mcuRanking.ts";
import { PERSONAGENS } from "../data/personagens.ts";

/** Nome em inglês tirado do slug da base ("31-ant-man-ii" → "antman"). */
const chave = (s: string) => s.toLowerCase().replace(/^the /, "").replace(/[^a-z0-9]/g, "");
const doSlug = (slug: string) => chave(slug.replace(/\.jpg$/, "").replace(/^\d+-/, "").replace(/-ii$/, ""));

// Só entra nome de herói que o app já usa em português. Nome civil fica como está.
const NOMES = new Map<string, string>();
const CIVIS = new Set(PERSONAGENS.map((p) => chave(p.nome)));
for (const p of PERSONAGENS) {
  const url = (herois as Record<string, string>)[p.id];
  const nome = url?.includes("superhero-api") ? doSlug(url.split("/").pop()!) : "";
  // Quem entrou primeiro fica com o nome: "Hawkeye II" não toma o lugar do "Hawkeye".
  if (nome && !NOMES.has(nome)) NOMES.set(nome, p.codinome);
}
// O nome do ranking de cinema vale mais que o codinome. "Kang" não é o mesmo que "Aquele que Permanece".
for (const x of MCU) if (x.heroSlug && !x.heroSlug.endsWith("-kang")) NOMES.set(doSlug(x.heroSlug), x.nome);

const NOTAS: [RegExp, string][] = [
  [/\(voice\)/g, "(voz)"], [/\(uncredited\)/g, "(sem crédito)"], [/\(archive footage\)/g, "(imagens de arquivo)"], [/\bNarrator\b/g, "Narrador"],
];

/** "Steve Rogers / Captain America" → "Steve Rogers / Capitão América". */
export const traduzirPapel = (papel: string) =>
  NOTAS.reduce((s, [de, para]) => s.replace(de, para), papel)
    .split(" / ")
    .map((parte) => {
      const [, nome, nota] = parte.match(/^(.*?)((?:\s*\([^)]*\))*)$/)!;
      const k = chave(nome);
      return CIVIS.has(k) ? parte : (NOMES.get(k) ?? nome) + nota;
    })
    .filter((parte, i, todas) => todas.indexOf(parte) === i)
    .join(" / ");
