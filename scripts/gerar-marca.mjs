/** Gera a marca do Cronoverso (SVG e PNG) a partir de um desenho só. Rode: node scripts/gerar-marca.mjs */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const VERMELHO = "#e0142f";
const ESCURO = "#08090b";
const CLARO = "#ffffff";
const TINTA = "#121418"; // texto sobre fundo claro
const raiz = new URL("..", import.meta.url).pathname;
mkdirSync(`${raiz}public/marca`, { recursive: true });

/* Símbolo (100×100): o universo (anel) atravessado pela linha do tempo, com o ponto "você está aqui". */
const simbolo = (anel, linha) => `
  <path d="M78.6 45.2A29 29 0 0 1 45.2 78.6M21.4 54.8A29 29 0 0 1 54.8 21.4" fill="none" stroke="${anel}" stroke-width="13"/>
  <path d="M5 95L40 49L51 60Z M95 5L60 51L49 40Z" fill="${linha}"/>
  <circle cx="50" cy="50" r="9.5" fill="${anel}"/>`;

/* Letras próprias, geométricas e chanfradas, num quadro de 62×100. */
const LETRAS = {
  C: "M54 22L40 8H22L8 22V78L22 92H40L54 78",
  R: "M8 100V8H40L54 22V40L40 54H8M31 54L52 100",
  O: "M22 8H40L54 22V78L40 92H22L8 78V22Z",
  N: "M8 100V0M54 100V0M9 4L53 96",
  V: "M8 0L31 90L54 0",
  E: "M56 8H8V92H56M8 50H48",
  S: "M54 22L40 8H22L8 22V36L22 50H40L54 64V78L40 92H22L8 78",
};
const LARGURA = 62, VAO = 13;
const larguraNome = 10 * LARGURA + 9 * VAO + 18; // 18 = sobra da inclinação
/** CRONO na cor do texto, VERSO em vermelho. */
const nome = (cor, destaque) => `<g transform="translate(18 0) skewX(-10)">${[..."CRONOVERSO"]
  .map((l, i) => `<svg x="${i * (LARGURA + VAO)}" width="${LARGURA}" height="100" viewBox="0 0 ${LARGURA} 100"><path d="${LETRAS[l]}" fill="none" stroke="${i < 5 ? cor : destaque}" stroke-width="16" stroke-miterlimit="6"/></svg>`)
  .join("")}</g>`;

const svg = (w, h, corpo, fundo) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${fundo ? `<rect width="${w}" height="${h}" fill="${fundo}"/>` : ""}${corpo}</svg>`;
const por = (x, y, escala, corpo) => `<g transform="translate(${x} ${y}) scale(${escala})">${corpo}</g>`;

const png = (arquivo, texto, largura) => sharp(Buffer.from(texto), { density: 300 }).resize({ width: largura }).png().toFile(`${raiz}${arquivo}`);
const salvar = async (nomeArquivo, texto, largura) => {
  writeFileSync(`${raiz}public/marca/${nomeArquivo}.svg`, texto);
  await png(`public/marca/${nomeArquivo}.png`, texto, largura);
};

// Para usar em fundo escuro e em fundo claro (fundo transparente).
for (const [tema, texto] of [["escuro", CLARO], ["claro", TINTA]]) {
  await salvar(`simbolo-tema-${tema}`, svg(100, 100, simbolo(VERMELHO, texto)), 1024);
  await salvar(`nome-tema-${tema}`, svg(larguraNome, 100, nome(texto, VERMELHO)), 2000);
  await salvar(`horizontal-tema-${tema}`, svg(140 + larguraNome * 0.72, 100, simbolo(VERMELHO, texto) + por(122, 14, 0.72, nome(texto, VERMELHO))), 2000);
  await salvar(`empilhado-tema-${tema}`, svg(larguraNome, 420, por((larguraNome - 290) / 2, 0, 2.9, simbolo(VERMELHO, texto)) + por(0, 320, 1, nome(texto, VERMELHO))), 1600);
}
// Uma cor só (carimbo, bordado, ícone temático do Android).
await salvar("simbolo-branco", svg(100, 100, simbolo(CLARO, CLARO)), 1024);
await salvar("simbolo-preto", svg(100, 100, simbolo(TINTA, TINTA)), 1024);

/** Ícone quadrado: o símbolo ocupa a fração `parte` do lado. */
const icone = (parte, fundo, linha, raio = 0) =>
  svg(100, 100, `<rect width="100" height="100" rx="${raio}" fill="${fundo}"/>${por(50 - 50 * parte, 50 - 50 * parte, parte, simbolo(VERMELHO, linha))}`);

await png("public/icone-192.png", icone(0.78, ESCURO, CLARO, 22), 192);
await png("public/icone-512.png", icone(0.78, ESCURO, CLARO, 22), 512);
await png("public/icone-mascara-512.png", icone(0.62, ESCURO, CLARO), 512); // Android recorta as bordas
await png("public/icone-mono-512.png", svg(100, 100, por(19, 19, 0.62, simbolo(CLARO, CLARO))), 512);
await png("public/apple-touch-icon.png", icone(0.76, ESCURO, CLARO), 180); // o iPhone arredonda sozinho
await salvar("icone-app-escuro", icone(0.76, ESCURO, CLARO), 1024);
await salvar("icone-app-claro", icone(0.76, CLARO, TINTA), 1024);
await png("public/favicon-32.png", icone(0.9, ESCURO, CLARO, 20), 32);

// Ícone da aba: acompanha o tema claro ou escuro do navegador.
writeFileSync(`${raiz}public/icone.svg`, svg(100, 100, `<style>.l{fill:${TINTA}}@media (prefers-color-scheme:dark){.l{fill:${CLARO}}}</style>${simbolo(VERMELHO, "currentColor").replace('fill="currentColor"', 'class="l"')}`));

// favicon.ico (um PNG de 48 px dentro do envelope ICO).
const b48 = await sharp(Buffer.from(icone(0.9, ESCURO, CLARO, 20)), { density: 300 }).resize(48, 48).png().toBuffer();
const cab = Buffer.alloc(22);
cab.writeUInt16LE(1, 2); cab.writeUInt16LE(1, 4); cab[6] = 48; cab[7] = 48; cab.writeUInt16LE(1, 10); cab.writeUInt16LE(32, 12); cab.writeUInt32LE(b48.length, 14); cab.writeUInt32LE(22, 18);
writeFileSync(`${raiz}app/favicon.ico`, Buffer.concat([cab, b48]));

/** Marca centralizada num fundo escuro (banner, post, telas de abertura). */
const cartaz = (w, h, larguraMarca) => {
  const e = larguraMarca / larguraNome;
  return svg(w, h, por((w - 290 * e) / 2, h / 2 - 205 * e, 2.9 * e, simbolo(VERMELHO, CLARO)) + por((w - larguraMarca) / 2, h / 2 + 115 * e, e, nome(CLARO, VERMELHO)), ESCURO);
};
await png("app/opengraph-image.png", cartaz(1200, 630, 760), 1200);
await png("public/marca/banner-1500x500.png", svg(1500, 500, por(190, 110, 2.8, simbolo(VERMELHO, CLARO)) + por(540, 203, 0.94 * 760 / larguraNome * 1.0, nome(CLARO, VERMELHO)), ESCURO), 1500);
await png("public/marca/post-1080.png", cartaz(1080, 1080, 800), 1080);
// Telas de abertura do iPhone/iPad (antes de o app carregar).
for (const [w, h] of [[750, 1334], [1170, 2532], [1179, 2556], [1290, 2796], [2048, 2732]]) await png(`public/marca/abertura-${w}x${h}.png`, cartaz(w, h, Math.round(w * 0.62)), w);
console.log("Marca gerada.");
