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


## Atualização: atiradores humanos e saltadores novos

Dez personagens agora (`tools/horda/convert.mjs`, `SOMENTE=id1,id2` converte só alguns):

| Classe | Rostos | Observações |
|---|---|---|
| Batedor | Prisioneiro, Escoteira Infectada, Palhaço Pálido | corpo a corpo |
| Saltador | Parasita, Soldada Infectada, Rastejante | a Soldada corre e salta (clipe `horda/leap`); o Rastejante anda de quatro (`horda/crawl`, `horda/crawl_run`), é pequeno (0,72 a 0,88) e rápido |
| Blindado | Abóbora Brutal, Warrok | |
| Atirador | Soldado, Exo | humanos de chão com fuzil na mão direita; antes era um drone que pairava a 3 m, agora usa o terreno e o caminho (`nav`) como os outros |
| Franco-atirador | Caçadora, Vanguarda | fuzil longo com luneta; mesma mira de 1,1 s e tiro de antes |

- Animações dos humanos (`atirador/*` no `clips.json`, grupo `atirador` em `tools/anims/selecao.json`): mira parada, andar, correr, andar de costas, de lado (esquerda e direita), tiro e morte. O `Crowd` escolhe pelo ângulo entre o corpo (que olha para o alvo) e a velocidade; o tiro dispara a animação quando a bala sai (0,5 s depois do aviso no atirador, ao fim da mira no franco-atirador).
- O pacote de humanos não traz arma: `makeGun` em `Crowd.ts` monta um fuzil e uma luneta (uma malha só por arma, compartilhada) presos ao osso da mão direita. Posição e rotação em `ARMA`.
- Zumbis ganharam idle e morte próprios (`horda/idle`, `horda/death`); o saltador tem grito de aviso (`horda/scream`) antes do pulo.
- Custo: cada humano tem 4,8 a 5,2 mil triângulos, 22 ossos e textura de 512 px (300 a 570 KB). O desenho da arma soma 1 draw call por atirador.
- `variantOf` agora também sorteia atirador e franco-atirador (mesmo id, mesmo rosto no servidor e no cliente online).
- Ainda falta: poderes especiais (onda de choque do Warrok), mais modelos de saltador por estilo e conferir em aparelho real que a soma continua em 60 FPS.
