-- 003: partida online. Rodar DEPOIS da 002, no SQL Editor do Supabase (cola tudo e executa).
-- 1) rooms.round_live: o Host avisa quando um round está valendo, para o bloqueio de troca de time valer só nele.
-- 2) arena.set_round_live(bool): só o Host da sala em partida.
-- 3) arena.finish_room(): o Host devolve a sala para o lobby quando a partida acaba.
-- 4) set_my_state: a trava de time em Duelo/2v2 agora vale só com round_live = true (antes valia a partida inteira).

alter table arena.rooms add column if not exists round_live boolean not null default false;

create or replace function arena.set_round_live(p_live boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  update arena.rooms set round_live = coalesce(p_live, false) where host = me and status = 'playing' and round_live is distinct from coalesce(p_live, false);
end $$;

create or replace function arena.finish_room() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into r from arena.rooms where host = me and status = 'playing' for update;
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  update arena.rooms set status = 'lobby', round_live = false where id = r.id;
  update arena.room_members set ready = (bot_name is not null) where room_id = r.id and team <> 'spec';
  return (select to_jsonb(x) from arena.rooms x where x.id = r.id);
end $$;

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

revoke all on function arena.set_round_live(boolean) from public, anon;
revoke all on function arena.finish_room() from public, anon;
grant execute on function arena.set_round_live(boolean) to authenticated;
grant execute on function arena.finish_room() to authenticated;
