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

Visual: cinema de super-herói com toques de gibi, sem degradês. A arte em `public/arte` é 3D original, gerada por `node scripts/arte/renderizar.cjs` (precisa de Playwright com Chromium).

## Situação

Pronto: ordem da história e de lançamento, marcar como visto, páginas de cada título e personagem (texto nosso), portal 3D, poderes ao clicar, layouts de celular, tablet e computador, pontes protegidas contra spoiler, instalação como app.

Falta: conta e sincronização (o progresso fica no navegador), pôsteres oficiais via TMDB e guia de gibis.

## Créditos

Dados de base: [MCUAPI](https://github.com/AugustoMarcelo/mcuapi). Projeto de fã, sem fins comerciais e sem vínculo com a Marvel ou a Disney.
