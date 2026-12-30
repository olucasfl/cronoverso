# Equilíbrio dos heróis (bot contra bot)

Gerado por `npm run analisar:herois`. Duelos 1v1 de todos os pares (inclusive espelho e lados trocados), 40 partidas por par, dificuldade difícil.

**Limite:** a IA não joga como uma pessoa. Um herói que a IA usa mal pode parecer fraco (e o contrário). Trate como alarme para olhar com atenção, não como veredito. A margem é o intervalo de 95% da taxa de vitória: dentro dela é ruído.

Vantagem do lado A (spawn): 51.3% das partidas decididas (50% = sem viés).

| Herói | Jogos | Vitórias | Taxa | Margem | Dano/min | Abates/min | Cura/min | Leitura |
|---|---|---|---|---|---|---|---|---|
| armadura | 240 | 128 | 53.3% | ±6.3 | 908 | 1.79 | 47 | equilibrado |
| tecelao | 240 | 128 | 53.3% | ±6.3 | 988 | 1.88 | 49 | equilibrado |
| bastiao | 240 | 104 | 43.3% | ±6.3 | 675 | 1.2 | 99 | fraco demais |
| estrondo | 240 | 120 | 50% | ±6.3 | 785 | 1.4 | 74 | equilibrado |

## Quem ganha de quem (vitórias da linha, em %, só pares diferentes)

| | armadura | tecelao | bastiao | estrondo |
|---|---|---|---|---|
| **armadura** | - | 41% | 68% | 51% |
| **tecelao** | 59% | - | 57% | 44% |
| **bastiao** | 33% | 43% | - | 55% |
| **estrondo** | 49% | 56% | 45% | - |
