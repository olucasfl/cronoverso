import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cronoverso",
    short_name: "Cronoverso",
    description: "Filmes e séries na ordem certa, sem spoiler.",
    lang: "pt-BR",
    start_url: "/",
    display: "standalone",
    background_color: "#f5ecd5",
    theme_color: "#141218",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
