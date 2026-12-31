# Relatório da Arena de Heróis (branch `feat/performance-opcoes`)

Branch enviada ao GitHub. `main` e `develop` seguem em `4f5ed44`, sem merge.
Validação final: `tsc` sem erro, lint com 0 erros (24 avisos antigos), 391 testes passando, `npm run build` ok.

## 1. O que foi feito

### Golpe rápido universal (F)
- Os 4 heróis têm golpe corpo a corpo na tecla F (a tecla é remapeável).
- Dano, alcance e recarga por herói: Capitão 45/3,0 m/1,1 s, Thor 45/3,0/1,1, Homem de Ferro 40/2,8/1,0, Aranha 38/3,2/0,9.
- Há hitstop de 35 ms, animações alternadas de soco e chute, som de golpe e de impacto, indicador "Golpe" na HUD e linha no painel de controles.
- O modo online também reconhece o F.
- Bots não usam o F.

### Capitão América
- Material fosco no uniforme (trama de tecido), couro marrom, vermelho tático escuro e escudo de metal escovado com estrela prateada.
- Passiva nova: Absorção de Vibranium. A energia cinética vem do dano bloqueado.
- Reflexo perfeito: janela de 0,35 s, devolve projéteis a 1,6x, hitstop de 45 ms.
- Guarda: 5 s, reduz 80% do dano, cobre 150° à frente, corta os efeitos de controle pela metade. Ao soltar, libera a Descarga Cinética (cone de 6,5 m, 40 a 75 de dano).
- Golpes 48, 52 e 64. Escudo (Q) 70 com ricochete 48 a 14 m. Investida (Shift) segue a mira em 3D, 55 de dano, derruba por 1,2 s. Grito (E) com +25% de velocidade, 75 de escudo e devolução de 1,5 s de recarga.
- V virou Golpe Sísmico: salta, 75 de dano em 5,5 m, joga para cima e atordoa por 0,4 s. R com 185 de dano e 2,2 s de stun.
- Foram feitos os 2 ajustes de cor pedidos (estrela prateada, luvas e botas vermelhas escuras).

### Homem de Ferro
- Pintura vermelha de carro (metal 0,78, rugosidade 0,28, verniz), dourado polido e ciano emissivo que pulsa com as cargas.
- Passiva Reator Adaptativo: 3 cargas e o próximo tiro vira um disparo perfurante de 42 de dano.
- Botão direito converte dano em carga e solta um pulso de 15 de dano a 3,5 m.
- Shift pode ser desligado à mão e acelera a recarga do combustível. Superaquecer causa queda forçada e impacto de 30 de dano em área.
- V segura até 0,6 s para travar em até 4 alvos e distribui os mísseis. R (Unibeam) gira para a mira a até 1,3 rad/s e tem anéis concêntricos.
- Som novo para cada ação, com áudios Kenney de ficção científica.

### Homem-Aranha
- Traje de malha hexagonal fosca (metal 0,08, rugosidade 0,72), teias em relevo acetinadas, lentes brancas nítidas.
- Sentido Aranha: quem mira em você (a menos de 28 m) dá +12% de velocidade por 1,5 s. Golpe corpo a corpo no ar causa +25% (34 vira 42,5; F vira 47,5) e derruba um pouco o alvo.
- Combo de Enredamento: 3 teias enredam. O próximo golpe corpo a corpo ou o Estilingue causa +20 garantidos e estoura a teia.
- Shift: apertar Pulo no meio ou no fim do balanço solta o fio com impulso para a frente e para cima (7 m/s e +8,5 m/s). O salto duplo não é gasto.
- V: a armadilha gruda onde a mira acertar (chão, parede ou pilar, até 26 m). Dispara a 3,5 m, puxa o inimigo para o centro, causa 30 de dano e prende por 1,5 s.
- R: 150 de dano e 2 s de prisão (antes 240 e 2,8 s). Puxa de leve os inimigos antes de prender, a até 11 m.

### Thor
- Armadura de aço escuro escovado (metal 0,85, rugosidade 0,30), pele fosca, capa de tecido pesado sem brilho.
- Passiva: cada arco de corrente causa Eletrizado por 3 s. Acertar um Eletrizado com martelada, Golpe Trovão (V) ou Voo (Shift) detona: +20 de dano em área e +15 de escudo para o Thor.
- Botão direito: o raio elétrico cresce com o dano absorvido. Soltar antes do fim dispara uma onda de 35 de dano a 4,5 m.
- Q: o martelo atravessa inimigos (60 na ida) e Q de novo chama de volta na hora. A volta causa 40 e puxa levemente o alvo.
- Shift deixa uma trilha elétrica no chão que Eletriza quem tocar.
- R: 200 no centro (antes 320, como você pediu) e deixa uma cratera rúnica por 3 s com 14 de dano por segundo, que também Eletriza.

### Mapa fixo por modo
- O seletor de mapa foi removido da tela de modos.
- Cada modo usa sempre o mapa dele: Treino, Duelo, 2v2, Dominação, Caos e Horda. Salas online também.
- O parâmetro `?mapa=` só funciona em desenvolvimento, para a auditoria de desempenho. Em produção é ignorado.
- Teste novo garante que o mapa passado na configuração é ignorado.

### Som ao passar o mouse
- O som repetia quando o cursor passava entre elementos do mesmo botão. A causa era o `pointerout` zerando o controle ao mover entre filhos do botão.
- Agora há um guard: o mesmo botão só toca de novo depois de uma saída real, com 120 ms de pausa global e ignorando toque.
- 4 testes novos.

### Performance
- Resolução máxima: Desempenho 1,0, Médio 1,25, Alto 1,5. Nunca 2x ou 3x.
- Escalador dinâmico: abaixo de 55 FPS por mais de 1,5 s a escala interna cai 10% por vez, até 0,75x. Com 58 FPS ou mais por 3 s ela volta 5% por vez. Tem histerese e ignora engasgos isolados (4 testes).
- Sombra a 15 Hz (Desempenho), 20 Hz (Médio) e 30 Hz (Alto). Mapa de sombra de 512, 1024 e 1024.
- Bloom (brilho) só no Alto, em meia resolução, com limiar 0,88.
- A `PointLight` do pódio foi removida. Nenhum mapa usa `PointLight`.
- O lobby usa resolução máxima 1,25 e desenha a 10 quadros por segundo quando Opções, modos ou social cobrem a tela.
- Já existia: animação a 30 Hz para quem está a mais de 20 m, e a 10 Hz fora do enquadramento.
- Gancho `__arenaGame.stats()` e `__lobbyStats()` para auditar o renderer.

## 2. Benchmark (Playwright, preset Alto, 1280x720)

O navegador usa GL por software, então os milissegundos por quadro valem só como comparação entre cenas e não mostram o FPS real de um aparelho. As contagens de draw calls, geometrias e texturas são reais.

| Cenário | Draw calls (média / pico) | Triângulos (mil) | Geometrias | Texturas | Programas | Crescimento em 15 s |
|---|---|---|---|---|---|---|
| Lobby | 50 / 50 | 38 | 50 | 25 | 19 | 0 / 0 |
| Treino (Sala de Simulação) | 161 / 227 | 71 | 95 | 40 | 41 | 0 / 0 |
| Duelo / Santuário | 129 / 194 | 263 | 88 | 58 | 45 | +3 / 0 |
| 2v2 / Heliporto | 138 / 154 | 333 | 73 | 73 | 47 | +35 / +3 |
| Dominação / Cidade Neon | 175 / 199 | 595 | 87 | 91 | 51 | +53 / +6 |
| Caos / Bifrost | 166 / 319 | 341 | 127 | 73 | 51 | +21 / +3 |
| Horda / Praça Velha | 198 / 225 | 346 | 110 | 78 | 60 | 0 / 0 |

A contagem de draw calls soma todas as passadas do quadro (sombra, bloom e cena). Zero `PointLight` em todos os cenários.

Teste de platô em Dominação, por 96 s: as geometrias foram de 139 para 194, com degraus quando um efeito aparece pela primeira vez, e depois ficaram estáveis em 194. A leitura é criação preguiçosa de efeitos, não vazamento, mas só observei 96 s.

## 3. Problemas conhecidos e limites
1. **Meta de 80 a 120 draw calls não atingida.** O Alto fica em 130 a 200 (pico de 319 no Bifrost). Não mesclei os cenários nem passei peças repetidas para `InstancedMesh`. A Praça Velha já usa instâncias. O próximo ganho está nos demais mapas e nos personagens (cada herói tem vários materiais).
2. **60 FPS não foi medido.** Sem GPU aqui, só medi estrutura (calls, texturas, geometrias). O escalador age sozinho no aparelho real, mas o resultado precisa ser visto no seu celular ou PC.
3. **Bug que eu mesmo introduzi e corrigi:** o verniz do Homem de Ferro quebrava o carregamento do herói (`MeshPhysicalMaterial.copy` com fonte não física). Foi corrigido e testado no navegador. Não há teste automatizado para esse caminho (exige WebGL).
4. **Unibeam: 180 ou 330?** O texto da ficha diz 180 de dano, mas o código sempre deu 330. Mantive 330 e não nerfei. Preciso da sua decisão.
5. **Bots não usam o F**, e o controle por toque ainda não tem botão de golpe rápido.
6. **Bloom com limiar 0,88** pode apagar o brilho ciano mais fraco do Homem de Ferro. Não vi isso na tela.
7. **Visuais conferidos só em parte.** Vi na tela o Capitão e o Thor no lobby. Não conferi em combate os efeitos novos do Thor (trilha, cratera, onda) nem a armadilha do Aranha em parede.
8. **Materiais por zona de cor.** Como o atlas é uma textura só, "vermelho da luva" e "vermelho das listras" compartilham o mesmo ajuste (no Capitão), e as zonas do Thor foram calibradas só olhando o lobby.
9. **O texto do aviso de sala online** ("O Host mudou o mapa") ainda existe no código, mas nunca dispara agora.
10. **Eventos sem som exclusivo:** a trilha do Thor não tem som, e a armadilha do Aranha tocando na parede usa o mesmo som do chão.

## 4. Melhorias possíveis
- Mesclar geometrias estáticas por mapa e usar `InstancedMesh` para colunas, grades e vegetação, para chegar a 80 a 120 chamadas.
- Combinar os materiais de cada herói para reduzir os programas de shader (41 a 60 por cena).
- Bot usando F, botão de golpe rápido no toque e um teste automatizado de carregamento de cada herói em modo headless.
- Gravar o FPS real de jogadores (já existe `perf.samples`) para calibrar os presets com dados de aparelhos reais.

## 5. PENDÊNCIAS PARA BAIXAR (ANIMAÇÃO / ÁUDIO / VFX)

**Capitão América**
- Golpe Sísmico (V): sem animação própria de salto e pancada no chão, usa a pose de arremesso. Falta `.fbx` Mixamo. Busca: "Ground Slam" ou "Standing Melee Attack Downward".
- Descarga Cinética: som reaproveitado do Kenney (metal pesado mais whoosh). Falta `.mp3`/`.ogg`. Busca (Freesound): "energy shockwave release" ou "shield bash impact".

**Homem de Ferro**
- Trava de mira (V): sem pose de "mirando em vários alvos", usa a pose do disparo. Falta `.fbx` Mixamo. Busca: "Standing Aim Overdraw" ou "Rifle Aiming Idle".
- Queda forçada por superaquecimento: usa pose de queda e som Kenney. Falta `.fbx` Mixamo. Busca: "Hard Landing" ou "Falling Flat Impact". Som (Pixabay): "heavy metal body crash".
- Salva de mísseis e pulso do escudo: sons Kenney de ficção científica, aceitáveis, sem som exclusivo. Busca (Freesound): "micro missile launch", "energy pulse shield".

**Homem-Aranha**
- Pulo de soltar o balanço: usa o giro acrobático existente. Falta `.fbx` Mixamo. Busca: "Jump Over" ou "Parkour Flip" ou "Wall Flip".
- Armadilha na parede: sem animação de arremessar a teia no pilar nem som de grudar. Falta `.fbx` Mixamo e `.mp3`. Busca: "Throw Object" ou "Underarm Throw"; som: "sticky splat", "web stick".
- Estouro da teia (webPop): usa o som de impacto de golpe. Busca (Freesound): "rope snap" ou "cobweb tear".

**Thor**
- Chamar o martelo de volta (Q de novo): usa a mesma pose de arremesso. Falta `.fbx` Mixamo. Busca: "Catch Object" ou "Reach Out Pull".
- Detonação elétrica, onda da barreira e cratera: usam os sons existentes do Thor (raio e giro do martelo). Falta som próprio. Busca (Freesound): "electric explosion burst", "electricity crackle loop".
- Trilha elétrica do Shift: sem som (seria disparado várias vezes por segundo). Busca: "electric arc loop short".
- Eletrizado (marca no inimigo): só visual. Busca: "static electricity hum".
