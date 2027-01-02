# Optimus Prime: origem dos arquivos

| Arquivo | O que é | Origem | Licença |
|---|---|---|---|
| `public/models/arena/optimus.glb` | corpo 2007 (4,6 mil triângulos, 38 ossos) + canhão e machado + 4 clipes de transformação | "Optimus Prime Style 2007 Bayformers" (corpo e transformação); "Transformers Eternal War Optimus Prime" (canhão e machado) | 2007: **não informada** (Transformers é marca da Hasbro; decisão de publicar é do Lucas). Eternal War: CC-BY-4.0, OrangeSauceu |
| `public/models/arena/anims/clips.json` (chaves `optimus/*`) | andar, correr, pular, atirar, golpear, cair, morrer etc. | animações do Eternal War, convertidas para o esqueleto de 2007 | CC-BY-4.0, OrangeSauceu |
| `public/audio/optimus/*.mp3` | sons do herói | ver `public/audio/audio-report.json` (slots `optimus/...`) | conforme a página de origem de cada faixa (freesound_community, spinopel) e Kenney (CC0) |

## Como foi feito

- `tools/optimus/convert.mjs`: FBX 2007 + glTF Eternal War → `optimus.glb` (corpo no pose de repouso, 1,8 m, armas presas no osso `bn_r_wrist01`, transformação com rotação e posição).
- `tools/optimus/clipes.mjs` + `clipes.spec.mjs`: clipes do Eternal War → clipes canônicos (22 ossos) em `clips.json`, com passo medido pelo pé de apoio.
- `tools/audio/optimus.py`: cortes dos MP3 enviados e dos pacotes Kenney, com a origem anotada em `audio-report.json`.

## Decisões de jogo

- Tamanho: `OPTIMUS_SCALE = 1.1` (`core/world.ts`): 10% maior que os outros, a hitbox cresce junto.
- O modelo Bayformers 2007 não tem licença informada: **não publicar na produção antes de o Lucas decidir** (ver créditos em `/arena/creditos`).
