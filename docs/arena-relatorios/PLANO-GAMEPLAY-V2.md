# Plano de gameplay da Arena, versão 2 (substitui o plano anterior)

O Marvel Rivals fica só como régua de números e de organização. **Nada de copiar**: nomes, visuais e mecânicas são nossos, seguindo o que você pediu.
Nada foi implementado ainda. Índice: 1 Regras de design · 2 Causa do bug de movimento · 3 Pacotes de animação, efeitos e áudio · 4 Plano geral · 5 Os quatro heróis · 6 Ordem e entrega · 7 Decisões

---

## 1. Regras de design (valem para os 4 heróis)

Seu pedido em uma frase: **jogo pensado, sem bagunça e sem aleatoriedade, com habilidades que valem a pena usar, recarga que importa e ult poderosa e valiosa.** Isso vira regra:

1. **Cada herói tem 5 pilares**, e eu só dou o herói por pronto quando os 5 existirem:
   - **Ataque principal** efetivo (botão esquerdo).
   - **Defesa** (botão direito): um modo que o jogador sente e que tem custo.
   - **Passiva boa**: algo que muda como você joga, não um bônus escondido.
   - **Locomoção** (Shift): duas formas de se mover quando o herói precisa.
   - **Ult** (R): cara, poderosa e valiosa.
2. **Zero aleatoriedade em combate.** Nada de ricochete em direção sorteada, dano que varia, crítico ou espalhamento. Alvo de ricochete é sempre o mais próximo em ordem; tudo repete igual em todos os clientes.
3. **Toda habilidade tem 4 camadas:** preparo visível (telegrafia), movimento/impacto, resto na cena e resposta (som, câmera, HUD). Se faltar uma, não está pronta.
4. **Toda habilidade tem contra-jogo** claro (algo que o inimigo pode fazer).
5. **Faixas de recarga** (você pediu recargas que importem):
   | Tipo | Recarga |
   |---|---|
   | Locomoção | 5–8 s |
   | Utilidade | 8–12 s |
   | Poder | 12–16 s |
   | Modo/estado (Overdrive do Homem de Ferro) | ~18–20 s |
   | Defesa | Sem recarga enquanto íntegra; quebrou ou acabou, 4–6 s |
   | **Ult** | **100% de carga, em ~100–120 s de combate ativo** |
6. **Ult como momento:** nome na tela, aviso para o time inimigo, 0,5 s de preparo legível, efeito que muda a luta (controle de área ou explosão grande) e janela clara de resposta.
7. **Hitbox e animação batem.** O dano acontece no quadro do golpe, não antes nem depois.

---

## 2. O bug de movimento: causa e conserto

Li `lib/arena/render/locomotion.ts` e os vfx do Capitão e do Thor. A causa provável é esta:

- O jogo anda com **um clipe de "andar" e um de "correr" para frente**. Para diagonal e ré, `applyLoco` **gira o corpo em 55% do ângulo** e **gira os vetores dos braços na direção contrária** (`ARMS ... rotY(v, -psi)`), num truque procedural.
- Só que quando o braço vem de um clipe (Capitão e Thor, com `o.arms = 0`), esse giro **não vale para o braço**, e o escudo e o martelo são posicionados à parte (escudo "no lado de fora do antebraço" em `bastiao.vfx.ts`; martelo em `hammerGrip.ts`). Resultado: **a mão vai para um lado e o objeto para outro** na diagonal. É exatamente o que você descreveu.

Conserto de verdade (é a Tarefa M do plano geral):
1. **Locomoção por clipes em 8 direções** (frente, trás, esquerda, direita e as diagonais por mistura de dois clipes), em vez de girar o corpo. Os clipes já estão no disco (Mixamo, pastas `locomotion/` e `magic/`) e só não foram "assados" no `clips.json`.
2. **Camada de mira no tronco:** a coluna gira para onde você mira, e os braços herdam esse giro (como no mundo real). Some o truque de girar braço.
3. **Soquetes de mão:** escudo e martelo presos ao osso da mão/antebraço com uma posição fixa (por herói), sem conta no espaço do mundo. Se o osso vai, o objeto vai junto.
4. **Teste automático de "olho perfeito":** uma página de teste (só em desenvolvimento) que faz cada herói andar e correr nas **16 direções**, tira capturas de cada passo e **confere que a distância e o ângulo entre mão e objeto não mudam**. Se mudar, o teste falha. Você recebe as folhas de contato (grade de capturas) de cada herói para aprovar.

---

## 3. Pacotes de animação, efeitos e áudio

### 3.1 O que já temos no disco e ainda não usamos (Mixamo, só local, fora do git)
O `tools/anims/converter.mjs` + `selecao.json` transforma esses FBX em clipes. Hoje só 40 foram assados. **Sobra muita coisa boa:**

| Pacote (pasta) | O que tem | Uso no plano |
|---|---|---|
| `locomotion/` | andar, correr, strafe esquerda/direita, giros de 90º, pulo, idle | base para as 8 direções |
| `magic/` | andar/correr em **4 direções** (frente, trás, esquerda, direita), sprint, agachado, **bloqueio (início, parado, fim, reação)**, ataques mágicos de 1 e 2 mãos, conjuração em área, reações a golpe por direção, mortes por direção, pulo e pouso | 8 direções de todos; **defesa do Capitão (bloqueio)**; ataques e ults de Thor e Homem de Ferro |
| `sword_shield/` | andar, correr, **strafe**, **bloqueio**, golpes, chute, "power up", impacto, morte, pulo, agachar, giro de 180º | **locomoção e combate do Capitão com escudo** |
| `capoeira/` | ginga (frente, trás, lateral), esquivas, rasteiras, armadas, "au", meia-lua, martelo, macaco | **estilo do Homem-Aranha**: postura de combate ágil, esquiva, chutes giratórios |

### 3.2 O que não temos e precisa baixar (você precisa baixar, eu não tenho acesso ao Mixamo)
Mixamo exige login. Os nomes abaixo são **candidatos**; confirme na busca do site porque o catálogo muda:
- **Homem-Aranha (escalada):** algo como *"Climbing Up Wall"* e *"Climbing Down Wall"* (nomes vistos em bibliotecas parecidas, não confirmados no Mixamo), mais *"Hanging Idle"* e um salto de parede. Se não achar, faço a escalada **por código**: quatro apoios espalhados na parede, ciclo de mãos e pés alternados (já temos o sistema de poses por vetores de osso).
- **Homem-Aranha (ataques):** socos e chutes voadores, e uma queda de impacto. Opcional, porque a capoeira cobre boa parte.
- **Homem de Ferro (voo):** poses de flutuar e de voo inclinado. Se não houver, uso o que já existe (voo procedural com inclinação).
- **Capitão e Thor (força):** golpe de martelo por cima, arremesso com as duas mãos. Opcional; os arremessos já saem por pose de código.

### 3.3 Efeitos visuais (VFX)
- **Já temos** um conjunto próprio de efeitos por código (`*.vfx.ts`, ~600 a 900 linhas cada), mas alguns são fracos (teia do Aranha parece bala).
- **Pacotes grátis (CC0) que servem, para baixar e conferir os arquivos:**
  - [Particle Pack, Kenney](https://kenney.nl/assets/particle-pack): 80 sprites de fumaça, faísca, fogo, magia, eletricidade.
  - [Smoke Particles, Kenney](https://kenney.nl/assets/smoke-particles): fumaça e explosões.
  - [Lightning Sprite Texture](https://opengameart.org/content/lightning-sprite-texture), [lightning](https://opengameart.org/content/lightning), [Plasma Electric Effect Animations](https://opengameart.org/content/plasma-electric-effect-animations), [Shield Sprite](https://opengameart.org/content/shield-sprite): raios, plasma e escudo de energia.
  - Cada arquivo tem a sua licença; confiro **um por um** antes de colocar no projeto e guardo a origem em `docs/CREDITS-ARENA.md`.
- **Referências de código já no repositório (`_refs/`):** `three-quarks` (sistema de partículas), `sketchbook` e `ecctrl` (locomoção com mistura de clipes). Só leitura; eu **não** adiciono dependências novas sem você pedir.

### 3.4 Áudio
Camadas por habilidade (preparo, impacto, resto) usando o sistema `snd` que já existe. Pacotes CC0 do Kenney para complementar, conferindo licença arquivo a arquivo.

---

## 4. Plano geral

Cada item vira um commit na branch `feat/gameplay-rivals` (a partir de `feat/performance-opcoes`). Tamanhos: P, M, G.

| # | Tarefa | Tam. | Resultado |
|---|---|---|---|
| M1 | **Locomoção em 8 direções** (assar clipes, mistura por direção, tronco que segue a mira, sem giro de braço) | G | andar, diagonal, ré e correr sem bug |
| M2 | **Soquetes de mão** para escudo, martelo e demais objetos | M | objeto nunca solta da mão |
| M3 | **Página de teste de locomoção** e folhas de contato de cada herói | M | você aprova o "olho perfeito" |
| M4 | **Velocidade por direção:** frente 100%, lateral 92%, ré 85%; diagonal sem ganho extra | P | movimento justo e legível |
| G1 | **Habilidades com cargas** (genérico, testado) | M | base para Aranha e Thor |
| G2 | **Vida bônus** (decai, azul na barra) | M | Overdrive, Grito, ult do Capitão |
| G3 | **HUD novo** (vida com número, habilidades com recarga em número, ult com %, cargas perto da mira) | G | mais leitura, no nosso estilo |
| G4 | **Câmera colada**: 3,0 m, ombro direito, opções Perto/Padrão/Longe, convergência da mira com o raio da câmera | G | herói grande na tela, tiro certo |
| G5 | **Ult como momento** (nome, aviso ao inimigo, câmera) e **resposta de acerto** | M | peso e leitura |
| G6 | **Equilíbrio base** (vidas, velocidades, carga de ult, metas de abate) com testes | M | partidas justas |
| G7 | **Treino:** recargas rápidas e zerar cargas | P | testar o kit rápido |
| G8 | **Desempenho:** custos dos novos efeitos nos 3 níveis de qualidade | P | sem queda de FPS |

Definição de pronto de cada etapa: `tsc`, lint, testes, `npm run build`, capturas em PC, celular deitado e retrato, e relatório do que mudou. **Revisão sua antes da próxima.**

---

## 5. Os quatro heróis

Para cada um: o que fica, o que muda, o que sai, e o kit alvo (números iniciais, calibrados em partida).

### 5.1 Capitão América — tanque de perto (não atira de longe)

**Papel:** linha de frente. Dano em área de perto, derruba voadores, **escudo é o melhor do jogo**.

| Pilar | Habilidade | O que faz |
|---|---|---|
| Ataque | Botão esquerdo: **Combo de Escudo** (3 golpes) | 48 / 52 / 64, arco frontal de 120º, finalizador com onda. Golpes em cone, com alcance claro. |
| **Defesa** | Botão direito: **Muralha de Vibranium** | Escudo erguido com **animação nítida de bloqueio** (clipe `sword_shield block` + giro do escudo para a frente). **Qualquer projétil causa 10% do dano**; área e corpo a corpo, 40%. O escudo tem **300 de integridade** e **vai rachando em 3 estágios** (75%, 50%, 25%, com rachaduras e brilho que mudam). **Se quebrar:** estilhaços, atordoa o Capitão 0,5 s e ele **fica 6 s sem escudo**; volta com 50% da integridade. **Sem quebrar:** regenera 35/s depois de 2 s sem apanhar. Anda mais devagar com o escudo erguido (-30%). **Defesa no tempo certo (0,35 s iniciais):** devolve o projétil (reflexo perfeito, já existe). |
| **Passiva** | **Absorção de Vibranium** | O que o escudo barra carrega a Energia Cinética. Cheia, o 3º golpe do combo solta uma **onda de 90 de dano em 6 m**. Faz o Capitão querer apanhar no escudo e responder. |
| Habilidade | Q: **Arremesso de Escudo** | Ricochete de **3 alvos em ordem de distância** (sem sorteio): 70 no primeiro e 48 em cada ricochete. **Derruba voadores** por 1,5 s. Recarga 6 s. Com o escudo fora, a Muralha fica indisponível até ele voltar: decisão real. |
| Locomoção | Shift: **Salto de Supersoldado** | 14 m na direção da mira (inclui para cima), escudo à frente, 55 de dano, **derruba quem está no ar**. 7 s. |
| Em área | V: **Golpe Sísmico** | Bate o escudo no chão: 75 em 5,5 m, joga para o alto 0,4 s, destrói projéteis. 9 s. |
| Utilidade | E: **Formação** | Você e aliados em 12 m ganham velocidade e escudo extra; em partidas sem aliados, só você. 12 s. |
| **Ult** | R: **Liberdade Inabalável** | Prepara (0,5 s), **investe 16 m imune a controle**, empurra quem estiver na frente (40) e **fecha com pancada de 130 em 7 m que lança para cima**. Depois, **8 s de "Escudo Eterno"**: integridade infinita, +120 de vida bônus, **arremessos sem recarga com 4 ricochetes**, aliados em 12 m com +30% de velocidade e -25% de dano. |

**Sai:** "-80% de dano frontal" do escudo (vira integridade), "Justiça de Vibranium" como ult (passa a ser o Q).
**Animação (pacote `sword_shield` + `magic`):** bloqueio (início, parado, fim), reação a impacto por direção, andar/correr/strafe com o escudo à frente, avanço, pancada no chão. **Efeito:** rachaduras que crescem na face do escudo, estilhaços ao quebrar, onda tricolor na ult.

### 5.2 Homem-Aranha — mobilidade, assassino, atira teia

**Papel:** assassino ágil. O movimento já é bom, vai ficar **melhor ainda**.

| Pilar | Habilidade | O que faz |
|---|---|---|
| **Ataque (melhorado)** | Botão esquerdo: **Teia Rápida** | Fio de teia **fino e visível** que sai da mão (alternando as duas), 3,2 tiros/s, 16 de dano, 28 m. **Cada acerto aplica "Enredo"**: 7% de lentidão por pilha, até 4 pilhas por 4 s; com 4 pilhas, **prende o alvo 0,8 s** (uma vez a cada 6 s por alvo). Resultado: alvo preso é alvo morto, **sem ficar preso para sempre**. |
| **Defesa** | Botão direito: **Reflexo Acrobático** | **Esquiva direcional** de 0,35 s sem dano (clipes de capoeira: esquiva e armada), com contra-teia automática. 2 cargas, 6 s por carga. |
| **Passiva (nova)** | **Aderência** | Troca "Sentido Aranha". Encostado em parede, segurar o pulo **cola na parede**: sobe a 4 m/s, desliza, **salta da parede com impulso**. **Fôlego de 3 s** (não é infinito), recupera no chão e ao pousar em teto/plataforma. Pode atirar colado. **Animação própria** (mãos e pés espalhados, ciclo de escalada). Depende de achar parede vertical; vou usar as caixas de terreno que já existem para detectar. |
| Controle | Q: **Casulo de Teia** | 40 de dano e 65% de lentidão por 2 s; **marca** o alvo por 3 s. 7 s. |
| Entrada | E: **Estilingue Aranha** | Puxa você até o alvo e dá chute giratório em área (55); contra marcado, +25. 8 s. |
| **Locomoção (melhor)** | Shift: **Balanço de Teia** | 4 fios, 3,5 s por fio, 30 m. **Fio esticado de verdade** (vibra ao grudar, some ao soltar), mantém a velocidade ao soltar, **soltar com o pulo dá impulso extra**, pouso suave. |
| **Utilidade (nova)** | V: **Campo de Teia** | Troca "Armadilha". Cápsula de teia explode em **área de 5 m por 5 s**: **55% de lentidão, impede de voar** (Homem de Ferro e Thor perdem a vantagem) e **marca quem entra**. Controle de área útil para quem joga de longe e para fugir. 14 s. |
| **Ult** | R: **Teia Total** | Salta girando e **solta dezenas de fios em 360º**: 150 de dano em 10 m, **puxa** de leve quem está perto e **prende ao chão por 2 s**; enquanto gira, não leva dano. Depois dá +25% de velocidade por 3 s para a fuga. |

**Sai:** Sentido Aranha (passiva), Armadilha de Teia (V).
**Teia nova (a pior hoje):** primitiva de "fio" no `render/` (linha fina que cresce até o ponto, ondulação inicial, vibração ao grudar, respingo de teia no impacto), usada em tiro, balanço, casulo e ult. Mira com marca vermelha quando há ponto de ancoragem.
**Animação (pacote `capoeira` + `locomotion` + escalada):** ginga como postura de combate (frente, ré, lateral), esquiva, chute giratório do Estilingue, escalada. A escalada é o único clipe que provavelmente precisa ser baixado (3.2).

### 5.3 Thor — tiros com ideia, sem corpo a corpo

**Papel:** atirador de tempestade. **Todos atiram de longe**, o raio é o principal.
**Ideia central: "marcar, eletrizar, detonar".** Os raios acumulam **Carga Estática** no alvo, e as habilidades **detonam** a carga para causar muito mais dano. Dá ritmo e escolha, sem aleatoriedade.

| Pilar | Habilidade | O que faz |
|---|---|---|
| Ataque | Botão esquerdo: **Raio do Mjölnir** | Raio rápido à distância (28 m), 2,6 tiros/s, 24 de dano. **Cada acerto soma 1 pilha** de Carga Estática no alvo (até 3, por 4 s). A cada 3 acertos, **arco em cadeia** para até 2 inimigos a 6 m (já existe). |
| **Defesa** | Botão direito: **Barreira de Tempestade** | Gira o Mjölnir à frente (clipe de conjuração em área + giro do martelo): bloqueia 65% do dano frontal por até 2,5 s e queima quem encosta. **Quanto mais barra, maior a onda ao soltar** (35 a 90). Animação do martelo girando firme na mão. |
| **Passiva** | **Condutor de Tempestade** | Cada pilha em inimigo próximo dá a você +3% de velocidade (até +9%). **O Mjölnir carrega visualmente** com a energia (brilha e solta faíscas). Ele quer manter os inimigos eletrizados. |
| Poder | Q: **Arremesso do Mjölnir** | Lança em linha reta, atravessa, volta à mão (chamar de volta com Q). 60 de dano na ida e 40 na volta. **Detona** as pilhas dos atingidos: **+30% por pilha**. 7 s. |
| Utilidade | E: **Campo Eletromagnético** | Aura de 5 m por 3 s: 25/s, repulsão e **derruba quem voa** (Homem de Ferro e Aranha de campo). Aplica 1 pilha por segundo. 10 s. |
| **Locomoção** | Shift: **Voo do Martelo** | Arrancada longa em linha reta, trilha de eletricidade no chão que **eletriza (1 pilha) e dá 45 de dano**. 7 s. |
| Em área | V: **Golpe Trovão** | Relâmpago do céu com **aviso de 0,6 s no chão**, 75 em 4 m e **detona pilhas** (+30% cada). 8 s. |
| **Ult** | R: **Despertar do Trovão** | Ergue o Mjölnir por 0,6 s, **sobe com raios do céu** e desaba como meteoro: **200 no centro**, raios em área, cratera elétrica por 3 s, **detona todas as pilhas** e atordoa. Aviso de impacto no chão (0,6 s) para o inimigo reagir. |

**Sai:** a ideia de martelo corpo a corpo que eu tinha proposto antes (você descartou), e a vantagem do golpe colado (fica só como o que o 3º raio faz perto).
**Animação (pacote `magic` + giro do martelo):** disparos de 1 mão, conjuração em área para a barreira, arremesso e recebida do martelo. **Efeito:** raio com ramificação (usa as texturas CC0 de relâmpago), anel de carga na cabeça do martelo por pilha.

### 5.4 Homem de Ferro — atirador aéreo, melhora tudo

**Papel:** atirador de ar. O que está bom fica; o fraco vira bom.

| Pilar | Habilidade | O que faz |
|---|---|---|
| Ataque | Botão esquerdo: **Tiros Repulsores** | Mais cadência e **alternando as mãos** com recuo, projétil com explosão pequena (22 + 8 em 2 m; era 28, reduzido a pedido do Lucas). Cada 3º tiro é duplo. |
| **Defesa** | Botão direito: **Escudo de Energia** | Cúpula hexagonal ao redor: **-60% de dano por até 3 s**, absorver dano soma Sobrecarga, **solta um pulso ao final** com empurrão proporcional ao que absorveu (é o antigo Pulso Repulsor, agora integrado). |
| **Passiva** | **Reator Adaptativo** | Sobrecarga: **+8% de dano por carga, até 3**, cargas por acerto e por absorção no escudo. No ar, as habilidades recarregam 35% mais rápido (já existe). |
| **Poder (era fraco)** | Q: **Canhão de Palma** (troca "Rajada Repulsora", que não tinha sal) | **Carregável**: segurar 0,2–1,0 s e soltar. De 40 a 120 de dano, **atravessa**, derruba voadores (Homem de Ferro vs Homem de Ferro). 6 s. Dá habilidade: carregar vale mais. |
| **Estado (era fraco)** | E: **Modo Overdrive** (troca "Pulso Repulsor", o pulso passou para o escudo) | 8 s: **+30% de cadência e dano**, combustível de voo infinito, +100 de vida bônus; cada abate soma 1,5 s. 18 s de recarga. É o "momento" do herói. |
| **Locomoção** | Shift: **Voo Supersônico** | Mais combustível (4 s), **pairar** (parar no ar) e arrancada. Rastro dos propulsores, inclinação do corpo conforme a direção. |
| Poder | V: **Micro-Mísseis com Trava de Mira** | Mantém (já é bom): trava em até 4 alvos, 4 x 20. 12 s. |
| **Ult** | R: **Unibeam Máximo** | Carga de 0,7 s e feixe de 3 s com **180/s**, varrendo; **durante o feixe, imune a controle e -50% de dano**; termina com explosão na ponta de 80 de dano em 5 m. |

**Sai:** Rajada Repulsora (Q antigo) e Pulso Repulsor (E antigo), as duas "sem sal".
**Animação:** recuo dos braços no tiro, carga do Canhão de Palma na mão, pose de pairar, voo inclinado, braços abertos no Unibeam. **Efeito:** brilho do reator no peito, propulsores com chama que mudam com a velocidade, feixe com anéis de choque (já existem).

### 5.5 Matriz de conferência (os 5 pilares)

| | Ataque | Defesa | Passiva | Locomoção | Ult |
|---|---|---|---|---|---|
| Capitão | Combo de Escudo | Muralha (integridade, quebra) | Absorção de Vibranium | Salto de Supersoldado | Liberdade Inabalável |
| Aranha | Teia Rápida + Enredo | Reflexo Acrobático | **Aderência (parede)** | Balanço de Teia | Teia Total |
| Thor | Raio + Carga Estática | Barreira de Tempestade | Condutor de Tempestade | Voo do Martelo | Despertar do Trovão |
| Homem de Ferro | Tiros alternados | Escudo + Pulso | Reator Adaptativo | Voo + Pairar | Unibeam Máximo |

---

## 6. Ordem e entrega

1. **Movimento (M1 a M4)** primeiro: é o que você mais sente e o bug do Capitão e do Thor. Entrego **folhas de contato** de cada herói em 16 direções para você aprovar.
2. **Fundações (G1, G2) e HUD/câmera (G3, G4)**, depois **ult e acerto (G5), equilíbrio (G6), treino (G7), desempenho (G8)**.
3. **Heróis, um por vez:** Capitão → Thor → Homem de Ferro → Homem-Aranha (o Aranha por último porque depende da teia nova, das cargas e da escalada).
4. **Cada herói entrega:** kit completo com testes, animações e efeitos novos, bots usando os poderes novos, textos e ícones atualizados, capturas e um **vídeo-resumo em capturas por quadro** (preparo → impacto → resto) de cada habilidade, para você ver o visual.
5. Em todas: `tsc`, lint, testes, `npm run build`. **Merge em `develop`/`main` só com seu OK.**

### Riscos que eu vejo
- **Aderência na parede (Aranha)** depende de detectar paredes verticais; vou começar pelos mapas com parede (conferir em todos os 5).
- **Escalada**: sem clipe, a pose por código pode ficar menos fluida do que um clipe real. Peço o download se você quiser o melhor resultado.
- **Mira com câmera colada**: mudança sensível no tiro; teste de convergência por distância.
- **Efeitos novos** pesam; cada um entra com versão para qualidade baixa.
- **Rede:** todo estado novo (cargas, integridade do escudo, pilhas) tem que ir no protocolo e na réplica; testo com 2 clientes simulados.
- **Bots e Horda:** precisam entender os poderes novos e o equilíbrio muda.

---

## 7. Decisões que dependem de você (minha recomendação em todas: sim)

1. **Aderência** do Aranha como passiva (com fôlego de 3 s). Se não gostar do fôlego curto, aumento.
2. **Campo de Teia** como o V novo do Aranha (controle de área e anti-voo).
3. **Carga Estática** (marcar, eletrizar, detonar) como identidade do Thor.
4. **Capitão sem "-80%"**: escudo com integridade, rachaduras e quebra de 6 s.
5. **Ult do Capitão:** Liberdade Inabalável (investida + pancada + 8 s de Escudo Eterno).
6. **Homem de Ferro:** Q vira Canhão de Palma carregável e E vira Overdrive; o Pulso passa para o escudo.
7. Você baixa os clipes de escalada no Mixamo (ou aceita a pose por código).
8. Câmera colada padrão em 3,0 m, ombro direito, com opção na tela de Opções.
