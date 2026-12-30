-- 004: controles do líder da sala (promover, trocar time/herói de outro membro).
-- Rode no SQL Editor do Supabase depois da 003. Não mexe em dados existentes.

create or replace function arena.promote_host(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; m arena.room_members;
begin
  select * into r from arena.rooms where host = me and status = 'lobby';
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  select * into m from arena.room_members where id = p_member and room_id = r.id;
  if not found or m.user_id is null or m.user_id = me then return; end if; -- só outra pessoa (bot não lidera)
  update arena.rooms set host = m.user_id where id = r.id;
end $$;

-- Líder muda o herói de um BOT e/ou o time de um membro (pessoa ou bot). O herói de uma pessoa continua sendo escolha dela.
create or replace function arena.set_member(p_member uuid, p_hero text, p_team text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; m arena.room_members;
begin
  select * into r from arena.rooms where host = me and status = 'lobby';
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  select * into m from arena.room_members where id = p_member and room_id = r.id;
  if not found then raise exception 'room_not_found' using errcode = 'P0002'; end if;
  if p_hero is not null and m.bot_name is not null then update arena.room_members set hero = p_hero where id = m.id; end if;
  if p_team is not null and p_team <> m.team then
    if arena.team_cap(r.mode, p_team) = 0 or p_team = 'spec' then raise exception 'invalid_team' using errcode = '22023'; end if;
    if arena.team_count(r.id, p_team) >= arena.team_cap(r.mode, p_team) then raise exception 'team_full' using errcode = 'P0001'; end if;
    update arena.room_members set team = p_team, ready = case when m.bot_name is not null then true else false end where id = m.id;
  end if;
  return (select to_jsonb(x) from arena.room_members x where x.id = m.id);
end $$;

grant execute on function arena.promote_host(uuid), arena.set_member(uuid, text, text) to authenticated;
