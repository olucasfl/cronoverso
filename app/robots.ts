import type { MetadataRoute } from "next";

// Projeto pessoal: fica no ar, mas fora dos buscadores.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
