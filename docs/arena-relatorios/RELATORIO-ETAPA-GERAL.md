# Etapa geral (M1-M4 + G1-G8): relatório

Branch `feat/gameplay-rivals` (cronoverso). Um commit por tarefa. Nada foi para `develop`/`main`.

| Tarefa | O que mudou | Como foi verificado |
|---|---|---|
| M1 | Locomoção em 8 direções com clipes misturados por direção/velocidade (`locoBlend`), clipes próprios do Capitão e do Thor | 4 testes novos; 40 clipes antigos idênticos byte a byte |
| M2 | Escudo do Capitão e martelo do Thor presos a soquete calibrado no osso (não seguem mais a direção do corpo) | contact sheets em 8 direções |
| M3 | `tools/arena/locoSweep.cjs`: anda 16 direções e falha se o objeto se mexer >2 cm ou >8° | Capitão e Thor: 0,000 m, 0,1° |
| M4 | Velocidade por direção (frente 1,0 / lado 0,92 / trás 0,85) | testes de mundo e rede ajustados com justificativa |
| G1 | Cargas de habilidade (`ChargePool`) + pips na HUD (Balanço do Aranha migrado) | 5 testes |
| G2/G3 | Vida bônus azul com tempo e decaimento (`giveBonus`), faixa azul e `+N` na placa de vida | 6 testes + capturas PC/celular |
| G4 | Câmera a 3,0 m sobre o ombro (Perto 2,4 / Média 3,0 / Longe 3,8), ombro direito/esquerdo (tecla C), mira converge para o que a retícula cobre | 5 testes do raio, 1 de prefs; tiro real acerta boneco parado; capturas das 4 variações |
| G5 | Pulso maior e dourado na mira em acerto de 45+; temporizador por faixa/aviso na HUD. **Sem nenhum texto de ult** (retirado a seu pedido); o evento interno `ultUsed` fica para os efeitos de cada herói | testes |
| G6 | Ultimate enche em ~100 s de combate ativo (passiva 0,28/s, 0,02 por dano, 4 por abate, 10 por orbe); velocidades 100 a 108% (Thor 95→100, Aranha 115→108) | `balance.test.ts` (5 testes) |
| G7 | Treino: recarga rápida na tecla T (recargas 5×) | 2 testes |
| G8 | Orçamento de efeitos por qualidade (Desempenho 35% / Médio 65% / Alto 100% das partículas decorativas); anéis de aviso nunca cortados | 4 testes |

## Validação final
- `tsc` limpo, lint 0 erros / 25 avisos (igual à base), **438 testes passando**, build de produção OK.
- Capturas: PC 1280x720, celular deitado 844x390, retrato 390x844 (em toque mostra "Gire o celular", esperado).

## Limites honestos
- GL por software: só dá para julgar estrutura, não fluidez real nem custo de desenho real. O orçamento de efeitos (G8) foi testado como lógica, não medido em FPS.
- G8 só cobre os pools da Armadura e as faíscas do Estrondo; Capitão e Aranha entram quando seus efeitos forem refeitos.
- Online com Supabase real não dá para testar aqui; o evento `ultUsed` e o pulso da mira passam pelo mesmo caminho dos outros eventos de rede.
- Balanço de ult usa um perfil nominal (22 de dano/s efetivo); precisa de jogo real para confirmar.

## Próximo
Capitão América (kit aprovado no plano V2), depois Thor, Homem de Ferro e Homem-Aranha.
