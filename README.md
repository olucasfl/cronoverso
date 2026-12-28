# Cronoverso

Filmes e séries de super-heróis na ordem certa, sem spoiler do que você ainda não viu. Site e PWA, começando pelo universo Marvel.

## Rodar

```bash
npm install
npm run dev
```

Outros comandos: `npm test`, `npm run build` e `npm run dados` (atualiza `data/titulos.json`).

## Onde fica cada coisa

| Pasta | Conteúdo |
|---|---|
| `app/`, `components/` | Telas |
| `lib/` | Ordem, progresso e escudo de spoiler |
| `data/` | Títulos (gerados), pontes e personagens (escritos à mão; conferir contra os filmes) |
| `docs/PLANO.md` | Planejamento |

Um repositório e um deploy na Vercel.

Visual: cinema de super-herói com toques de gibi, sem degradês.

Todos os personagens: `lib/heroesService.ts` (ranking pela soma das notas; os 100 primeiros têm história da Wikipédia via `/api/heroes/[slug]/story`). Cache do navegador: `lib/requestManager.ts`. Conferir os artigos: `npm run verificar`.

MCP: `/api/mcp` (Streamable HTTP, só leitura, `?vistos=filme-1,filme-4` para o escudo de spoiler); a tela `/conectar` monta o endereço.

Grade 1 a 7: `npm run grade` (Marvel Database). Escala cósmica: `data/escala.ts`. Cronologia dos fatos: `data/eventos.ts`.

Ranking: `data/ranking.ts` é editorial (a Marvel não publica um oficial); as notas por atributo vêm da mesma base das imagens.

Imagens: personagens via [akabab/superhero-api](https://github.com/akabab/superhero-api) (`npm run herois`); pôsteres e sinopses via [TMDB](https://www.themoviedb.org), buscados antes do build quando existe `TMDB_READ_ACCESS_TOKEN` (ver `.env.example`; na Vercel, em Environment Variables). Com `OMDB_API_KEY`, a [OMDb](https://www.omdbapi.com) completa os pôsteres que faltarem e traz as notas. Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.

## Situação

Pronto: ordem da história e de lançamento, marcar como visto, páginas de cada título e personagem (texto nosso), portal 3D, poderes ao clicar, layouts de celular, tablet e computador, pontes protegidas contra spoiler, instalação como app.

Falta: conta e sincronização (o progresso fica no navegador), pôsteres oficiais via TMDB e guia de gibis.

## Créditos

Dados de base: [MCUAPI](https://github.com/AugustoMarcelo/mcuapi). Projeto de fã, sem fins comerciais e sem vínculo com a Marvel ou a Disney.

## Contas

Opcionais. Defina `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (ou `NEXT_PUBLIC_SUPABASE_ANON_KEY`) (veja `.env.example`) e desligue *Confirm email* no Supabase. Não há tabela para criar: nome, avatar e "já vi" ficam nos metadados do usuário.
