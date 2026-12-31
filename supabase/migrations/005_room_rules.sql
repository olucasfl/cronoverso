-- 005: regras de sala durante e antes da partida.
-- Rode no SQL Editor do Supabase depois da 004. Não mexe em dados existentes.
--  * sala cheia (4 jogadores no lobby, 8 espectadores na partida) recusa quem entra e quem é convidado (room_full);
--  * o herói não muda com a partida em andamento (hero_locked);
--  * se o líder sai no meio da partida, a partida termina para todos e o comando passa ao humano mais antigo.

create or replace function arena.join_room(p_code text, p_hero text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; t text; sl smallint;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into r from arena.rooms where code = upper(btrim(p_code)) and status <> 'closed';
  if not found then raise exception 'room_not_found' using errcode = 'P0002'; end if;
  if arena.in_room(r.id, me) then return to_jsonb(r); end if;
  -- confere a lotação ANTES de sair da sala atual: quem tenta entrar numa sala cheia não perde a que já tem
  if r.status = 'playing' then
    if arena.team_count(r.id, 'spec') >= arena.team_cap(r.mode, 'spec') then raise exception 'room_full' using errcode = 'P0001'; end if;
  else
    t := arena.pick_team(r.id, r.mode, null);
    sl := arena.free_slot(r.id);
    if t is null or sl is null then raise exception 'room_full' using errcode = 'P0001'; end if;
  end if;
  perform arena.leave_room();
  if r.status = 'playing' then
    insert into arena.room_members (room_id, user_id, hero, team) values (r.id, me, coalesce(p_hero, 'armadura'), 'spec');
    return to_jsonb(r);
  end if;
  t := arena.pick_team(r.id, r.mode, null);
  sl := arena.free_slot(r.id);
  insert into arena.room_members (room_id, user_id, hero, team, slot) values (r.id, me, coalesce(p_hero, 'armadura'), t, sl);
  return to_jsonb(r);
end $$;

create or replace function arena.invite_friend(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m arena.room_members; r arena.rooms;
begin
  select * into m from arena.room_members where user_id = me;
  if not found then raise exception 'not_in_room' using errcode = 'P0002'; end if;
  if not social.are_friends(me, p_user) then raise exception 'not_friends' using errcode = '42501'; end if;
  if arena.in_room(m.room_id, p_user) then return 'in_room'; end if;
  select * into r from arena.rooms where id = m.room_id;
  if r.status = 'playing' then
    if arena.team_count(r.id, 'spec') >= arena.team_cap(r.mode, 'spec') then raise exception 'room_full' using errcode = 'P0001'; end if;
  elsif arena.pick_team(r.id, r.mode, null) is null or arena.free_slot(r.id) is null then
    raise exception 'room_full' using errcode = 'P0001';
  end if;
  insert into arena.room_invites (room_id, from_user, to_user) values (m.room_id, me, p_user)
  on conflict (room_id, to_user) where status = 'pending' do nothing;
  return 'sent';
end $$;

create or replace function arena.set_my_state(p_hero text, p_team text, p_ready boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m arena.room_members; r arena.rooms; sl smallint;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into m from arena.room_members where user_id = me for update;
  if not found then raise exception 'not_in_room' using errcode = 'P0002'; end if;
  select * into r from arena.rooms where id = m.room_id;
  if p_hero is not null and p_hero <> m.hero then
    if r.status = 'playing' then raise exception 'hero_locked' using errcode = 'P0001'; end if;
    update arena.room_members set hero = p_hero, ready = case when r.status = 'lobby' then false else ready end where id = m.id;
  end if;
  if p_team is not null and p_team <> m.team then
    if m.team_changed_at is not null and m.team_changed_at > now() - interval '15 seconds' then
      raise exception 'team_cooldown' using errcode = 'P0001';
    end if;
    if r.status = 'playing' and r.round_live and r.mode in ('duelo', 'arena2v2') and p_team <> 'spec' then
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

-- Sair: passa o comando ao humano mais antigo; sem humanos, a sala fecha.
-- Se quem sai é o líder no meio da partida, a partida termina para todos (o líder roda a simulação).
create or replace function arena.leave_room() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m arena.room_members; r arena.rooms; novo uuid;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into m from arena.room_members where user_id = me;
  if not found then return; end if;
  select * into r from arena.rooms where id = m.room_id;
  delete from arena.room_members where id = m.id;
  select user_id into novo from arena.room_members where room_id = m.room_id and user_id is not null order by joined_at limit 1;
  if novo is null then
    delete from arena.rooms where id = m.room_id;
  elsif r.host = me then
    if r.status = 'playing' then
      update arena.rooms set status = 'lobby', round_live = false where id = r.id;
      update arena.room_members set ready = (bot_name is not null) where room_id = r.id and team <> 'spec';
    end if;
    update arena.rooms set host = novo where id = r.id;
  end if;
end $$;

grant execute on function arena.join_room(text, text), arena.invite_friend(uuid), arena.set_my_state(text, text, boolean), arena.leave_room() to authenticated;
