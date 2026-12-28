/** Gera a marca do Cronoverso (SVG e PNG) a partir de um desenho só. Rode: node scripts/gerar-marca.mjs */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const VERMELHO = "#e0142f";
const ESCURO = "#08090b";
const CLARO = "#ffffff";
const TINTA = "#121418"; // texto sobre fundo claro
const raiz = new URL("..", import.meta.url).pathname;
rmSync(`${raiz}public/marca`, { recursive: true, force: true });
mkdirSync(`${raiz}public/marca`, { recursive: true });

/* Símbolo (100×100): a órbita do universo, o ponto "você está aqui" e o play no centro. */
const desenho = (cor) => `<path d="M79.71 54.18A30 30 0 1 1 72.29 29.93" fill="none" stroke="${cor}" stroke-width="11" stroke-linecap="round"/><circle cx="78.69" cy="41.23" r="7" fill="${cor}"/><path d="M42 36.5L65 50L42 63.5Z" fill="${cor}" stroke="${cor}" stroke-width="5" stroke-linejoin="round"/>`;
const selo = (raio = 23) => `<rect width="100" height="100" rx="${raio}" fill="${VERMELHO}"/>${desenho(CLARO)}`;

/* Logotipo: o texto já vem convertido em caminho (Sora ExtraBold), sem depender de fonte instalada. */
const N = JSON.parse(readFileSync(new URL("./marca-nome.json", import.meta.url), "utf8"));
const ALTURA_X = 55; // altura das minúsculas, a partir da linha de base em y = 0
/** Nome com a caixa alinhada em (0, 0) e altura N.h. */
const nome = (cor) => `<path transform="translate(${-N.x} ${-N.y})" d="${N.d}" fill="${cor}"/>`;
/** Símbolo e nome lado a lado: as minúsculas ficam centradas no selo (altura 100). */
const LADO = 0.78, larguraHorizontal = 122 + N.w * LADO;
const horizontal = (cor) => selo() + `<path transform="translate(${122 - N.x * LADO} ${50 + (ALTURA_X * LADO) / 2}) scale(${LADO})" d="${N.d}" fill="${cor}"/>`;

const svg = (w, h, corpo, fundo) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${fundo ? `<rect width="${w}" height="${h}" fill="${fundo}"/>` : ""}${corpo}</svg>`;
const por = (x, y, escala, corpo) => `<g transform="translate(${x} ${y}) scale(${escala})">${corpo}</g>`;

const png = (arquivo, texto, largura) => sharp(Buffer.from(texto), { density: 300 }).resize({ width: largura }).png().toFile(`${raiz}${arquivo}`);
const salvar = async (nomeArquivo, texto, largura) => {
  writeFileSync(`${raiz}public/marca/${nomeArquivo}.svg`, texto);
  await png(`public/marca/${nomeArquivo}.png`, texto, largura);
};

// Para usar em fundo escuro e em fundo claro (fundo transparente).
for (const [tema, texto] of [["escuro", CLARO], ["claro", TINTA]]) {
  await salvar(`nome-tema-${tema}`, svg(N.w, N.h, nome(texto)), 2000);
  await salvar(`horizontal-tema-${tema}`, svg(larguraHorizontal, 100, horizontal(texto)), 2000);
  await salvar(`empilhado-tema-${tema}`, svg(N.w, 290 + N.h, por((N.w - 220) / 2, 0, 2.2, selo()) + por(0, 290, 1, nome(texto))), 1600);
}
await salvar("simbolo", svg(100, 100, selo()), 1024);
// Uma cor só, sem o selo (carimbo, bordado, ícone temático do Android).
await salvar("simbolo-branco", svg(100, 100, desenho(CLARO)), 1024);
await salvar("simbolo-preto", svg(100, 100, desenho(TINTA)), 1024);

/** Ícone quadrado vermelho; `parte` reduz o desenho para a área que o aparelho não recorta. */
const icone = (parte = 1, raio = 0) =>
  svg(100, 100, `<rect width="100" height="100" rx="${raio}" fill="${VERMELHO}"/>${por(50 - 50 * parte, 50 - 50 * parte, parte, desenho(CLARO))}`);

await png("public/icone-192.png", icone(1, 22), 192);
await png("public/icone-512.png", icone(1, 22), 512);
await png("public/icone-mascara-512.png", icone(0.86), 512); // Android recorta as bordas
await png("public/icone-mono-512.png", svg(100, 100, por(10, 10, 0.8, desenho(CLARO))), 512);
await png("public/apple-touch-icon.png", icone(), 180); // o iPhone arredonda sozinho
await salvar("icone-app", icone(), 1024);
await png("public/favicon-32.png", icone(1.12, 22), 32);

// Ícone da aba: o selo vermelho se lê no tema claro e no escuro.
writeFileSync(`${raiz}public/icone.svg`, svg(100, 100, selo()));

// favicon.ico (um PNG de 48 px dentro do envelope ICO).
const b48 = await sharp(Buffer.from(icone(1.12, 22)), { density: 300 }).resize(48, 48).png().toBuffer();
const cab = Buffer.alloc(22);
cab.writeUInt16LE(1, 2); cab.writeUInt16LE(1, 4); cab[6] = 48; cab[7] = 48; cab.writeUInt16LE(1, 10); cab.writeUInt16LE(32, 12); cab.writeUInt32LE(b48.length, 14); cab.writeUInt32LE(22, 18);
writeFileSync(`${raiz}app/favicon.ico`, Buffer.concat([cab, b48]));

/** Marca empilhada no centro de um fundo escuro (banner, post, telas de abertura). */
const cartaz = (w, h, larguraMarca) => {
  const e = larguraMarca / N.w, alto = (290 + N.h) * e;
  return svg(w, h, por((w - 220 * e) / 2, (h - alto) / 2, 2.2 * e, selo()) + por((w - larguraMarca) / 2, (h - alto) / 2 + 290 * e, e, nome(CLARO)), ESCURO);
};
await png("app/opengraph-image.png", cartaz(1200, 630, 620), 1200);
await png("public/marca/banner-1500x500.png", svg(1500, 500, por((1500 - larguraHorizontal * 1.6) / 2, 170, 1.6, horizontal(CLARO)), ESCURO), 1500);
await png("public/marca/post-1080.png", cartaz(1080, 1080, 720), 1080);
// Telas de abertura do iPhone/iPad (antes de o app carregar).
for (const [w, h] of [[750, 1334], [1170, 2532], [1179, 2556], [1290, 2796], [2048, 2732]]) await png(`public/marca/abertura-${w}x${h}.png`, cartaz(w, h, Math.round(w * 0.62)), w);
console.log("Marca gerada.");
