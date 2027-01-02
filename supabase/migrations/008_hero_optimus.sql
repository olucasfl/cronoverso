-- 008: o sexto herói (optimus, "Optimus Prime") passa a valer nas salas online.
-- Rode no SQL Editor do Supabase depois da 007. Só alarga a regra (aceita um valor a mais): não mexe em dados existentes
-- e nenhuma linha atual deixa de passar.
alter table arena.room_members drop constraint if exists members_hero_chk;
alter table arena.room_members add constraint members_hero_chk check (hero in ('armadura', 'tecelao', 'bastiao', 'estrondo', 'colosso', 'optimus'));
