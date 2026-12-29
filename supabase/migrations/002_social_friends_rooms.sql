-- 002: amizades, bloqueio, denúncia, estatísticas da Arena e salas online.
-- Idempotente. Rode DEPOIS da 001. Depois de rodar: Settings > API > "Exposed schemas" > adicionar `arena`.

-- =========================================================================
-- social: amizades
-- =========================================================================
create table if not exists social.friendships (
  id         uuid primary key default gen_random_uuid(),
  requester  uuid not null references auth.users (id) on delete cascade,
  addressee  uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_status_chk check (status in ('pending', 'accepted', 'blocked')),
  constraint friendships_not_self check (requester <> addressee)
);
-- um par só pode ter uma linha, não importa quem pediu
create unique index if not exists friendships_pair_key
  on social.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee_idx on social.friendships (addressee, status);

drop trigger if exists friendships_touch on social.friendships;
create trigger friendships_touch before update on social.friendships
  for each row execute function social.touch_updated_at();

create table if not exists social.reports (
  id         uuid primary key default gen_random_uuid(),
  reporter   uuid not null references auth.users (id) on delete cascade,
  reported   uuid not null references auth.users (id) on delete cascade,
  reason     text not null,
  created_at timestamptz not null default now(),
  constraint reports_reason_len check (char_length(reason) between 3 and 500)
);

alter table social.friendships enable row level security;
alter table social.reports enable row level security;
drop policy if exists friendships_select_own on social.friendships;
create policy friendships_select_own on social.friendships for select to authenticated
  using (requester = auth.uid() or addressee = auth.uid());
revoke all on social.friendships, social.reports from anon, authenticated;
grant select on social.friendships to authenticated;

-- A visibilidade padrão é pública (a busca por @ precisa achar as pessoas).
alter table social.profiles alter column show_trail set default 'public';
alter table social.profiles alter column show_arena set default 'public';

create or replace function social.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from social.friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  )
$$;

create or replace function social.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from social.friendships
    where status = 'blocked'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  )
$$;

-- Busca por prefixo do @ (mínimo 2 letras). Não devolve você, nem quem te bloqueou, nem quem você bloqueou.
create or replace function social.search_profiles(p_q text)
returns table (id uuid, username text, display_name text, avatar text)
language plpgsql stable security definer set search_path = '' as $$
declare
  q text := lower(btrim(coalesce(p_q, '')));
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  q := regexp_replace(q, '^@', '');
  if char_length(q) < 2 then return; end if;
  q := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select p.id, p.username, p.display_name, p.avatar
    from social.profiles p
    where p.username is not null
      and p.username like q || '%' escape '\'
      and p.id <> auth.uid()
      and not social.is_blocked(auth.uid(), p.id)
    order by (p.username = regexp_replace(lower(btrim(p_q)), '^@', '')) desc, p.username
    limit 10;
end $$;

-- Pedido de amizade por @. Se a outra pessoa já tinha pedido a você, vira amizade na hora.
create or replace function social.send_friend_request(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  alvo uuid;
  f social.friendships;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select id into alvo from social.profiles where username = lower(btrim(regexp_replace(p_username, '^@', '')));
  if alvo is null then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if alvo = me then raise exception 'self' using errcode = '22023'; end if;
  select * into f from social.friendships
    where least(requester, addressee) = least(me, alvo) and greatest(requester, addressee) = greatest(me, alvo);
  if found then
    if f.status = 'blocked' then return 'blocked'; end if;
    if f.status = 'accepted' then return 'already'; end if;
    if f.requester = me then return 'sent'; end if;
    update social.friendships set status = 'accepted' where id = f.id;
    return 'accepted';
  end if;
  insert into social.friendships (requester, addressee) values (me, alvo);
  return 'sent';
end $$;

create or replace function social.respond_friend_request(p_requester uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_accept then
    update social.friendships set status = 'accepted'
      where requester = p_requester and addressee = me and status = 'pending';
    get diagnostics n = row_count;
    return case when n > 0 then 'accepted' else 'none' end;
  end if;
  delete from social.friendships where requester = p_requester and addressee = me and status = 'pending';
  return 'declined';
end $$;

-- Desfazer amizade ou cancelar pedido enviado (nunca remove um bloqueio de quem bloqueou você).
create or replace function social.remove_friend(p_other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  delete from social.friendships
   where status in ('pending', 'accepted')
     and ((requester = auth.uid() and addressee = p_other) or (requester = p_other and addressee = auth.uid()));
end $$;

create or replace function social.block_user(p_other uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_other = me then raise exception 'self' using errcode = '22023'; end if;
  delete from social.friendships
   where (requester = me and addressee = p_other) or (requester = p_other and addressee = me);
  insert into social.friendships (requester, addressee, status) values (me, p_other, 'blocked');
end $$;

create or replace function social.unblock_user(p_other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  delete from social.friendships where requester = auth.uid() and addressee = p_other and status = 'blocked';
end $$;

create or replace function social.report_user(p_other uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into social.reports (reporter, reported, reason) values (auth.uid(), p_other, btrim(p_reason));
end $$;

-- Lista única para a gaveta: amigos, pedidos recebidos, enviados e bloqueados por você.
create or replace function social.my_friends()
returns table (id uuid, username text, display_name text, avatar text, relation text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar,
         case
           when f.status = 'accepted' then 'friend'
           when f.status = 'blocked' then 'blocked'
           when f.addressee = auth.uid() then 'incoming'
           else 'outgoing'
         end
  from social.friendships f
  join social.profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where (f.requester = auth.uid() or f.addressee = auth.uid())
    and not (f.status = 'blocked' and f.addressee = auth.uid()) -- quem foi bloqueado não vê isso
$$;

-- =========================================================================
-- arena: estatísticas
-- =========================================================================
create schema if not exists arena;
grant usage on schema arena to anon, authenticated;

create table if not exists arena.stats (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  matches    int not null default 0,
  wins       int not null default 0,
  kills      int not null default 0,
  deaths     int not null default 0,
  best_wave  int not null default 0,
  updated_at timestamptz not null default now()
);
alter table arena.stats enable row level security;
drop policy if exists stats_select_own on arena.stats;
create policy stats_select_own on arena.stats for select to authenticated using (user_id = auth.uid());
revoke all on arena.stats from anon, authenticated;
grant select on arena.stats to authenticated;

-- O jogo offline roda no navegador: os números são enviados pelo próprio cliente e por isso têm teto
-- (não é ranking competitivo; ranking de verdade precisa do servidor da partida).
create or replace function arena.record_match(p_won boolean, p_kills int, p_deaths int, p_wave int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into arena.stats as s (user_id, matches, wins, kills, deaths, best_wave)
  values (auth.uid(), 1, case when p_won then 1 else 0 end, least(greatest(p_kills, 0), 100),
          least(greatest(p_deaths, 0), 100), least(greatest(coalesce(p_wave, 0), 0), 100))
  on conflict (user_id) do update set
    matches = s.matches + 1,
    wins = s.wins + case when p_won then 1 else 0 end,
    kills = s.kills + least(greatest(p_kills, 0), 100),
    deaths = s.deaths + least(greatest(p_deaths, 0), 100),
    best_wave = greatest(s.best_wave, least(greatest(coalesce(p_wave, 0), 0), 100)),
    updated_at = now();
end $$;

-- =========================================================================
-- social.public_profile: a ficha da página /perfil/[username], respeitando a privacidade.
-- =========================================================================
create or replace function social.public_profile(p_username text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p social.profiles;
  amigo boolean;
  rel text;
  ver_trilha boolean;
  ver_arena boolean;
  vistos int := null;
  st arena.stats;
  stats jsonb := null;
begin
  select * into p from social.profiles where username = lower(btrim(regexp_replace(coalesce(p_username, ''), '^@', '')));
  if not found then return null; end if;
  if me is not null and me <> p.id and social.is_blocked(me, p.id) then return null; end if;
  amigo := me is not null and (me = p.id or social.are_friends(me, p.id));
  ver_trilha := p.show_trail = 'public' or (p.show_trail = 'friends' and amigo) or me = p.id;
  ver_arena := p.show_arena = 'public' or (p.show_arena = 'friends' and amigo) or me = p.id;

  if ver_trilha then
    select case when jsonb_typeof(u.raw_user_meta_data -> 'vistos') = 'array'
                then jsonb_array_length(u.raw_user_meta_data -> 'vistos') else 0 end
      into vistos from auth.users u where u.id = p.id;
  end if;
  if ver_arena then
    select * into st from arena.stats where user_id = p.id;
    stats := jsonb_build_object('matches', coalesce(st.matches, 0), 'wins', coalesce(st.wins, 0),
      'kills', coalesce(st.kills, 0), 'deaths', coalesce(st.deaths, 0), 'best_wave', coalesce(st.best_wave, 0));
  end if;

  if me is null or me = p.id then rel := case when me = p.id then 'self' else 'anon' end;
  else
    select case when f.status = 'accepted' then 'friend'
                when f.status = 'pending' and f.requester = me then 'outgoing'
                when f.status = 'pending' then 'incoming'
                else 'none' end
      into rel from social.friendships f
      where least(f.requester, f.addressee) = least(me, p.id) and greatest(f.requester, f.addressee) = greatest(me, p.id);
    rel := coalesce(rel, 'none');
  end if;

  return jsonb_build_object(
    'id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar', p.avatar, 'bio', p.bio,
    'created_at', p.created_at, 'relation', rel,
    'trail_visible', ver_trilha, 'titles_seen', vistos,
    'arena_visible', ver_arena, 'arena', stats
  );
end $$;

-- =========================================================================
-- arena: salas online (código de 6 caracteres, convite por amigo, times, pronto)
-- =========================================================================
create table if not exists arena.rooms (
  id         uuid primary key default gen_random_uuid(),
  code       text not null,
  host       uuid not null references auth.users (id) on delete cascade,
  mode       text not null default 'caos',
  map        text,
  difficulty text not null default 'medio',
  status     text not null default 'lobby',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rooms_code_fmt check (code ~ '^[A-Z2-9]{6}$'),
  constraint rooms_mode_chk check (mode in ('duelo', 'arena2v2', 'dominacao', 'caos', 'horda')),
  constraint rooms_diff_chk check (difficulty in ('facil', 'medio', 'dificil')),
  constraint rooms_status_chk check (status in ('lobby', 'playing', 'closed'))
);
create unique index if not exists rooms_code_open_key on arena.rooms (code) where status <> 'closed';

create table if not exists arena.room_members (
  id              uuid primary key default gen_random_uuid(),
  room_id         uuid not null references arena.rooms (id) on delete cascade,
  user_id         uuid references auth.users (id) on delete cascade,
  bot_name        text,
  hero            text not null default 'armadura',
  team            text not null default 'a',
  slot            smallint,
  ready           boolean not null default false,
  team_changed_at timestamptz,
  joined_at       timestamptz not null default now(),
  constraint members_team_chk check (team in ('a', 'b', 'ffa', 'coop', 'spec')),
  constraint members_hero_chk check (hero in ('armadura', 'tecelao', 'bastiao', 'estrondo')),
  constraint members_slot_chk check (slot is null or slot between 0 and 3),
  constraint members_kind_chk check ((user_id is not null) <> (bot_name is not null)),
  constraint members_spec_slot_chk check ((team = 'spec') = (slot is null))
);
create unique index if not exists members_room_user_key on arena.room_members (room_id, user_id) where user_id is not null;
create unique index if not exists members_room_slot_key on arena.room_members (room_id, slot) where slot is not null;
-- um usuário só fica em uma sala por vez
create unique index if not exists members_one_room_key on arena.room_members (user_id) where user_id is not null;

create table if not exists arena.room_invites (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references arena.rooms (id) on delete cascade,
  from_user  uuid not null references auth.users (id) on delete cascade,
  to_user    uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'pending',
  created_at timestamptz not null default now(),
  constraint invites_status_chk check (status in ('pending', 'accepted', 'declined'))
);
create unique index if not exists invites_pending_key on arena.room_invites (room_id, to_user) where status = 'pending';
create index if not exists invites_to_idx on arena.room_invites (to_user, status);

drop trigger if exists rooms_touch on arena.rooms;
create trigger rooms_touch before update on arena.rooms for each row execute function social.touch_updated_at();

-- helpers (security definer evita recursão de RLS)
create or replace function arena.in_room(p_room uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() and exists (select 1 from arena.room_members where room_id = p_room and user_id = p_user)
$$;

alter table arena.rooms enable row level security;
alter table arena.room_members enable row level security;
alter table arena.room_invites enable row level security;
drop policy if exists rooms_select_member on arena.rooms;
create policy rooms_select_member on arena.rooms for select to authenticated using (arena.in_room(id, auth.uid()));
drop policy if exists members_select_member on arena.room_members;
create policy members_select_member on arena.room_members for select to authenticated using (arena.in_room(room_id, auth.uid()));
drop policy if exists invites_select_own on arena.room_invites;
create policy invites_select_own on arena.room_invites for select to authenticated using (to_user = auth.uid() or from_user = auth.uid());
revoke all on arena.rooms, arena.room_members, arena.room_invites from anon, authenticated;
grant select on arena.rooms, arena.room_members, arena.room_invites to authenticated;

-- vagas por time em cada modo (a sala tem 4 vagas de jogador no total, mais espectadores)
create or replace function arena.team_cap(p_mode text, p_team text) returns int
language sql immutable set search_path = '' as $$
  select case
    when p_team = 'spec' then 8
    when p_mode = 'duelo' and p_team in ('a', 'b') then 1
    when p_mode in ('arena2v2', 'dominacao') and p_team in ('a', 'b') then 2
    when p_mode = 'caos' and p_team = 'ffa' then 4
    when p_mode = 'horda' and p_team = 'coop' then 4
    else 0 end
$$;

create or replace function arena.default_team(p_mode text) returns text
language sql immutable set search_path = '' as $$
  select case p_mode when 'caos' then 'ffa' when 'horda' then 'coop' else 'a' end
$$;

-- Primeira vaga livre para jogar neste time (null = cheio). Devolve o slot.
create or replace function arena.free_slot(p_room uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select s::smallint from generate_series(0, 3) s
  where not exists (select 1 from arena.room_members m where m.room_id = p_room and m.slot = s)
  order by s limit 1
$$;

create or replace function arena.team_count(p_room uuid, p_team text) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from arena.room_members where room_id = p_room and team = p_team
$$;

-- time com vaga: tenta o pedido, depois o outro
create or replace function arena.pick_team(p_room uuid, p_mode text, p_want text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare t text;
begin
  foreach t in array array[coalesce(p_want, arena.default_team(p_mode)), arena.default_team(p_mode), 'a', 'b'] loop
    if arena.team_cap(p_mode, t) > 0 and arena.team_count(p_room, t) < arena.team_cap(p_mode, t) then return t; end if;
  end loop;
  return null;
end $$;

create or replace function arena.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare alfabeto text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text; i int;
begin
  loop
    c := '';
    for i in 1..6 loop c := c || substr(alfabeto, 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from arena.rooms where code = c and status <> 'closed');
  end loop;
  return c;
end $$;

create or replace function arena.create_room(p_mode text, p_map text, p_difficulty text, p_hero text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; t text;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  perform arena.leave_room();
  insert into arena.rooms (code, host, mode, map, difficulty)
  values (arena.new_code(), me, p_mode, p_map, coalesce(p_difficulty, 'medio')) returning * into r;
  t := arena.default_team(r.mode);
  insert into arena.room_members (room_id, user_id, hero, team, slot) values (r.id, me, coalesce(p_hero, 'armadura'), t, 0);
  return to_jsonb(r);
end $$;

create or replace function arena.join_room(p_code text, p_hero text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; t text; sl smallint;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into r from arena.rooms where code = upper(btrim(p_code)) and status <> 'closed';
  if not found then raise exception 'room_not_found' using errcode = 'P0002'; end if;
  if arena.in_room(r.id, me) then return to_jsonb(r); end if;
  perform arena.leave_room();
  if r.status = 'playing' then
    insert into arena.room_members (room_id, user_id, hero, team) values (r.id, me, coalesce(p_hero, 'armadura'), 'spec');
    return to_jsonb(r);
  end if;
  t := arena.pick_team(r.id, r.mode, null);
  sl := arena.free_slot(r.id);
  if t is null or sl is null then t := 'spec'; sl := null; end if;
  insert into arena.room_members (room_id, user_id, hero, team, slot) values (r.id, me, coalesce(p_hero, 'armadura'), t, sl);
  return to_jsonb(r);
end $$;

-- Sair: passa o comando ao humano mais antigo; sem humanos, a sala fecha.
create or replace function arena.leave_room() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m arena.room_members; novo uuid;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into m from arena.room_members where user_id = me;
  if not found then return; end if;
  delete from arena.room_members where id = m.id;
  select user_id into novo from arena.room_members where room_id = m.room_id and user_id is not null order by joined_at limit 1;
  if novo is null then
    delete from arena.rooms where id = m.room_id;
  else
    update arena.rooms set host = novo where id = m.room_id and host = me;
  end if;
end $$;

-- Mudar herói, time e pronto. Trocar de time: precisa de vaga e espera 15 s (e não vale com a partida rolando em Duelo/2v2).
create or replace function arena.set_my_state(p_hero text, p_team text, p_ready boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m arena.room_members; r arena.rooms; sl smallint;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into m from arena.room_members where user_id = me for update;
  if not found then raise exception 'not_in_room' using errcode = 'P0002'; end if;
  select * into r from arena.rooms where id = m.room_id;
  if p_hero is not null then update arena.room_members set hero = p_hero, ready = case when r.status = 'lobby' then false else ready end where id = m.id; end if;
  if p_team is not null and p_team <> m.team then
    if m.team_changed_at is not null and m.team_changed_at > now() - interval '15 seconds' then
      raise exception 'team_cooldown' using errcode = 'P0001';
    end if;
    if r.status = 'playing' and r.mode in ('duelo', 'arena2v2') and p_team <> 'spec' then
      raise exception 'locked_during_round' using errcode = 'P0001';
    end if;
    if arena.team_cap(r.mode, p_team) = 0 then raise exception 'invalid_team' using errcode = '22023'; end if;
    if arena.team_count(r.id, p_team) >= arena.team_cap(r.mode, p_team) then raise exception 'team_full' using errcode = 'P0001'; end if;
    if p_team = 'spec' then
      update arena.room_members set team = 'spec', slot = null, ready = false, team_changed_at = now() where id = m.id;
    else
      sl := coalesce(m.slot, arena.free_slot(r.id));
      if sl is null then raise exception 'room_full' using errcode = 'P0001'; end if;
      update arena.room_members set team = p_team, slot = sl, ready = false, team_changed_at = now() where id = m.id;
    end if;
  end if;
  if p_ready is not null then
    update arena.room_members set ready = p_ready and team <> 'spec' where id = m.id;
  end if;
  return (select to_jsonb(x) from arena.room_members x where x.id = m.id);
end $$;

-- Host: modo, mapa e dificuldade. Mudar o modo reorganiza os times e zera os "pronto".
create or replace function arena.set_room(p_mode text, p_map text, p_difficulty text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; m record; t text;
begin
  select * into r from arena.rooms where host = me and status = 'lobby' for update;
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  if p_mode is not null and p_mode <> r.mode then
    update arena.rooms set mode = p_mode where id = r.id;
    -- reencaixa todos os jogadores no padrão do novo modo, na ordem das vagas
    update arena.room_members set team = 'spec', slot = null where room_id = r.id and team <> 'spec';
    for m in select id from arena.room_members where room_id = r.id order by joined_at loop
      t := arena.pick_team(r.id, p_mode, null);
      if t is not null and arena.free_slot(r.id) is not null then
        update arena.room_members set team = t, slot = arena.free_slot(r.id) where id = m.id;
      end if;
    end loop;
  end if;
  update arena.rooms set map = coalesce(p_map, map), difficulty = coalesce(p_difficulty, difficulty) where id = r.id;
  update arena.room_members set ready = false where room_id = r.id;
  return (select to_jsonb(x) from arena.rooms x where x.id = r.id);
end $$;

create or replace function arena.add_bot(p_hero text, p_team text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; t text; sl smallint; n int; row_ arena.room_members;
begin
  select * into r from arena.rooms where host = me and status = 'lobby';
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  t := arena.pick_team(r.id, r.mode, p_team); sl := arena.free_slot(r.id);
  if t is null or sl is null or t = 'spec' then raise exception 'room_full' using errcode = 'P0001'; end if;
  select count(*) + 1 into n from arena.room_members where room_id = r.id and bot_name is not null;
  insert into arena.room_members (room_id, bot_name, hero, team, slot, ready)
  values (r.id, 'Bot ' || n, coalesce(p_hero, 'armadura'), t, sl, true) returning * into row_;
  return to_jsonb(row_);
end $$;

create or replace function arena.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; m arena.room_members;
begin
  select * into r from arena.rooms where host = me;
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  select * into m from arena.room_members where id = p_member and room_id = r.id;
  if not found or m.user_id = me then return; end if;
  delete from arena.room_members where id = m.id;
end $$;

create or replace function arena.start_room() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; faltam int; a int; b int;
begin
  select * into r from arena.rooms where host = me and status = 'lobby' for update;
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  select count(*) into faltam from arena.room_members where room_id = r.id and team <> 'spec' and not ready;
  if faltam > 0 then raise exception 'not_all_ready:%', faltam using errcode = 'P0001'; end if;
  if r.mode in ('duelo', 'arena2v2', 'dominacao') then
    select count(*) into a from arena.room_members where room_id = r.id and team = 'a';
    select count(*) into b from arena.room_members where room_id = r.id and team = 'b';
    if a = 0 or b = 0 then raise exception 'need_both_teams' using errcode = 'P0001'; end if;
  end if;
  update arena.rooms set status = 'playing' where id = r.id;
  return (select to_jsonb(x) from arena.rooms x where x.id = r.id);
end $$;

-- Convites: só entre amigos e só quem está na sala convida.
create or replace function arena.invite_friend(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m arena.room_members;
begin
  select * into m from arena.room_members where user_id = me;
  if not found then raise exception 'not_in_room' using errcode = 'P0002'; end if;
  if not social.are_friends(me, p_user) then raise exception 'not_friends' using errcode = '42501'; end if;
  if arena.in_room(m.room_id, p_user) then return 'in_room'; end if;
  insert into arena.room_invites (room_id, from_user, to_user) values (m.room_id, me, p_user)
  on conflict (room_id, to_user) where status = 'pending' do nothing;
  return 'sent';
end $$;

create or replace function arena.respond_invite(p_invite uuid, p_accept boolean, p_hero text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); i arena.room_invites; code text;
begin
  select * into i from arena.room_invites where id = p_invite and to_user = me and status = 'pending';
  if not found then raise exception 'invite_not_found' using errcode = 'P0002'; end if;
  update arena.room_invites set status = case when p_accept then 'accepted' else 'declined' end where id = i.id;
  if not p_accept then return null; end if;
  select r.code into code from arena.rooms r where r.id = i.room_id and r.status <> 'closed';
  if code is null then raise exception 'room_not_found' using errcode = 'P0002'; end if;
  return arena.join_room(code, p_hero);
end $$;

-- grants: nada é chamável por anon; só as funções públicas por quem está logado
do $$
declare f text;
begin
  for f in select unnest(array[
    'social.search_profiles(text)', 'social.send_friend_request(text)', 'social.respond_friend_request(uuid,boolean)',
    'social.remove_friend(uuid)', 'social.block_user(uuid)', 'social.unblock_user(uuid)', 'social.report_user(uuid,text)',
    'social.my_friends()', 'social.public_profile(text)',
    'arena.record_match(boolean,int,int,int)', 'arena.create_room(text,text,text,text)', 'arena.join_room(text,text)',
    'arena.leave_room()', 'arena.set_my_state(text,text,boolean)', 'arena.set_room(text,text,text)', 'arena.add_bot(text,text)',
    'arena.remove_member(uuid)', 'arena.start_room()', 'arena.invite_friend(uuid)', 'arena.respond_invite(uuid,boolean,text)'
  ]) loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- a ficha pública também abre para quem ainda não entrou
  grant execute on function social.public_profile(text) to anon;
  -- usada pelas políticas de RLS das salas (só responde sobre o próprio usuário)
  grant execute on function arena.in_room(uuid, uuid) to authenticated;
  -- funções internas não são expostas
  revoke all on function social.are_friends(uuid, uuid), social.is_blocked(uuid, uuid),
    arena.free_slot(uuid), arena.team_count(uuid, text), arena.pick_team(uuid, text, text),
    arena.new_code() from public, anon, authenticated;
end $$;

-- Realtime: salas, vagas, convites e amizades chegam sem recarregar (respeitando RLS).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table arena.rooms; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table arena.room_members; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table arena.room_invites; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table social.friendships; exception when duplicate_object then null; end;
  end if;
end $$;
