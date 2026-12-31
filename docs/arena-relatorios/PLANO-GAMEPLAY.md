# Plano de gameplay da Arena (referência: Marvel Rivals)

Base: `RELATORIO-GAMEPLAY-RIVALS.md` (números oficiais) + os 9 prints de partida que você mandou.
Nada foi implementado ainda. Este plano é o que vou executar, na ordem abaixo, com você aprovando as decisões da seção 5.

Índice: 0 Leitura dos prints · 1 Plano geral · 2 Homem de Ferro · 3 Homem-Aranha · 4 Capitão América · 5 Thor · 6 Ordem, entrega e decisões

---

## 0. O que os prints mostram (e o que muda no plano por causa deles)

| Observação nos prints | Como está na Arena hoje | Decisão |
|---|---|---|
| **Câmera colada, no ombro direito.** O herói ocupa cerca de 45–50% da altura da tela e fica à esquerda da mira. Estimo ~3 m de distância. | Câmera a 4,4 m, ombro a 0,8 m, FOV 65. O herói ocupa ~32% da altura. | Distância padrão **3,0 m** (opções 2,4 / 3,0 / 3,8), ombro 0,9 m, com troca de lado. Conta: 32% → 47% pede ~1,45x mais perto, ou seja 4,4 ÷ 1,45 ≈ 3,0 m. É estimativa, por isso a opção fica na tela. |
| **HUD enxuto:** retrato e contadores da arma embaixo à esquerda; **barra de vida larga no centro com "250 / 250"** e marcas a cada tanto de vida; **fileira de habilidades embaixo à direita** com tecla, número de cargas em cima e número de recarga em cima do ícone; **ult grande dourada com o % de carga**. | Barra de habilidades, placa de vida e arco de recursos já existem (`ui/AbilityBar.tsx`, `HealthPlate.tsx`, `ResourceArc.tsx`), com outro desenho. | Redesenhar nesse arranjo, mantendo o estilo visual da Arena (não copiar ícones nem fontes do jogo). |
| **Cargas perto da mira:** 5 ícones de teia (Homem-Aranha) e 3 martelos (Thor) aparecem logo abaixo da mira, não só na barra. | Cargas só na barra de habilidades. | Mostrar cargas ao lado da mira (cargas de teia, Thorforce, mísseis). |
| **Vida bônus em azul** no fim da barra (Thor 737 = 600 + bônus). | Só o Capitão tem "vida extra" (status `tempHp`, sem desenho na barra). | Vida bônus como mecânica comum, desenhada em azul na barra. |
| **Barra de vida do alvo flutuando sobre o inimigo, com nome e cor de time** (Doombot, Galacta bot, aliados azuis e inimigos vermelhos). | Existem placas de nome, a conferir. | Padronizar: nome + barra + vida bônus, só em quem está perto e visível. |
| **Mira pequena e discreta** (círculo, ou vermelha com X no balanço do Aranha). | Mira a conferir. | Círculo pequeno que muda de cor/forma por herói e estado (alvo marcado, balanço travado). |
| **Teia do Aranha:** fio fino e claro que sai da mão e vai até o ponto, em linha reta e esticada; prompt "Stop" para soltar. | Teia parece bala (item aberto). | Fio fino que "cresce" até o ponto e some depois do balanço (G9, H2). |
| **Cooldown em número em cima do ícone** (ex.: 18), ult com "Ultimate Charge" e o %. | Barra de recarga sem número. | Número de recarga e % de ult sempre visíveis. |
| Dica de topo: "Tweak your ability cooldowns in practice settings". | Treino sem ajuste de recarga. | Treino com opção "recargas rápidas" (G11). |

---

## 1. Plano geral (Etapa 1)

Princípio: primeiro as **fundações que os 4 heróis vão usar** (cargas, vida bônus), depois HUD e câmera, depois o "feeling" (ult como evento, acerto), por fim o equilíbrio base. Assim cada herói vira só "preencher o kit".

Branch: `feat/gameplay-rivals`, saindo de `feat/performance-opcoes` (que ainda não está na `main`). Um commit por tarefa. Nada vai para `develop`/`main` sem seu OK.

Tamanhos: P (pequena), M (média), G (grande).

### G1. Habilidades com cargas (M) — fundação
- **O quê:** modelo genérico de habilidade com N cargas, recarga por carga e número de recarga visível. Hoje `cd[key]` guarda só "segundos que faltam".
- **Como:** em `lib/arena/core/kit.ts` adicionar `charges?: Partial<Record<AbilityKey | "LMB", { n: number; max: number; per: number }>>` no estado do herói e estender `HudInfo` com `charges`. Um helper `useCharge(self, key)` / `tickCharges(self, dt)` em um arquivo novo `core/charges.ts` (puro, testável).
- **Rede:** conferir que o estado do kit viaja no `protocol.ts` (`withKit`) e é restaurado em `replica.ts`.
- **Testes:** `core/charges.test.ts` (gasta, recarrega uma por vez, não passa do máximo, recarga pausada em estado X).
- **Aceite:** Aranha (5 teias), Capitão (4 arremessos) e Thor (3 Thorforce) conseguem usar o helper sem código especial.

### G2. Vida bônus como mecânica comum (M) — fundação
- **O quê:** generalizar o `tempHp` do Capitão (já absorve antes da vida em `world.damage`) em "vida bônus" com **decaimento opcional**, teto e aviso visual.
- **Como:** `world.giveBonus(target, amount, { decay?, cap?, seconds? })` em `core/world.ts`; manter `tempHp` por baixo; evento `fx("bonus")` para o visual. Replicar via `status` (conferir `protocol.ts`).
- **Testes:** `world.test.ts`: absorve antes da vida, decai, respeita teto, não cura, sobrevive a `pierce` como já é hoje.
- **Aceite:** Overdrive, Hammer Throw, Thorforce, ult do Aranha e Grito do Capitão usam o mesmo caminho.

### G3. HUD no arranjo dos prints (G)
- **Embaixo ao centro:** barra de vida larga, número "vida / máx" em cima, marcas a cada 25 de vida, trecho azul de vida bônus, trecho de escudo regenerativo (Capitão, Thor) em outra cor.
- **Embaixo à esquerda:** retrato + contadores da arma (energia do Homem de Ferro, cargas de teia, arremessos do escudo, Thorforce).
- **Embaixo à direita:** fileira de habilidades (ícone, tecla, cargas em cima, número de recarga em cima do ícone) + ult grande com "%".
- **Touch (celular):** mantém o layout atual de botões e ganha número de recarga e % de ult; nada de rolagem horizontal; alvos de 44 px.
- **Arquivos:** `components/arena/ui/AbilityBar.tsx`, `HealthPlate.tsx`, `ResourceArc.tsx`, `GameUi.tsx`, `arena.css`/`telas.css` (só `transform`/`opacity` animam).
- **Aceite:** capturas PC 1280×720, celular deitado e retrato; sem sobreposição na auditoria `ov.cjs`.

### G4. Mira e cargas perto da mira (P/M)
- Mira pequena (círculo) com estado: padrão, alvo na linha, alvo marcado (Aranha), balanço travado.
- Pips de carga abaixo da mira (teias, Thorforce, mísseis) a partir de `HudInfo.charges`.
- **Aceite:** legível em fundo claro e escuro; não cobre o alvo.

### G5. Câmera colada e convergência da mira (G) — o item de maior risco
- **Distância e ombro:** `CameraController.place` hoje usa 4,4 m e 0,8 m fixos. Passam a vir de `prefs` (`distanciaCamera`, `ombro`), com padrão 3,0 m e ombro direito 0,9 m, troca de lado e opção na aba Jogabilidade (`Opcoes.tsx`).
- **Colisão:** já existe (`rayEnd`); com a câmera mais perto, rever o piso de 0,6 m e a volta suave.
- **Convergência da mira:** hoje a mira da simulação sai da cabeça do herói e a câmera está deslocada. Com ombro 0,9 m, isso gera erro a curta distância. Tarefa: calcular o alvo pelo **raio da câmera** e fazer a origem dos tiros convergir para esse ponto (`Input.aim`), só para o jogador local; bots e réplicas seguem como estão.
- **Câmera de ação:** FOV abre um pouco ao usar ult, voar e balançar (já existe `fovKick`/`fovSpd`); novo recuo de câmera na ult (G7).
- **Testes:** função pura `cameraOffsets(pref)` testada; teste de convergência (tiro a 5, 15 e 30 m acerta o ponto da mira).
- **Aceite:** o herói ocupa 45–50% da altura da tela no padrão; nada de tiros "para o lado" a curta distância; sem câmera dentro de parede nos 5 mapas.

### G6. Barras dos alvos (P)
- Nome + barra + vida bônus flutuando sobre inimigos e aliados próximos e visíveis; cor por time. Reaproveitar o que já existe, só padronizar.

### G7. Ultimate como evento (M)
- Ao ativar: nome da ult no centro por 1,2 s (`Announcer.tsx`), recuo de câmera 0,3 m e FOV +6 por 0,4 s, filtro de cor leve, som próprio e aviso sonoro de "ult pronta" quando chega a 100%.
- Para quem está do outro lado: aviso na tela "ULT inimiga: <nome>" para ults de área (Iron Man, Thor).
- **Aceite:** não atrapalha a mira; respeita `prefers-reduced-motion` e a opção "efeitos de câmera".

### G8. Resposta de acerto (M)
- Marcador de acerto por tipo (normal, abate, vida bônus quebrada), som em camadas, pausa curta no golpe pesado (`HITSTOP_MS` já existe), número de dano por herói.
- Números de dano já existem (`numerosDano`); só tipos novos.

### G9. Linha de efeito da teia (P) — pertence ao Aranha, mas entra aqui porque usa o sistema de linhas
- Primitiva visual "fio" (linha fina que cresce, vibra ao grudar, some ao soltar) em `render/`, usada pelo Balanço, Puxão e Armadilha. Detalhe no plano do Homem-Aranha.

### G10. Equilíbrio base (M)
- Velocidade de andar entre 100% e 108% para todos (hoje 95–115%), `velocidadePct` em cada `HeroDefinition`.
- Vida: Homem de Ferro 250, Aranha 250, Capitão 350 + 300 de escudo regenerativo, Thor 300 + 300 de escudo regenerativo.
- Metas de abate (tempo para derrubar com foco): duelista ~1,5–2 s com sequência boa; tanque 4–6 s.
- Ult: ajustar `ULT_CHARGE` para que a ult venha em cerca de 90–120 s de combate ativo (hoje a passiva por tempo é 0,6 por segundo).
- Teste de balanceamento por dados (`core/balance.test.ts`): faixas de vida, velocidade, DPS teórico por herói.

### G11. Treino com recargas rápidas (P)
- Opção do Treino: "Recargas rápidas" (divide as recargas por 5) + botão para zerar cargas. Útil para testar os kits novos.

### G12. Orçamento de desempenho (P)
- Câmera mais perto = herói mais detalhado: conferir LOD do modelo, sombras do herói e custo do bloom nos 3 níveis de qualidade. Medir com o harness de desempenho que já temos.

### Definição de pronto da Etapa 1
`tsc` limpo, lint sem erro novo, testes passando, `npm run build`, capturas (PC, celular deitado e retrato) do HUD e da câmera nos 5 mapas, e um relatório do que mudou.

---

## 2. Homem de Ferro

**Papel:** duelista aéreo de energia. **Vida 250.**

| Tecla | Alvo (nosso nome, mecânica do Rivals como régua) | Números de partida |
|---|---|---|
| Botão esquerdo | Tiro repulsor: projétil com explosão pequena. A cada 3º tiro, disparo duplo mais forte | 35 direto, explosão 45 em 3 m, 1,67 tiros/s; duplo: 50, 5 m, 1,39/s |
| Botão direito | **Feixe** contínuo (sai da ult; o Escudo de Energia sai do kit) | 25 m, 140/s, gasta 10 de energia por segundo |
| Energia | 100, compartilhada entre tiro (10 por tiro) e feixe (10/s) | recarrega ~12/s após 0,8 s parado |
| E | **Modo Overdrive:** 10 s, +100 de vida bônus, energia infinita, +25% de dano; cada abate soma 2 s | recarga 20 s |
| Shift | Voo veloz com energia própria | ver abaixo |
| V (= F do Rivals; F nosso é o golpe rápido) | Mísseis: 16 (18 no Overdrive, apontados) de 10 de dano em 2 m | 8 s (6 s no Overdrive) |
| R (ult) | **Canhão de pulso:** carga de 0,8 s, projétil lento (25 m/s) com campo que causa 300/s ao longo de 15 m e explosão final de 10 m de raio | explosão ~450 (centro), queda de 5% na borda; custa 100% da ult |

Pontos de atenção
- **Voo:** hoje 3 s de combustível + 5 s sem voar ao zerar. No Rivals o voo tem reserva grande (120 de energia a 15/s ≈ 8 s). Proposta: **5 s** de voo, recarga de 10/s no chão e 5/s no ar, bloqueio de 2 s só se zerar. **[validar jogando]**
- **Passiva "Reator Adaptativo/Sobrecarga":** hoje as cargas vêm de absorver dano no escudo. Sem o escudo, a passiva muda para "+8% de dano por abate recente, até 3, por 6 s". (decisão D2)

Trabalho (em ordem)
1. `heroes/armadura.ts`: estado `energy`, helper de gasto/recarga, tiro padrão/duplo, feixe no RMB, Overdrive (tempHp via G2, `dmgBoost` já existe, extensão por abate em `onHit` quando `target.hp <= 0`), mísseis, canhão de pulso.
2. Mover o código do feixe (hoje R) para o RMB; escrever o canhão novo (projétil + campo + explosão); testes de dano contínuo e de explosão.
3. `armadura.vfx.ts`: recuo dos braços ao atirar, propulsores acompanhando o Shift, brilho do reator no Overdrive (peito), feixe novo no RMB, projétil e campo do canhão, mísseis saindo dos ombros.
4. `core/ai.ts`: bots usam feixe de perto, tiro de longe, Overdrive quando há 2+ inimigos, ult em grupo (conferir o que o `ai` já sabe fazer por herói).
5. Textos: `HeroDefinition` (habilidades, dica, contraJogo), ícones em `ui/abilityIcons.ts`, tela de controles.
6. Testes em `armadura.test.ts`: energia (gasta, recarrega, bloqueia tiro sem energia), tiro duplo no 3º, Overdrive (duração, +abate, bônus), feixe (dano por segundo, consumo), ult (dano no centro e na borda, campo), recargas.
7. Rede: kit state (`energy`, `overdriveUntil`) no `protocol.ts` e `replica.ts`.

Aceite: partida contra bots de ponta a ponta; sem erro de rede com 2 clientes simulados; os 3 níveis de qualidade mantêm o FPS-alvo; capturas de PC e celular.

---

## 3. Homem-Aranha

**Papel:** duelista de mobilidade e marca. **Vida 250.**

| Tecla | Alvo | Números de partida |
|---|---|---|
| Botão esquerdo | Combo corpo a corpo: 2 socos e chute no 3º (o chute é mais forte e mais lento) | 25 / 25 / 40; alcance 3–4 m; 0,37 s por soco |
| Botão direito | **Teia-marca:** projétil reto que causa dano e **marca** o alvo por 3 s | 5 cargas, 2 s por carga, 30 de dano, 120 m/s, queda de dano a partir de 20 m |
| Marca | Golpe/Estilingue em alvo marcado causa dano extra | +45 |
| Shift | **Balanço** | 30 m, 3 cargas, 6 s por carga |
| E | **Puxão:** puxa o inimigo; se estiver marcado, puxa você até ele e dá um chute | 25 / chute 55, 20 m, 8 s |
| V | **Combo lançador:** lança o alvo para cima | 70, 2 cargas de 6 s |
| R (ult) | **Giro espetacular:** 8 m por 2,4 s, +250 de vida bônus, lentidão acumulada que vira atordoamento de 1,5 s | 15 por 0,08 s |

Pontos de atenção
- Hoje o básico é teia à distância (26 m); o plano muda o básico para corpo a corpo e passa a teia para o botão direito. Isso muda o estilo. **Decisão D3.**
- **Balanço:** hoje 5 fios com recarga de 3 s é mais livre que o do Rivals (3 cargas de 6 s). Mantenho a liberdade de movimento (é a identidade da Arena) mas com **4 fios e 4 s por fio** como meio-termo. **[validar]**
- O Estilingue (E atual) passa a ser o puxão com chute, e a Teia Pesada (Q atual, com lentidão) vira a marca. O Reflexo Acrobático (esquiva) fica como passiva/tecla F+direção? Proposta: **esquiva vira o duplo salto do Rivals ("Thwip and Flip")** e a intangibilidade de 0,35 s vira bônus dele.

Trabalho
1. `heroes/tecelao.ts`: marca (`status` "tracer" 3 s, dano extra ao ser atingido), cargas de teia e de balanço (G1), combo de socos/chute, puxão, combo lançador, ult contínua com vida bônus (G2) e lentidão acumulada → atordoamento.
2. **Teia nova (G9):** fio fino com origem na mão e ponta que viaja até o alvo; no balanço, a linha fica esticada e vibra ao grudar; mira vermelha com X (como no print) quando o ponto é válido; prompt "Solte" na tela. Arquivos: `tecelao.vfx.ts` (webshot/webhit ~297–367), nova primitiva em `render/`.
3. Animação: passos/corridas já existem; adicionar soco/chute, giro da ult, pose de balanço no fio, parede.
4. `core/ai.ts`: bots usam balanço para se aproximar e puxão em alvo marcado.
5. Testes em `tecelao.test.ts`: marca (duração, dano extra, não empilha), cargas (5 → 0 → recarga), combo (soco, soco, chute), ult (dano, lentidão, atordoamento no 20º golpe), puxão em alvo marcado.
6. Rede: marca como `status` replicável; cargas do kit.

Aceite: o balanço funciona em todos os 5 mapas sem prender em geometria; teia nunca parece projétil; a mira vermelha aparece só quando há ponto de ancoragem.

---

## 4. Capitão América

**Papel:** tanque de linha de frente. **Vida 350 + 300 de escudo regenerativo.**

| Tecla | Alvo | Números de partida |
|---|---|---|
| Botão esquerdo | Combo de 2 golpes e, no 2º acerto, **arremesso do escudo com mira assistida** que ricocheteia | 45 por golpe; 4 cargas de arremesso; alcance 25 m; 4 ricochetes |
| Botão direito | **Escudo erguido como reserva de vida** (350), reflete projéteis em direção aleatória | quebra: 5 s de recarga; regenera 50/s após 4 s sem uso |
| E | **Serra de energia:** arremesso forte com ricochete | 70; 3 ricochetes; 6 s |
| V | **Avanço** com escudo erguido | 12 m; 30; 10 s |
| Shift | Corrida com **salto de 5 m** | +33% de velocidade |
| Slam do alto (no mouse esquerdo durante o salto) | Mergulho e lança inimigos para cima | 30; 12 s |
| R (ult) | **Carga da liberdade:** escudo erguido, avança deixando um rastro; +150 de vida bônus em si (+100 nos aliados no rastro), +100 por segundo por 10 s, +30% de velocidade | custo 100% |

Pontos de atenção
- **Escudo:** hoje é "-80% de dano frontal, 150º". Passa a ser uma **reserva de vida** com quebra e regeneração. O **Reflexo Perfeito** (defesa nos primeiros 0,35 s devolve projétil mais forte) permanece, porque é a identidade do herói e melhor que o ricochete aleatório. **Decisão D4.**
- **Regenerativo:** 300 de escudo regenerativo vira uma camada separada da vida e do escudo erguido, que volta sozinha depois de 5 s sem dano. Precisa de desenho próprio na barra (G3).
- **Ult:** a "Justiça de Vibranium" (3 alvos) vira ataque comum (já está parecido com o E novo). Se não houver aliado na partida (Caos, Treino), a ult dá os bônus só a ele. **Decisão D5.**

Trabalho
1. `heroes/bastiao.ts`: escudo como reserva (`shieldHp`, regen), camada regenerativa, combo + arremesso automático (4 cargas via G1), Serra, Avanço, Slam, corrida com salto, ult de carga.
2. Reaproveitar o arremesso ricochete atual e o parry; remover o desconto de dano fixo.
3. `bastiao.vfx.ts`: escudo erguido com rachaduras conforme a reserva cai, quebra com estilhaços, rastro tricolor na ult, onda no slam.
4. Animação: combo de escudo, arremesso, avanço, mergulho, erguer o escudo.
5. `core/ai.ts`: bot guarda o escudo, arremessa quando a distância passa de 6 m, usa o Avanço para fechar.
6. Testes em `bastiao.test.ts`: escudo recebe dano e quebra; regeneração depois de 4 s; regenerativo volta em 5 s; reflexo perfeito; arremesso (cargas, 4 ricochetes); ult (bônus de vida, duração).
7. Texto, ícones, controles, rede (reserva do escudo no kit state).

Aceite: o Capitão aguenta dano de 2 inimigos por ~6 s com o escudo erguido; quebra o escudo com burst; ricochetes não prendem em quinas.

---

## 5. Thor

**Papel:** tanque/lutador com recurso. **Vida 300 + 300 de escudo regenerativo.**

| Tecla | Alvo | Números de partida |
|---|---|---|
| Botão esquerdo | **Golpe do martelo** corpo a corpo; cada acerto devolve 1 de Thorforce depois de 5 s de ritmo | 45; alcance 4 m; 0,6 s |
| Thorforce | 3 pontos; gastar dá +50 de vida bônus por ponto | recarga 5 s por ponto |
| Botão direito | **Arremesso do martelo:** vai (50) e volta (25); dá +75 de vida bônus | 24 m; 6 s |
| Shift | **Corrida carregada:** segura para ir de 10 a 20 m, empurra o que estiver no caminho | 40 (60 carregado); custa 1 Thorforce |
| E | **Campo de raio** de 5 m por 4 s que devolve Thorforce por inimigo | 40 ao cruzar a borda; 12 s |
| F nosso é golpe rápido, então: V | **Estado desperto:** 5 s, +150 de vida bônus, golpes viram ondas de relâmpago; fim devolve 1 ponto | custa 3 pontos |
| R (ult) | **Deus do Trovão:** sobe, carrega e cai em área de 8 m, atordoando | 220 no impacto + 40 durante a subida; atordoa 1 s |

Pontos de atenção
- **Mudança de papel:** hoje o Thor ataca de longe (raio de 28 m) e só bate de perto se o alvo estiver colado. No plano, o martelo corpo a corpo é o principal e o raio só existe desperto. É a mudança mais forte de identidade. **Decisão D6.**
- Vida atual 325. Vira 300 + 300 de escudo regenerativo (camada compartilhada com o Capitão, G3/G10).
- O Voo do Martelo atual é substituído pela Corrida carregada (sem voo livre) para equilibrar o mapa vertical.

Trabalho
1. `heroes/estrondo.ts`: Thorforce (G1), golpe corpo a corpo com alcance de 4 m, arremesso com retorno (reaproveitar o atual de ida e volta), corrida carregada, campo de raio, estado desperto (vida bônus via G2, ondas de relâmpago), ult nova (aproveitar o meteoro e o círculo de aviso de 0,6 s).
2. Barra de Thorforce no HUD e **martelos perto da mira** (G4), como no print.
3. `estrondo.vfx.ts`: martelo em arco no golpe, brilho do martelo por pontos de Thorforce, rastro do arremesso, raios no estado desperto, queda do ult com aviso no chão.
4. Animação: golpe com martelo, arremesso, giro de carga da corrida, pose da ult.
5. `core/ai.ts`: bot Thor se aproxima, usa arremesso a distância, desperta quando tem 3 pontos e 2+ inimigos perto.
6. Testes em `estrondo.test.ts`: Thorforce (recarga, gasto, bônus), golpe (alcance e ritmo), arremesso (ida, volta, bônus uma vez por arremesso), corrida (distância por carga), desperto (duração, fim devolve 1), ult (dano, atordoamento).
7. Rede: Thorforce e estado desperto no kit state.

Aceite: o Thor mata com combo curto de perto, é fraco a distância sem desperto, e o aviso da ult dá tempo de esquivar.

---

## 6. Ordem, entrega e decisões

### Ordem
1. **G1 cargas → G2 vida bônus** (fundações com testes).
2. **G10 equilíbrio base → G3 HUD → G4 mira e pips → G5 câmera e convergência** (o que o jogador vê e sente em todos os heróis).
3. **G6 barras, G7 ult como evento, G8 acerto, G11 treino, G12 desempenho.**
4. Heróis, um por vez, na ordem que mais testa o sistema: **Capitão → Thor → Homem de Ferro → Homem-Aranha** (o Aranha por último porque depende da teia nova e do sistema de cargas já estabilizado).
5. Em cada etapa: tsc, lint, testes, build, capturas e relatório. Revisão sua antes de seguir para a próxima.

### Riscos principais
- **Convergência da mira (G5)** é a mudança com mais chance de bug (tiros e rede).
- **Rede:** todo estado novo de kit precisa ir no protocolo e na réplica; vou testar com 2 clientes simulados.
- **Bots e Horda:** a vida de heróis e o dano mudam; a Horda precisa ser reequilibrada depois de cada herói.
- **Identidade:** Thor corpo a corpo e Homem de Ferro com feixe no botão direito mudam muito a sensação. Se você preferir manter algo, o plano já separa cada mudança em commits.

### Decisões que preciso de você (com minha recomendação)
- **D1.** Ult continua no **R** (nosso F é o golpe rápido de todos). *Recomendo: sim.*
- **D2.** Homem de Ferro: o **Escudo de Energia sai** e o botão direito vira feixe; a passiva muda para dano por abates recentes. *Recomendo: sim.*
- **D3.** Homem-Aranha: básico passa a **corpo a corpo** e a teia vai para o botão direito (como no Rivals). *Recomendo: sim, mantendo teia curta no 3º golpe.* Se preferir manter a teia rápida atual, o resto do plano continua valendo.
- **D4.** Capitão: **escudo vira reserva de vida** (350) em vez de "-80%". *Recomendo: sim.*
- **D5.** Capitão: ult de carga que beneficia aliados, e só ele em modos sem aliados. *Recomendo: sim.*
- **D6.** Thor: **martelo corpo a corpo como principal** e raio só desperto. *Recomendo: sim, mas é a que mais muda o jogo; se quiser manter o raio de 28 m, deixo como habilidade em V.*
- **D7.** Câmera padrão **3,0 m, ombro direito**, com opção Perto/Padrão/Longe e troca de lado. *Recomendo: sim.*
- **D8.** Merge: tudo isto vive na branch `feat/gameplay-rivals`; `develop`/`main` só com seu OK. As etapas anteriores (`feat/performance-opcoes`) continuam esperando seu OK também.

Fora do escopo (por enquanto): suporte/curandeiros, "team-ups" entre heróis, novos heróis, novos mapas.
