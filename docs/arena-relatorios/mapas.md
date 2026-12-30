# Mapas de calor dos bots

Gerado por `npm run analisar:mapas`. Cada mapa é jogado só por bots (dificuldade difícil), amostrando a posição de todos a cada 0,25 s e cada morte.

**Como ler:** azul = por onde os bots passaram, vermelho = onde morreram, cinza = parede/prédio. **Limite:** os bots só andam no chão, então torres, lajes e telhados aparecem como vazios mesmo sendo usados por pessoas. Use para achar cantos mortos no chão e lutas concentradas demais, não para julgar os andares.

| Modo | Mapa | Partidas | Terminaram | Duração média | Chão sem ninguém | Mortes nos 5% mais quentes |
|---|---|---|---|---|---|---|
| duelo | Palácio Dourado | 20 | 20/20 | 46.1 s | 48.7% | 74% |
| arena2v2 | Palácio Dourado | 20 | 20/20 | 57.8 s | 48.4% | 66.7% |
| dominacao | Cidade Neon | 20 | 15/20 | 160.2 s | 38.2% | 57% |
| caos | Praça das Cúpulas | 20 | 20/20 | 173.9 s | 29.9% | 48.8% |
| horda | Praça Velha | 20 | 19/20 | 184.7 s | 8.5% | 100% |

## Palácio Dourado (duelo)

![Palácio Dourado](calor-duelo.svg)

Atenção: 48.7% do chão nunca recebeu ninguém.
Atenção: 74% das mortes estão em 5% do mapa.

## Palácio Dourado (arena2v2)

![Palácio Dourado](calor-arena2v2.svg)

Atenção: 48.4% do chão nunca recebeu ninguém.
Atenção: 66.7% das mortes estão em 5% do mapa.

## Cidade Neon (dominacao)

![Cidade Neon](calor-dominacao.svg)

38.2% do chão sem visita.


## Praça das Cúpulas (caos)

![Praça das Cúpulas](calor-caos.svg)

29.9% do chão sem visita.


## Praça Velha (horda)

![Praça Velha](calor-horda.svg)

8.5% do chão sem visita.
Atenção: 100% das mortes estão em 5% do mapa.
