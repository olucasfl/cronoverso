-- 001: base social do Cronoverso. Perfis públicos com @username.
-- Idempotente: pode rodar mais de uma vez no SQL Editor sem estragar nada.
-- Depois de rodar: Settings > API > "Exposed schemas" > adicionar `social` (ver supabase/README.md).

create schema if not exists social;
grant usage on schema social to anon, authenticated;

create table if not exists social.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  username            text,
  display_name        text not null default '',
  avatar              text,
  bio                 text not null default '',
  username_changed_at timestamptz,
  show_trail          text not null default 'public',
  show_arena          text not null default 'public',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint profiles_username_format check (username is null or username ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_show_trail_chk check (show_trail in ('public', 'friends', 'private')),
  constraint profiles_show_arena_chk check (show_arena in ('public', 'friends', 'private')),
  constraint profiles_bio_len check (char_length(bio) <= 160),
  constraint profiles_name_len check (char_length(display_name) <= 40)
);

create unique index if not exists profiles_username_key on social.profiles (username) where username is not null;

-- updated_at automático
create or replace function social.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_touch on social.profiles;
create trigger profiles_touch before update on social.profiles
  for each row execute function social.touch_updated_at();

-- Todo usuário novo ganha um perfil (sem @username: ele escolhe no primeiro login).
create or replace function social.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into social.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'nome', ''), 40))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created_social on auth.users;
create trigger on_auth_user_created_social after insert on auth.users
  for each row execute function social.handle_new_user();

-- Quem já tinha conta antes desta migration também ganha o perfil.
insert into social.profiles (id, display_name)
select u.id, left(coalesce(u.raw_user_meta_data ->> 'nome', ''), 40)
from auth.users u
on conflict (id) do nothing;

-- Nomes que não podem ser escolhidos.
create or replace function social.username_reserved(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p = any (array[
    'admin','administrador','root','suporte','support','moderador','mod','cronoverso','marvel',
    'arena','perfil','conta','api','app','www','login','sair','entrar','null','undefined','anonimo','sistema'
  ])
$$;

-- Disponibilidade para a tela de escolha (não vaza mais nada que o nome em si).
create or replace function social.username_available(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_username ~ '^[a-z0-9_]{3,20}$'
     and not social.username_reserved(p_username)
     and not exists (select 1 from social.profiles where username = p_username and id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'))
$$;

-- Única porta para mudar o @: valida formato, reservados, unicidade e a troca de 1 vez a cada 30 dias.
create or replace function social.set_username(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  atual text;
  quando timestamptz;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  p_username := lower(btrim(p_username));
  if p_username !~ '^[a-z0-9_]{3,20}$' then raise exception 'invalid_username' using errcode = '22023'; end if;
  if social.username_reserved(p_username) then raise exception 'reserved_username' using errcode = '22023'; end if;

  select username, username_changed_at into atual, quando from social.profiles where id = uid for update;
  if not found then
    insert into social.profiles (id) values (uid);
  end if;
  if atual = p_username then return atual; end if;
  -- a primeira escolha é livre; as seguintes esperam 30 dias
  if atual is not null and quando is not null and quando > now() - interval '30 days' then
    raise exception 'cooldown:%', to_char(quando + interval '30 days', 'YYYY-MM-DD"T"HH24:MI:SSOF') using errcode = 'P0001';
  end if;
  begin
    update social.profiles set username = p_username, username_changed_at = now() where id = uid;
  exception when unique_violation then
    raise exception 'username_taken' using errcode = '23505';
  end;
  return p_username;
end $$;

-- Segurança de linha.
alter table social.profiles enable row level security;

drop policy if exists profiles_select_all on social.profiles;
create policy profiles_select_all on social.profiles for select to anon, authenticated using (true);

drop policy if exists profiles_update_own on social.profiles;
create policy profiles_update_own on social.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Ninguém insere nem apaga direto (o gatilho cria; o apagar vem do auth.users).
-- Colunas editáveis pelo dono: nunca o username (só pela função) nem o id.
revoke all on social.profiles from anon, authenticated;
grant select on social.profiles to anon, authenticated;
grant update (display_name, avatar, bio, show_trail, show_arena) on social.profiles to authenticated;

revoke all on function social.set_username(text) from public;
revoke all on function social.username_available(text) from public;
grant execute on function social.set_username(text) to authenticated;
grant execute on function social.username_available(text) to anon, authenticated;
