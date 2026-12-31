# Cidade Fruzer: origem, licença e o que foi tirado

Mapa único dos modos **1v1 (duelo), 2v2 (arena2v2) e todos contra todos (caos)** da Arena. Treino, dominação e horda não usam este mapa.

## Origem

- Pacote enviado pelo Lucas: `chicken-gun-fruzer-city.zip` (`source/city.fbx` + `textures/`), arquivos datados de 26/04/2026.
- Pelo nome do pacote, é a cidade "Fruzer" do jogo comercial **Chicken Gun**. O atlas de textura (`LowPolyFPS_Texture.png`, 1024×1024) tem cara de pacote de arte de terceiros ("LowPolyFPS").
- **Licença: desconhecida.** Não há arquivo de licença no pacote nem autor identificado, e o mapa vem de um jogo comercial.

## Decisão de publicar

Em 31/12/2026 o Lucas decidiu **publicar mesmo assim, aceitando o risco** de licença. Esta decisão é dele; nada neste repositório a substitui. Se o dono dos direitos pedir a retirada, os arquivos a remover são `public/models/arena/mapas/fruzer/` e `lib/arena/core/mapas/fruzer.data.ts`, e os modos voltam ao mapa anterior (`layoutLegacy` em `lib/arena/core/maps.ts` ainda tem o Palácio Dourado e a Praça das Cúpulas).

## O que NÃO entrou no GLB final

Removido de propósito, antes de qualquer conversão (`tools/mapa/load.mjs`):

- `Shrek_Body` e `Shrek_Head_Legs` (personagem e texturas `Shrek_*.png`);
- o zumbi (`zombie.png`);
- os materiais de memes e fotos pessoais: `maib`, `metkeys`, `photo_2024-04-16_23-35-43`, `photo_2024-12-13_16-57-40`.

Sobram dois materiais: `LowPolyFPS_MAIN` (o atlas, 10 KB) e `LowPolyFPS_Glass` (cor lisa). Nenhuma outra textura do pacote vai para o app. Peças removidas: 14 de 455.

## Como o arquivo do app é gerado

Tudo em `tools/mapa/`, rodando a partir do FBX (não versionado):

| Passo | Ferramenta | Saída |
| --- | --- | --- |
| Colisão (voxel de 25 cm, fecha vãos e frestas menores que o corpo, funde em caixas) | `node tools/mapa/gerar-colisao.mjs` | `lib/arena/core/mapas/fruzer.data.ts` |
| Malha visual (blocos de 28 m, sem miolo de cômodo, simplificada, quantizada) | `node tools/mapa/convert.mjs <saída.glb> <erro perto> <erro longe>` | `public/models/arena/mapas/fruzer/fruzer.glb` |

Mudou o FBX ou os parâmetros: rode os dois, nessa ordem (o conversor usa a mesma grade para tirar o miolo dos prédios).

## Planta

`docs/mapa-fruzer-planta.png`: chão livre em preto, sólido baixo em cinza, lajes e telhados em verde, prédios altos em amarelo. A1-A3 e B1-B3 são os nascimentos do 1v1 e do 2v2, F1-F8 os do todos contra todos; os círculos coloridos são os pedestais (verde cura, amarelo ultimate, azul recarga). Regerar com `node tools/mapa/mapa-png.mjs saida.png marcadores.json`.

## Retoques feitos direto no GLB (31/12/2026)

Depois da conversão, o `fruzer.glb` recebeu dois acertos que o conversor **não** refaz sozinho (se rodar `convert.mjs` de novo, repita-os):

- 18 triângulos soltos removidos: quatro quadrados de 4 m flutuando a 37,8 m de altura (pareciam folhas pretas no céu, um em cada canto da cidade) e uma peça de 10 triângulos a 30 m, perto de (5,7; -3,2).
- Atlas mais claro: os texels abaixo de 120 (0-255) foram levantados para 64-120. O preto puro do atlas virava mancha preta nos telhados e nas peças de ar-condicionado.
