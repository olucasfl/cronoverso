-- 007: bot nunca trava o "Iniciar partida".
-- Rode no SQL Editor do Supabase depois da 006. Só troca a função start_room (create or replace): nenhum dado muda.
-- Antes, trocar modo ou dificuldade zerava o "pronto" de todos, bots inclusos, e o líder não conseguia iniciar porque o bot nunca fica pronto sozinho.
-- Agora só as pessoas precisam estar prontas.
create or replace function arena.start_room() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r arena.rooms; faltam int; a int; b int;
begin
  select * into r from arena.rooms where host = me and status = 'lobby' for update;
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  select count(*) into faltam from arena.room_members where room_id = r.id and team <> 'spec' and bot_name is null and not ready;
  if faltam > 0 then raise exception 'not_all_ready:%', faltam using errcode = 'P0001'; end if;
  if r.mode in ('duelo', 'arena2v2', 'dominacao') then
    select count(*) into a from arena.room_members where room_id = r.id and team = 'a';
    select count(*) into b from arena.room_members where room_id = r.id and team = 'b';
    if a = 0 or b = 0 then raise exception 'need_both_teams' using errcode = 'P0001'; end if;
  end if;
  update arena.rooms set status = 'playing' where id = r.id;
  return (select to_jsonb(x) from arena.rooms x where x.id = r.id);
end $$;
