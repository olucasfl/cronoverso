/* eslint-disable @typescript-eslint/no-require-imports */
// Renderiza a arte 3D original para public/arte. Uso: node scripts/arte/renderizar.cjs [amostra]
// Precisa do Playwright com Chromium instalado na máquina; não roda no build.
const { chromium } = require("playwright");
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");
const raiz = path.join(__dirname, "../..");

const COR_FASE = { 1: "#e8262f", 2: "#2f6bff", 3: "#ff9d1f", 4: "#8b45e0", 5: "#12b57c", 6: "#e0247f" };
const COR_PODER = { repulsor: "#35d0ee", raio: "#4d7cff", teia: "#e8262f", magia: "#ff9d1f", caos: "#e3164b", escudo: "#2f6bff", po: "#8b45e0", foton: "#ffb800", impacto: "#ff5a1f" };
const FORMAS = Object.keys(COR_PODER);

(async () => {
  const titulos = JSON.parse(fs.readFileSync(path.join(raiz, "data/titulos.json"), "utf8"));
  const { PERSONAGENS } = await import(path.join(raiz, "data/personagens.ts"));
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const p = await b.newPage();
  p.on("pageerror", (e) => console.error(e.message));
  await p.route("http://arte.local/**", (rota) => {
    const nome = new URL(rota.request().url()).pathname;
    const arquivo = nome.startsWith("/three/") ? path.join(raiz, "node_modules", nome) : path.join(__dirname, "cena.html");
    rota.fulfill({ path: arquivo, contentType: arquivo.endsWith(".js") ? "text/javascript" : "text/html" });
  });
  await p.goto("http://arte.local/");
  await p.waitForFunction(() => window.pronto);

  const salvar = async (nome, opcoes) => {
    const url = await p.evaluate((o) => window.renderizar(o), opcoes);
    await sharp(Buffer.from(url.split(",")[1], "base64")).webp({ quality: 78 }).toFile(path.join(raiz, "public/arte", `${nome}.webp`));
  };

  // Filmes e séries com um dono claro; o resto é decidido pelo elenco.
  const DONO = { repulsor: "filme-1 filme-3 filme-7 filme-11 serie-15", raio: "filme-4 filme-8 filme-17 filme-29", escudo: "filme-5 filme-9 filme-13 filme-34 serie-2", teia: "filme-16 filme-23 filme-27 filme-41 serie-55 serie-56", magia: "filme-14 filme-28 serie-3 serie-14", caos: "serie-1 serie-16", po: "filme-19 filme-22", foton: "filme-10 filme-15 filme-32 filme-21 filme-33", impacto: "filme-2 filme-6 filme-18 filme-30" };
  const donoDe = (id) => Object.keys(DONO).find((forma) => DONO[forma].split(" ").includes(id));

  // A forma de cada título vem do personagem mais "dono" dele: quem tem menos aparições.
  const formaDe = (t, i) =>
    donoDe(t.id) ??
    PERSONAGENS.filter((x) => x.aparicoes.some((a) => a.titulo === t.id && !a.surpresa))
      .sort((a, c) => a.aparicoes.length - c.aparicoes.length)[0]?.poder ?? FORMAS[i % FORMAS.length];

  const amostra = process.argv[2] === "amostra";
  for (const [i, t] of titulos.entries()) {
    if (amostra && !["filme-1", "filme-4", "filme-14"].includes(t.id)) continue;
    await salvar(t.id, { forma: formaDe(t, i), cor: COR_FASE[t.fase] ?? COR_FASE[1], numero: i + 1, largura: 480, altura: 720 });
  }
  for (const [i, x] of PERSONAGENS.entries()) {
    if (amostra && !["tony-stark", "steve-rogers", "wanda"].includes(x.id)) continue;
    await salvar(`p-${x.id}`, { forma: x.poder, cor: COR_PODER[x.poder], numero: 200 + i, largura: 480, altura: 600 });
  }
  await b.close();
  console.log("ok");
})();
