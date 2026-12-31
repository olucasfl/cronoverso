# Horda: personagens com pele, estilos e tamanhos

## O que mudou
- Batedor, Saltador e Blindado agora são personagens do Mixamo (seis modelos) em vez dos robôs. Atirador, Franco-atirador, Drone e Torre continuam robôs (ainda não há modelo para eles).
- `lib/arena/core/horde.ts`: tabela `VARIANTS` (nome, estilo, tamanho, vida, velocidade, dano, clipes de andar/correr/golpe), `TEMAS` e `themeOf(onda)`.
- `lib/arena/render/Crowd.ts`: desenha e anima a multidão (reservatório de instâncias, animação em frequência menor para quem está longe, sombra só nos 10 mais próximos).
- `Match.shapeMinion` aplica tamanho, vida, velocidade, raio, altura e dano ao nascer.

## Estilos de horda
Ondas em pares: 1–2 Infectados, 3–4 Presídio, 5–6 Circo, e repete. Cada variante tem um peso por estilo; o peso baixo (não zero) é a mistura. A letra do estilo vai no id do inimigo (`i12`, `p13`, `c14`), então o cliente online escolhe o mesmo rosto sem campo novo no protocolo. O sorteio usa só o id (hash), nunca o `rng` da partida.

| Estilo | Batedor | Saltador | Blindado |
|---|---|---|---|
| Infectados | Escoteira (forte), Prisioneiro | Parasita | Abóbora Brutal, Warrok |
| Presídio | Prisioneiro (forte), Palhaço | Parasita | Warrok (forte), Abóbora |
| Circo | Palhaço (forte), Escoteira | Parasita | Abóbora, Warrok |

## Como acrescentar um modelo
1. `node tools/horda/convert.mjs <pasta com os .fbx>` (acrescente a linha em `SPECS`): reduz para ~3–4 mil triângulos, 22 ossos, textura 512 px, grava em `public/models/arena/horda/`.
2. Acrescente a linha em `VARIANTS` (estilo, tamanho, vida, velocidade, dano, clipes).
3. Animações novas: coloque em `public/models/arena/anims_raw/horda/`, liste em `tools/anims/selecao.json` (grupo `horda`) e rode `SOMENTE=horda XBOT_FBX=<X Bot> node tools/anims/converter.mjs` (só mescla o grupo; os outros clipes não mudam).

## Desempenho (medido aqui, sem GPU)
Ambiente de teste: Chromium com renderização por software, então o FPS absoluto não vale (~3 FPS mesmo com robôs). O que vale é a comparação robôs x zumbis com a mesma carga, medindo o tempo de JavaScript de cada quadro:

| Inimigos vivos | Robôs | Zumbis |
|---|---|---|
| 26 (solo + 3 bots) | 14,8 ms | 14,2 ms |
| 40 (teto de 4 pessoas) | 15,4 ms | 15,8 ms |
| 80 (dobro do teto) | 16,7 ms | 19,5 ms |

O custo do `Crowd.update` sozinho fica em 0,2 a 0,4 ms. O lado da GPU (cerca de um draw call a mais por inimigo, ≤ 4,2 mil triângulos cada) não foi medido; precisa de teste em aparelho real. Proteções: o preset "Desempenho" usa robôs, e se a resolução dinâmica chegar ao piso o jogo desliga a multidão sozinho.
