# Plano: IA dos bots e dos inimigos da Horda

Objetivo: bots (aliados e inimigos) e inimigos da Horda que decidem e se movem como gente, sem "robô burro": nada de zigue-zague
senoidal, fila indiana, parede atravessada com o olhar, nem atirador parado esperando morrer.

## 1. Diagnóstico do código de hoje

`lib/arena/core/ai.ts` (bots de herói) e `match.ts → minionInput` + `horde.ts → minionWants` (Horda).

| # | Problema | Onde | Efeito visível |
|---|----------|------|----------------|
| 1 | Alvo = inimigo mais perto, ponto. Sem prioridade (vida baixa, ameaça, foco do time) | `ai.ts` decide | Bots se dividem sem sentido, ninguém termina ninguém |
| 2 | Mira e rota usam a posição **real** do alvo mesmo sem linha de visão | `ai.ts` `want = mid - eye` | Parece wallhack: o bot gira para você atrás da parede |
| 3 | Movimento lateral é `Math.sin(t)` por classe, strafe vira de lado a cada 0,7 a 2,2 s | `minionInput`, `ai.ts` | Balanço mecânico, previsível |
| 4 | A direção muda instantaneamente (sem inércia) | `inp.move = dir * want` | Giros de 180° em 1 quadro |
| 5 | Sem separação entre inimigos: todos seguem o mesmo campo de fluxo | `nav.flow` | Fila indiana, sobreposição, "bolo" |
| 6 | Todos atacam ao mesmo tempo, em linha reta, sem papel | `minionWants` | Onda vira paredão sem pressão tática |
| 7 | Atirador/franco-atirador decidem só por distância; não checam linha de visão | `minionWants` | Tiram com a parede na frente, ficam parados |
| 8 | Ninguém desvia de projétil | `ai.ts` só reage à **mira** do jogador | Bot difícil toma tiro "de graça" |
| 9 | Aliado sem papel: não acompanha o jogador, não cobre | `ai.ts` | Aliado some ou fica longe |
| 10 | Ritmo da Horda é fixo pelo plano da onda | `wavePlan` | Sem respiro quando você está morrendo, sem pressão quando está sobrando |

## 2. Referências estudadas e o que cada uma entrega

| Referência | O que é | Decisão |
|------------|---------|---------|
| [Yuka](https://github.com/Mugen87/yuka) (MIT, JS) | Comportamentos de direção (seek, arrive, separação, alinhamento, coesão, evitar obstáculo), FSM, agentes por objetivos, visão e memória de curto prazo, malha de navegação | **Copiar as ideias, não a dependência.** O núcleo daqui é determinístico, roda no Node nos testes e em rede; trazer uma biblioteca com estado próprio e `Math.random` quebra isso |
| [recast-navigation-js](https://www.npmjs.com/package/recast-navigation) (WASM) | Recast e Detour no navegador, com `Crowd` (evitar colisão entre agentes) | Não entra: WASM pesado para o celular e fora do passo determinístico. O que interessa (separação em multidão) vira uma função pura |
| Left 4 Dead: [sistemas de IA (Mike Booth)](https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf), [GDC 2009](https://cdn.fastly.steamstatic.com/apps/valve/2009/GDC2009_ReplayableCooperativeGameDesign_Left4Dead.pdf) | Diretor de IA: ritmo dramático adaptativo (pressão e alívio) pelo estresse do grupo | **Entra** (fase 5, versão leve) |
| Sistemas de consulta espacial: [Tactical Point System](https://cryengine.com/docs/static/engines/cryengine-3/categories/1638401/pages/1605720), [EQS do Unreal](https://dev.epicgames.com/documentation/en-us/unreal-engine/environment-query-system-in-unreal-engine), [Killzone](https://www.cp.eng.chula.ac.th/~vishnu/gameResearch/AI/KillzoneAI_Worapoj.pdf) | Gerar pontos candidatos, filtrar e pontuar (cobertura, flanco, espalhar, evitar repetir posição) | **Entra** em versão pequena: anéis de cerco e pontos de flanco/cobertura pontuados |
| IA de utilidade (Dave Mark, IAUS; fonte primária não confirmada aqui) | Cada opção ganha nota por curvas de considerações, vence a maior | **Entra** na escolha de alvo e de ação, no lugar de `if` encadeado |
| "Fichas de ataque" (padrão comum em jogos de ação com hordas; não achei fonte para citar) | Só N inimigos atacam ao mesmo tempo, os outros cercam e esperam | **Entra** na Horda |

Regra de ouro herdada do código atual: nenhuma dificuldade é "aimbot". Toda mira tem atraso, giro limitado e erro.

## 3. Fases e situação

| Fase | O que entrega | Situação |
|------|---------------|----------|
| 1. Direção (`lib/arena/core/steer.ts`) | Ruído suave por agente (no lugar do seno), separação, chegada suave, inércia (giro limitado), fichas de ataque com rodízio | Feita, 9 testes |
| 2. Percepção e memória (`ai.ts`) | Sem linha de visão o bot não sabe onde o alvo está: mira e anda até o último lugar visto (memória de 1,5 / 3 / 5 s conforme a dificuldade); depois só tem um palpite grosseiro (erro de até 7 m, renovado a cada 1,5 s) | Feita, testada |
| 3. Decisão (`ai.ts`) | Alvo por utilidade (distância, visibilidade, vida, foco de fogo dos aliados, drone perto, torre ignorada) com bônus para não trocar de alvo; desvio de projétil (chance de 10 / 40 / 75%, só no tempo de reação); separação entre aliados e inércia; aliado sem inimigo acompanha o jogador | Feita, 5 testes novos (falham no código antigo) |
| 4. Horda em grupo (`match.ts → minionInput`) | Corpo a corpo com 3 fichas por alvo e rodízio (ataca, recua para o anel, outro entra); anel de espera com raio por inimigo; saltador pula de longe sem ficha; atirador e franco-atirador só atiram com linha de visão (andam até enxergar) e o franco troca de lugar depois do tiro; separação entre inimigos; inércia por classe (blindado pesado, batedor ágil); seno trocado por ruído suave | Feita, 7 testes |
| 5. Diretor da Horda (`horde.ts → directorBeat`, `match.ts → directorTick`) | A onda tem os mesmos inimigos de sempre, mas só uma abertura entra de cara (pelo menos 6, ou 55% da onda; onda pequena entra inteira). O resto fica numa reserva, misturada na proporção do plano, e sai em grupos conforme o estresse do grupo: **calmo** (vida ≥ 70%, pouco dano recente, poucos inimigos vivos) solta 4 a cada 2,5 s; **normal** solta 2 a cada 5 s; **tenso** (vida < 45%, muito dano nos últimos ~6 s ou aliado caído) solta 1 a cada 9 s. Com o campo vazio não espera mais que 3 s, e depois de 45 s solta tudo o que couber. A onda só acaba com a reserva vazia, e o contador de inimigos do HUD inclui a reserva. Não muda vida, dano nem quantidade | Feita, 4 testes |
| 6. Validação | 8 partidas simuladas por combinação (novo/antigo): tempo de sobrevivência e onda média no mesmo patamar (183 a 207 s, onda 6,1 a 6,8), sem travamento; com o Diretor, 195,7 s e onda 6,5 contra 195,2 s e 6,4 sem ele | Feita |

## 4. Limites assumidos
- O que não se mede sem jogar: se está **divertido** e se o anel de espera parece natural na tela. Os números (3 fichas, 1,2 s de posse, 2 s de descanso, raios do anel, memória) estão perto do código, fáceis de ajustar.
- Não vi o resultado no navegador nem em celular; a verificação foi por testes e por simulação de partidas inteiras no Node.
- Sem rede/Supabase aqui: partidas online com bots não foram exercitadas. O Diretor roda só no anfitrião.
- O piloto automático do teste morre por volta da onda 7, então o Diretor só foi medido em ondas pequenas e médias; as ondas grandes (acima de 12 inimigos) foram verificadas por teste de comportamento, não por simulação longa.
- Se a reserva não cabe no limite de inimigos em campo, ela espera a vaga em vez de ser descartada (antes o excedente sumia).
- Não adotei Yuka nem recast-navigation (motivos na seção 2): o núcleo é determinístico e roda em rede.
