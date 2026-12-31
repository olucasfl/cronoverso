# Relatório: reformulação de gameplay da Arena com o Marvel Rivals como referência

Projeto: `olucasfl/cronoverso` (Arena). Base de comparação: fichas oficiais do Marvel Rivals e guias.
Este arquivo é só de trabalho (fica em `.claude/shots/`, fora do commit).

## 0. O que eu consegui e não consegui ver (honesto)

- **Li as fichas oficiais** de Homem de Ferro, Homem-Aranha, Capitão América e Thor em marvelrivals.com: vida, dano, alcance, recarga, custo de ultimate, mecânicas especiais. Os números abaixo vêm dali.
- **Imagens:** só consegui as artes oficiais de retrato e os ícones de habilidade (o site não tem print de partida). Elas servem para identidade visual, não para câmera, HUD ou efeitos.
- **Gameplay em vídeo:** não consigo assistir. Câmera, ritmo de combate e "feeling" eu estimo por texto de guias e pelo que sei do jogo. Onde for palpite, marquei **[validar]**: vamos ajustar jogando, com um controle na tela de opções.
- Números de guias de terceiros divergem entre patches (ex.: bônus de vida do Armor Overdrive, 50 ou 100). Usei a ficha oficial como verdade e os guias só para contexto.
- Não vamos copiar nomes, arte ou texto do jogo. Usamos os números e a estrutura (recursos, recargas, papéis) como régua de balanceamento; as habilidades continuam com nome e visual nossos.

## 1. Como a Arena está hoje

| Herói (Rivals) | Vida hoje | Vida no Rivals | Velocidade hoje | Rivals |
|---|---|---|---|---|
| Homem de Ferro | 250 | 250 | 7,5 | 6 m/s (voa) |
| Homem-Aranha | 235 | 250 | 8,6 (115%) | 6 m/s |
| Capitão América | 375 | 350 + 300 de escudo regenerativo | 7,9 | 6 m/s |
| Thor | 325 | 300 + 300 de escudo regenerativo | 7,1 | 6,5 m/s |

- Câmera: 4,4 m atrás da cabeça, ombro a 0,8 m, FOV 65 (`lib/arena/render/CameraController.ts`). Colisão com parede já existe.
- Ultimate: carga por tempo (0,6 por segundo), dano (17,5% por 100), bloqueio, abates e orbes (`core/constants.ts`).
- Os 4 heróis têm o mesmo molde de teclas: botão esquerdo, direito, Q, E, Shift, V, R (ult) e F (golpe rápido).

## 2. Etapa 1: geral (afeta os 4 heróis)

| # | Mudança | Por quê |
|---|---|---|
| 1.1 | Câmera mais perto: 4,4 m → 3,2 m, com opção "Distância da câmera" (Perto / Padrão / Longe) e ombro alternável (D/E). **[validar]** | O Rivals usa terceira pessoa colada no ombro. Perto dá peso aos golpes e deixa o herói grande na tela. |
| 1.2 | Câmera "de ação": puxa 0,3 m para trás e abre FOV ao usar ultimate e ao voar/balançar; trava de leve no alvo marcado. | Ult precisa parecer evento. Hoje só treme. |
| 1.3 | **Vida bônus** como mecânica comum: barra amarela por cima da vida, decai com o tempo, não cura. | O Rivals usa isso em quase todo kit (Armor Overdrive +100, Hammer Throw +75, Thorforce +50 por ponto, ult do Aranha +250). Hoje só o Capitão tem algo parecido (escudo do Grito). |
| 1.4 | Ultimate vira evento: nome da ult na tela ao ativar, 0,4 s de câmera cinematográfica, barra de carga com brilho ao chegar a 100%, som próprio de "ult pronta". | Imersão e leitura para quem está do outro lado. |
| 1.5 | Recargas: pontos fortes passam a ser menos frequentes e mais fortes. Padrão por tipo: movimento 6–8 s, controle 8–12 s, "estado" (modo de poder) 18–22 s, ult por energia. | Você pediu cooldowns maiores. O Rivals é assim: poucas habilidades de impacto + um "estado" de 10 s com recarga de 20 s. |
| 1.6 | Resposta de acerto: marcador de acerto por tipo (normal, crítico/ponto fraco, abate), números de dano por herói, pausa de 40 ms no impacto pesado (já existe `HITSTOP_MS`, estender), sons por camada. | Combate sem resposta parece vazio. |
| 1.7 | Painel de recargas no HUD com ícone + número, e aviso quando uma habilidade volta. | Com recargas maiores, o jogador precisa saber quando. |
| 1.8 | Equalizar velocidade de andar: todos entre 100% e 108% (hoje 95–115%). O Aranha ganha vantagem pelo balanço, não pelo andar. | O Rivals tem 6–6,5 m/s para todos; a identidade está nas habilidades. |
| 1.9 | Tempo de abate (TTK): metas por classe. Duelista (~250 HP) morre em ~1,5 s de foco; tanque tem vida + escudo regenerativo (efetivamente 600+). | Hoje o Capitão (375) e o Thor (325) são "mais vida", mas não "tanque de verdade". |

Fora do escopo desta rodada (precisa de decisão sua): curandeiros/suporte, "team-ups" entre heróis do Rivals.

## 3. Etapa 2: Homem de Ferro

Ficha oficial: 250 HP; Repulsor (35 de projétil + 45 de área, 1,67 tiros/s; a cada 3º tiro, dois repulsores de 50); Unibeam no botão direito (140/s, 25 m); os dois gastam uma energia compartilhada de 100; **Armor Overdrive** (E): 10 s, +100 de vida bônus, energia infinita, mais dano, cada abate soma 2 s, recarga 20 s; Hyper-Velocity (Shift): voo com 120 de energia; Micro-Mísseis (F): 16 x 10 de dano, 8 s; **ultimate** Q: canhão de pulso, projétil lento (25 m/s) que deixa campo de 300/s e explode com 1000, custo 3400.

Hoje: Rajada 55 (5 s), Escudo (9 s), Pulso (8 s), Voo 3 s de combustível (10 s), Mísseis com trava 4 x 20 (12 s), ult = Unibeam de 180 contínuos.

Proposta:
1. **Energia compartilhada (100):** tiro e feixe gastam, recarrega parado/no ar. Tiro vira o ataque principal contínuo, não "Q 5 s".
2. **Feixe no botão direito** (hoje é escudo) e **Estado Overdrive** na E (20 s, 10 s de duração, +100 vida bônus, energia infinita, +dano, abate soma 2 s). O Escudo de Energia sai (ou vira habilidade de F).
3. **Mísseis** em F: 16–18 mísseis de 10, recarga 8 s (6 s no Overdrive), disparados também para baixo durante o voo.
4. **Ultimate nova:** projétil lento com campo de dano ao longo do caminho + explosão final grande, no lugar do Unibeam. O Unibeam deixa de ser ult.
5. Animação/VFX: ombros e mãos acompanham a mira, recuo do repulsor, propulsores reagindo ao Shift e brilho do Overdrive no peito. Nos elementos de HUD, animar só `transform`/`opacity`.

## 4. Etapa 3: Homem-Aranha

Ficha oficial: 250 HP; soco 25 (0,37 s) e, no 3º golpe, chute 40; **Web-Cluster** (botão direito): 5 cargas, 2 s por carga, 30 de dano + **Rastreador** por 3 s (o rastreador soma 45 de dano em quem já foi marcado); **Web-Swing** (Shift): 30 m, 3 cargas, 6 s cada; **Get Over Here** (E): 8 s, puxa o inimigo (ou puxa você até ele se marcado e dá chute de 55); **Amazing Combo** (F): 70 + lança para cima, 2 cargas de 6 s; **ultimate** Q: Spectacular Spin, 8 m, 2,4 s, 15 por 0,08 s, +250 de vida bônus, lentidão que se acumula e vira atordoamento de 1,5 s, custo 2800.

Hoje: 235 HP; teia rápida de 26 m; Reflexo (6 s), Teia Pesada (6 s), Estilingue (7 s), Balanço com 5 fios (3 s), Armadilha (8 s); ult de 150 em 360º.

Proposta:
1. **Mecânica de marca (Rastreador):** a Teia Pesada marca por 3 s; golpe e Estilingue em marcado fazem dano extra. Dá o "ritmo" do herói.
2. **Combo de corpo a corpo:** 2 socos e chute no terceiro (já temos a base de golpe rápido); alcance 3–4 m.
3. **Balanço:** 3 cargas com recarga maior, alcance 30 m. Hoje 5 fios é generoso demais para o novo ritmo.
4. **Puxão** com duas versões (puxa o inimigo / puxa você até o marcado e chuta).
5. **Ult em área contínua** de 2,4 s com vida bônus (+250) e lentidão que escala até atordoar, no lugar da explosão única.
6. **Consertar o visual da teia** (hoje parece bala): fio fino que cresce do punho até o ponto, com ondulação e vibração ao grudar.
7. Vida 235 → 250 e velocidade nivelada (item 1.8).

## 5. Etapa 4: Capitão América

Ficha oficial: 350 HP + **300 de escudo regenerativo**; ataque: 2 golpes de 45 e depois arremesso de escudo de 45 com até 4 ricochetes (4 cargas); **Living Legend** (botão direito): escudo de 350 que reflete projéteis; ao soltar, recupera 50/s depois de 4 s; se quebrar, 5 s de recarga; **Energy Saw** (E): 70, 3 ricochetes, 6 s; **Liberty Rush** (F): 12 m de avanço, 30, 10 s; **Super-Soldier Slam**: 30 + lança para cima, 12 s; Shift: corrida com salto de 5 m; **ultimate** Q: Freedom Charge, +150 de vida bônus em si e +100 nos aliados, +100/s, +30% velocidade, 10 s, custo 3100.

Hoje: 375 HP; combo 48/52/64; Égide (-80% de dano frontal, 150º, 5 s); Q arremesso 70 (5,5 s); E Grito (10 s); Shift salto 14 m (6 s); V golpe sísmico 75 (8,5 s); ult atordoa 3 alvos.

Proposta:
1. **Escudo como pool de vida (350)** em vez de "-80%": quebra, recarga de 5 s, regenera depois de 4 s sem uso. Leitura clara na barra.
2. **Vida:** 350 + 300 de escudo regenerativo que recarrega fora de combate.
3. **Combo + arremesso automático** no 3º golpe (4 cargas), reaproveitando o arremesso que já temos.
4. **Avanço (F)** de 12 m com 30 de dano e **Slam do alto** (12 s) que lança para cima.
5. **Ult:** carga com escudo erguido, vida bônus alta e velocidade por 10 s (em partidas com aliados, estende aos aliados); a "Justiça de Vibranium" atual vira ataque do Q comum.
6. Parry atual (0,35 s) vira "reflexo": mantém, é bem melhor que ricochete aleatório.

## 6. Etapa 5: Thor

Ficha oficial: 300 HP + **300 de escudo regenerativo**; **Mjolnir Bash** 45, corpo a corpo de 4 m (0,6 s), recupera 1 ponto de **Thorforce** por acerto; Thorforce 3 pontos (+50 vida bônus por ponto gasto); **Storm Surge** (Shift): corrida carregada de 10–20 m; **Lightning Realm** (E): raio em área de 5 m por 4 s, 12 s de recarga; **Awakening Rune** (F): 5 s, +150 de vida, golpes viram ondas de relâmpago; **Hammer Throw** (botão direito): 50 na ida, 25 na volta, 6 s, +75 de vida bônus; **ultimate** Q: God of Thunder, sobe e cai em área de 8 m, 220 + atordoa 1 s, custo 3100.

Hoje: 325 HP, ataque de raio à distância (28 m) com golpe de martelo colado; Barreira (8 s), Arremesso do Mjölnir (7 s), Campo Eletromagnético (9 s), Voo do Martelo (7 s), Trovão (8 s), ult de meteoro (200).

Proposta:
1. **Thorforce** (3 pontos) como recurso central: golpe de martelo recarrega, habilidades gastam e dão vida bônus.
2. **Martelo no corpo a corpo como principal** (4 m, 0,6 s, 45); o raio à distância só no estado desperto.
3. **Estado desperto (F):** 5 s, +150 de vida bônus, ondas de relâmpago a distância, custa 3 pontos.
4. **Arremesso do martelo** vira botão direito (50 ida, 25 volta, 6 s, +75 de vida bônus), a Barreira deixa de ser o botão direito.
5. **Corrida carregada** (Shift): segura para ir de 10 a 20 m, empurra quem estiver no caminho.
6. **Ult:** subida, carga curta e queda com área de 8 m, atordoamento de 1 s; já temos telegrafar no chão (0,6 s).
7. Vida 325 → 300 + 300 de escudo regenerativo (item 1.9).

## 7. Riscos e o que precisa de decisão sua

1. **Trocar teclas de habilidade** muda o hábito dos jogadores (ex.: Iron Man: Escudo sai do botão direito). Recomendo: manter o molde de 8 teclas e mudar o que cada tecla faz, com texto na tela de controles.
2. **Online:** o host simula, então todo número e mecânica nova precisa entrar na simulação determinística (`core/` e `heroes/*.ts`) e nos testes (hoje 401). Cada herói novo leva testes novos.
3. **Bots e Horda** precisam saber usar os poderes novos (`core/ai.ts`) e o equilíbrio da Horda muda com a vida dos heróis.
4. **Performance:** efeitos de Overdrive, ult e feixes devem entrar nas faixas de qualidade (baixa/média/alta) já existentes. Câmera mais perto exige o herói em qualidade melhor de longe/perto.
5. **Não é cópia 1:1:** mantemos nomes e visuais próprios. Os números do Rivals são ponto de partida; vamos calibrar em partida.

## 8. Ordem e entrega

1. Etapa 1 (geral): câmera, vida bônus, HUD de recargas, ult como evento, TTK. Commit + testes + capturas.
2. Etapas 2–5 (um herói por vez): kit, números, animação/VFX, bots, testes. Um commit por herói.
3. Depois de cada etapa: tsc, lint, testes, build, capturas e relatório do que mudou. Merge para `develop`/`main` só com seu OK.

## Fontes

- Fichas oficiais: [Homem de Ferro](https://www.marvelrivals.com/20241123/41360_1195687.html), [Homem-Aranha](https://www.marvelrivals.com/20241123/41360_1195680.html), [Capitão América](https://www.marvelrivals.com/20241123/41360_1195652.html), [Thor](https://www.marvelrivals.com/20241123/41360_1195657.html)
- Guias: [Mobalytics Iron Man](https://mobalytics.gg/marvel-rivals/iron-man-guide), [Mobalytics Spider-Man](https://mobalytics.gg/marvel-rivals/spider-man-guide), [Mobalytics Captain America](https://mobalytics.gg/marvel-rivals/captain-america-guide), [Mobalytics Thor](https://mobalytics.gg/marvel-rivals/thor-guide)
