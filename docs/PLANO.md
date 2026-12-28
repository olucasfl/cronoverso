# Cronoverso: companheiro de universos de super-heróis (site + PWA)

Pesquisa inicial feita em 28/12/2026 por busca na web. Os itens marcados com (confirmar) ainda precisam ser checados na fonte oficial.

## 1. A ideia em uma frase

Você cria sua conta, segue a ordem dos filmes e séries, marca o que já viu, e o app explica o que os filmes não explicam, sem te dar spoiler do que você ainda não viu.

Só marcar filme não basta para alguém trocar de app, porque já existe quem faça isso bem:

| Site | O que já tem | O que não vi nele |
|---|---|---|
| marvelwatchlist.com | Ordem cronológica e de lançamento, nível de importância, notas de contexto, aviso de spoiler, cronograma semanal, 6 idiomas | Português; progresso em conta (fica no navegador) |
| mcunexus.vercel.app | Jornadas por personagem e Joia, conquistas, tempo restante | Conta (progresso no navegador, com exportação) |

O nosso espaço: **português**, **conta que sincroniza** e **pontes entre filmes que se abrem conforme o que você já viu**.

## 2. O que muda em relação à ideia original

| Ideia | Situação | O que fazer |
|---|---|---|
| PDFs de todos os gibis | Distribuir gibis da Marvel sem licença é violação de direitos autorais. Pode derrubar o site e gerar processo. | Ordem de leitura com capa, resumo próprio e link para onde comprar ou assinar. Opcional: leitor que abre um arquivo que a pessoa já tem, só no aparelho dela, sem upload. |
| API oficial da Marvel | Portal e API foram desativados no fim de 2025, segundo relatos da comunidade (confirmar). | TMDB, Wikidata, Metron e Comic Vine. |
| API do Reddit | Fechada para novos pedidos desde 31/10/2026, segundo várias fontes (confirmar). | Linkar discussões e ler manualmente para curadoria. Sem raspagem. |
| Marvel Unlimited | Encerramento definitivo previsto para hoje, 28/12/2026. Substituto: Marvel Comics by WEBTOON; disponibilidade no Brasil não confirmada. | Não depender dele. Guardar o link de cada edição como um campo que dá para trocar. |
| Nome e logo | "Marvel" e os logos são marcas registradas. | Nome e logo próprios, com aviso de projeto de fã. Isso também facilita incluir DC e outros depois. |
| Pôsteres | TMDB é grátis só para uso não comercial, com crédito. Se tiver anúncio ou assinatura, precisa de acordo. | Começar sem monetização e mostrar o crédito. |

## 3. Funcionalidades

### Versão 1 (o mínimo que já é útil)
- Conta (e-mail e Google).
- Catálogo com capas: filmes, séries e especiais.
- Várias ordens: cronológica, de lançamento, "só o essencial", "só a saga do Homem-Aranha".
- Marcar como visto, barra de progresso, "próximo da fila".
- Instalável no celular (PWA).

### Versão 2 (o diferencial)
- **Ponte entre filmes:** ao marcar um filme, abre "antes do próximo, saiba isto".
- **Escudo de spoiler:** cada explicação só aparece se você já viu os títulos de que ela depende.
- **Cenas pós-créditos:** o que significam e onde continuam.
- **Curiosidades** com fonte citada em cada uma.
- **Modo "quero chegar em X":** escolhe um filme e recebe o caminho mínimo, com o total de horas.

### Versão 3 (gibis)
- Ordem de leitura por saga e por personagem.
- "Este filme se inspirou nesta HQ, e mudou isto".
- Coleção pessoal: tenho, li, quero.

### Ideias para depois
- Linha do tempo visual, com ramificações do multiverso.
- Mapa de relações entre personagens.
- Conquistas por saga concluída.
- Onde assistir no Brasil (dados de streaming do TMDB, com crédito ao JustWatch) (confirmar).
- Quiz depois de cada filme.
- Comparar progresso com amigos e maratona em grupo.
- Teorias da comunidade, separadas do que é oficial.
- Aviso de estreias. Vingadores: Guerras Secretas está marcado para 17/12/2027.

## 4. Fontes

| Fonte | Para quê | Condição |
|---|---|---|
| TMDB | Filmes, séries, capas, textos em pt-BR | Chave grátis, não comercial, com crédito |
| Wikidata / Wikipedia | Datas, elenco, ligações | Licença aberta |
| Marvel Database (Fandom) | Personagens, cronologia | Texto em geral CC BY-SA; imagens não. Os termos restringem raspagem (confirmar) |
| Metron | Edições de gibis | Conta grátis; 30 pedidos/min e 10 mil/dia (confirmar) |
| Comic Vine | Gibis e personagens | Chave; cerca de 200 pedidos por recurso por hora |
| Grand Comics Database | Catálogo histórico | Tem API (séries e editoras) em comics.org/api; ver licença (confirmar) |
| TVmaze | Episódios de séries | Ver licença antes de usar (confirmar) |

### Regras do TMDB lidas nos termos

- Só uso não comercial, com o logo do TMDB na tela de créditos e a frase: "This product uses the TMDB API but is not endorsed or certified by TMDB."
- Dados guardados por no máximo 6 meses; o app precisa atualizar sozinho.
- **Proibido usar o conteúdo do TMDB em aplicação de IA ou aprendizado de máquina.** Um "assistente que responde dúvidas" alimentado por esses dados não pode.

### Teste de acesso (28/12/2026)

- **Responderam:** TMDB (documentação e termos), Fandom (API), Wikidata (busca), TVmaze, Comic Vine (página da API), Grand Comics Database, marvel.com, Supabase, Next.js, os dois concorrentes.
- **Pedem chave ou conta:** API do TMDB e Metron.
- **Limitados:** Wikipedia e a consulta avançada do Wikidata recusaram parte dos pedidos automáticos.
- **Não abriram:** Awwwards (conexão cortada) e imagens da Wikimedia (redirecionam para um endereço não liberado).

## Ordem cronológica do livro da DK (Fases 1 a 4)

Tirada da [página da Wikipedia sobre a linha do tempo](https://en.wikipedia.org/wiki/Marvel_Cinematic_Universe_timeline), que cita o livro. Conferir com o seu exemplar.

| Quando (na história) | Títulos |
|---|---|
| 1943–1945 | Capitão América: O Primeiro Vingador |
| 1946 | Agent Carter |
| 1995 | Capitã Marvel |
| 2008 | Homem de Ferro |
| 2010 | Homem de Ferro 2, O Incrível Hulk, Thor, The Consultant (curta) |
| 2012 | Os Vingadores, Item 47 (curta) |
| 2013 | Thor: O Mundo Sombrio, Homem de Ferro 3 |
| 2014 | All Hail the King (curta), Capitão América: O Soldado Invernal, Guardiões da Galáxia 1 e 2, I Am Groot (ep. 1–5) |
| 2015 | Vingadores: Era de Ultron, Homem-Formiga |
| 2016 | Capitão América: Guerra Civil, Viúva Negra, Pantera Negra, Homem-Aranha: De Volta ao Lar, Doutor Estranho (vai até 2017) |
| 2017 | Thor: Ragnarok |
| 2018 | Homem-Formiga e a Vespa, Vingadores: Guerra Infinita |
| 2023 | Vingadores: Ultimato, WandaVision |
| 2024 | Shang-Chi, Falcão e o Soldado Invernal, Homem-Aranha: Longe de Casa, Eternos, Homem-Aranha: Sem Volta Para Casa, Doutor Estranho no Multiverso da Loucura, Gavião Arqueiro |
| 2025 | Cavaleiro da Lua, Pantera Negra: Wakanda Para Sempre, Mulher-Hulk, Ms. Marvel, Thor: Amor e Trovão, Lobisomem na Noite, Guardiões da Galáxia: Especial de Festas |

A tabela não traz Loki nem What If...?, que acontecem fora da linha do tempo principal; o app precisa decidir onde sugerir cada um. Mulher-Hulk tem episódios espalhados, então a ordem deve aceitar **episódios**, não só séries inteiras.

As explicações de "ponte entre filmes" precisam ser texto escrito por nós, conferido contra o filme ou a HQ. É o trabalho mais demorado do projeto e também o que ninguém copia fácil.

### Referência oficial: o livro da DK

*The Marvel Cinematic Universe: An Official Timeline* (DK, 2023), de Anthony Breznican, Amy Ratcliffe e Rebecca Theodore-Vachon, com prefácio de Kevin Feige. Cobre as Fases 1 a 4.

- **Usar para:** conferir a ordem dos acontecimentos e anotar ligações entre filmes, citando o livro como fonte.
- **Não fazer:** copiar texto, fotos, capa ou o desenho das páginas. Fatos podem ser contados com as nossas palavras.
- **Falta no livro:** o que veio da Fase 5 em diante, que precisa de outras fontes oficiais.

Como o app pode ir além do livro:

| No livro | No app |
|---|---|
| Para de atualizar no dia em que é impresso | Recebe cada estreia |
| Mostra tudo, inclusive o que você não viu | Esconde pelo escudo de spoiler |
| Igual para todo mundo | Parte do que você já viu |
| Só leitura | Marcar, filtrar, buscar e comparar com amigos |

## 5. Tecnologia

**Regra do projeto: um repositório e um deploy na Vercel.** Um app Next.js só, com telas, rotas de API e PWA juntos. Sem monorepo e sem servidor separado. O Supabase é um serviço externo, sem deploy nosso.

```
app/            telas e rotas de API (app/api/...)
components/     peças da interface
lib/            Supabase, TMDB, escudo de spoiler
data/           ordem dos filmes e pós-créditos (JSON)
public/         ícones e arquivos da PWA
supabase/       tabelas e regras de acesso (SQL)
```

- **Next.js + TypeScript + Tailwind:** site e PWA no mesmo código.
- **Supabase:** login, banco Postgres e segurança por usuário.
- **Vercel:** publicação.
- **Motion:** transições.
- **Serwist:** funcionamento offline.

Modelo de dados, já preparado para outros universos:

```
universos        (id, nome)
titulos          (id, universo_id, tipo, tmdb_id, nome, data_lancamento, duracao)
ordens           (id, universo_id, nome)
ordem_itens      (ordem_id, titulo_id, posicao, episodios)  -- ex.: '1-5'
explicacoes      (id, texto, fonte_url)
explicacao_exige (explicacao_id, titulo_id)     -- o escudo de spoiler
progresso        (usuario_id, titulo_id, visto_em, nota)
```

O escudo de spoiler em uma função:

```ts
const podeMostrar = (exige: string[], vistos: Set<string>) =>
  exige.every(id => vistos.has(id)); // se faltar um título, fica escondido
```

## 6. Visual

- Tema escuro, capas grandes, uma cor de destaque por saga.
- Capa que "voa" da lista para a página do filme.
- Animação curta ao marcar como visto.
- Barra inferior no celular, linha do tempo horizontal no computador.
- Respeitar a opção de reduzir movimento do aparelho.

## 7. Fases

1. **Planejamento:** nome, telas desenhadas, lista oficial dos títulos.
2. **Base:** projeto, login, banco, importação do TMDB.
3. **Versão 1:** catálogo, ordens, marcar, progresso, PWA.
4. **Versão 2:** pontes e escudo de spoiler, começando pela Saga do Infinito.
5. **Versão 3:** gibis.
6. **Outros universos.**

## 8. Decisões em aberto

- Só para você e amigos, ou público?
- Algum dia vai ter anúncio ou assinatura? Isso muda o que dá para usar do TMDB.
- Só filmes na versão 1, ou séries da Disney+ também? Recomendo os dois, porque várias ligações passam pelas séries.

## Ferramentas de acabamento conferidas (28/12/2026)

| Ferramenta | Veredito |
|---|---|
| pwa-asset-generator (8.1.7, MIT) | Usar |
| Motion (15.0.3, MIT) e View Transitions API | Usar. Transição na mesma página funciona nos principais navegadores |
| colorthief (3.5.0) ou node-vibrant (4.0.4), ambos MIT | Usar um. Um pôster testado do TMDB permite leitura por outro site (CORS) |
| Iconify, SVG Repo, LottieFiles | Usar conferindo a licença de cada ícone ou animação |
| Mobbin, Dribbble | Só inspiração. Mobbin grátis é limitado |
| Looka, Brandmark | Criar é grátis; baixar o logo é pago |
| Mermaid (13.0.0) | Pesado; só se houver diagrama. Linha do tempo interativa será componente próprio |
| Letterboxd | Só leitura manual. API não atende projeto pessoal; termos proíbem raspagem |
| Notion / Airtable como editor de conteúdo | Opcional. Importar para o banco, não consultar a cada acesso. Airtable grátis: 1.000 chamadas/mês |
| Vercel (Hobby) | Só uso não comercial |
| Cloudflare | Para projeto novo, preferir Workers a Pages |
| wsrv.nl, Cloudinary | Desnecessário no começo: o TMDB já entrega vários tamanhos |
