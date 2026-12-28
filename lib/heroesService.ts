export const BASE_HEROIS = "https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/all.json";
export const COM_HISTORIA = 100;

export type Atributos = Record<"intelligence" | "strength" | "speed" | "durability" | "power" | "combat", number | null>;
export type HeroiBruto = {
  id: number; name: string; slug: string; powerstats: Atributos;
  biography: { fullName: string; publisher: string | null; alignment: string; firstAppearance: string };
  images: { sm: string; md: string; lg: string };
};
export type Heroi = {
  rank: number; slug: string; nome: string; nomeReal: string; editora: string; lado: string; estreia: string;
  imagem: string; imagemGrande: string; powerScore: number; atributos: Atributos;
};

export const powerScore = (a: Atributos) =>
  (a.intelligence ?? 0) + (a.strength ?? 0) + (a.speed ?? 0) + (a.durability ?? 0) + (a.power ?? 0) + (a.combat ?? 0);

/** editora: "Marvel", "DC" ou "all". */
export function ranquear(todos: HeroiBruto[], editora = "Marvel"): Heroi[] {
  return todos
    .filter((h) => editora === "all" || (h.biography.publisher ?? "").includes(editora))
    .map((h) => ({ h, total: powerScore(h.powerstats) }))
    .sort((a, b) => b.total - a.total || a.h.name.localeCompare(b.h.name))
    .map(({ h, total }, i) => ({
      rank: i + 1, slug: h.slug, nome: h.name, nomeReal: h.biography.fullName, editora: h.biography.publisher ?? "",
      lado: h.biography.alignment, estreia: h.biography.firstAppearance, imagem: h.images.md, imagemGrande: h.images.lg,
      powerScore: total, atributos: h.powerstats,
    }));
}

/** No servidor: uma requisição por dia. Se a base cair, o site continua sem o ranking. */
export async function buscarRanking(editora = "Marvel"): Promise<Heroi[]> {
  try {
    const r = await fetch(BASE_HEROIS, { next: { revalidate: 86400 } } as RequestInit);
    if (!r.ok) throw new Error(`status ${r.status}`);
    return ranquear((await r.json()) as HeroiBruto[], editora);
  } catch (e) {
    console.warn("Ranking indisponível:", (e as Error).message);
    return [];
  }
}
