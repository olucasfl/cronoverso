
## Fluxo de branches

1. Todo trabalho é feito em um branch próprio, criado a partir da `develop`.
2. Um segundo agente testa. Só com o teste aprovado o branch entra na `develop`.
3. Da `develop` vai para a `main`, que é o que a Vercel publica.
4. Nada é commitado direto na `main`.
