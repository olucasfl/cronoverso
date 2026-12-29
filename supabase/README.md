# Supabase do Cronoverso

Dois schemas no mesmo projeto, com a mesma conta (`auth.users`):

| Schema | De quem é | Conteúdo |
|---|---|---|
| `social` | Cronoverso | perfis, amizades, convites, privacidade |
| `arena` | O jogo | estatísticas, histórico, configurações, salas |

Regra: o `arena` lê o `social` (quem é, avatar, amigos); o site lê o `arena` só por views públicas. Nada escreve no schema do outro.

## Como aplicar uma migration
1. Abra o painel do Supabase > **SQL Editor** > New query.
2. Cole o arquivo de `supabase/migrations/` inteiro e rode. Todas são idempotentes.
3. Rode na ordem numérica.

## Passo manual (uma vez só)
O Supabase só entrega à API os schemas que estão expostos. Vá em **Settings > API > Exposed schemas** e adicione `social` (depois `arena`). Sem isso o site recebe "schema must be one of the following".

## Migrations
- `001_social_profiles.sql`: `social.profiles`, gatilho de criação, RLS, `social.set_username` (troca de @ 1x a cada 30 dias) e `social.username_available`.
- `002_social_friends_rooms.sql`: amizades (pedido, aceitar, bloquear, denunciar), busca por @, `social.public_profile` (ficha pública respeitando a privacidade), `arena.stats` + `arena.record_match`, e as salas online (`arena.rooms`, `room_members`, `room_invites`) com código de 6 caracteres, times, pronto, bots e convites. Depois de rodar, exponha também o schema `arena` (Settings > API > Exposed schemas).
