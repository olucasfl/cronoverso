# Assets do Colosso (Hulk)

Herói `colosso` (nome na tela: **Hulk**). Nada dos arquivos originais entra no repositório; só o GLB convertido e os clipes.

| O que | Origem | Licença | Onde está |
|---|---|---|---|
| Modelo | "Cartoonic Hulk (textured, rigged)", enviado pelo Lucas | não informada no arquivo (confirmar antes de publicar) | `public/models/arena/colosso.glb` |
| Clipes de golpe, salto, investida, agarrão, palmada, rugido, locomoção, reações | "The Hulk 2003: Video Game \| FMV Tex And Anims", de TurkishDude (Sketchfab) | **CC-BY 4.0**. A atribuição fica em `/arena/creditos` e é obrigatória | `public/models/arena/anims/clips.json` (chaves `colosso/*`) |
| Clipes `lobby_idle`, `victory`, `land_hard`, `fury0..3` | Mixamo (Adobe): MutantIdle2, Flexing, Jumping Down, Fist Fight A | termos do Mixamo | idem |

Pacote `mua` (Marvel Ultimate Alliance, `170-hulk-mua`) **não foi usado** em nenhum clipe distribuído: a licença é desconhecida.

## Regenerar

```bash
node tools/hulk/convert.mjs <hulk.fbx> <textura.png> public/models/arena/colosso.glb
node tools/hulk/clipes.mjs --gltf <the_hulk_2003/scene.gltf> --mixamo <pasta com os .fbx do Mixamo>
```

`clipes.mjs` retargeta cada clipe para os ossos canônicos do `clips.json` (tronco e cabeça por rotação de mundo, braços e pernas pela direção do osso, altura do quadril pela proporção) e sobrescreve só as chaves `colosso/*`. A lista de clipes e de onde sai cada um está em `tools/hulk/clipes.spec.mjs`.

## Corpo

O Hulk é 30% maior que os outros heróis (`HULK_SCALE` em `lib/arena/core/world.ts`): raio e altura de colisão e escala visual crescem juntos. O chefe e o elite da Horda multiplicam essa escala.
