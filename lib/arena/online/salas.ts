"use client";

import { supabase } from "@/lib/conta";
import type { Difficulty, GameModeId, HeroId } from "../core/types";
import type { Convite, Membro, Quem, Sala, TimeSala } from "./tipos";

const arena = () => supabase!.schema("arena");
const social = () => supabase!.schema("social");

export const meuId = async (): Promise<string | null> => (typeof window !== "undefined" && process.env.NODE_ENV !== "production" && (window as unknown as { __arenaTestUser?: string }).__arenaTestUser) || (supabase ? (await supabase.auth.getSession()).data.session?.user.id ?? null : null);

/** Mensagem curta em português para os erros que o banco levanta. */
export function erroDaSala(msg: string): string {
  if (/room_not_found/.test(msg)) return "Sala não encontrada. Confira o código.";
  if (/team_cooldown/.test(msg)) return "Espere alguns segundos para trocar de time de novo.";
  if (/locked_during_round/.test(msg)) return "Não dá para trocar de time com o round em andamento.";
  if (/team_full/.test(msg)) return "Esse time está cheio.";
  if (/room_full/.test(msg)) return "A sala está cheia.";
  if (/not_all_ready/.test(msg)) return "Ainda tem jogador sem estar pronto.";
  if (/need_both_teams/.test(msg)) return "Precisa de pelo menos um jogador em cada time.";
  if (/not_friends/.test(msg)) return "Só dá para convidar amigos.";
  if (/not_host/.test(msg)) return "Só o Host pode fazer isso.";
  if (/not_authenticated|JWT|jwt/.test(msg)) return "Você precisa entrar na sua conta para criar ou entrar em salas.";
  if (/PGRST106|Invalid schema|schema must be one of/i.test(msg)) return "O banco ainda não expõe o schema \"arena\". No Supabase: Settings > API > Exposed schemas > adicione arena.";
  if (/PGRST202|Could not find the function|does not exist|42883|42P01/i.test(msg)) return "As tabelas da Arena não estão no banco. Rode as migrações 002 e 003 no Supabase.";
  if (/permission denied|42501/i.test(msg)) return "Sem permissão no banco da Arena. Reaplique a migração 002 (os grants).";
  return "Não deu certo. Tente de novo.";
}

type R<T> = { ok: true; dados: T } | { ok: false; aviso: string };
async function chamar<T>(fn: string, args: Record<string, unknown> = {}): Promise<R<T>> {
  if (!supabase) return { ok: false, aviso: "As contas não estão ativas neste ambiente." };
  const { data, error } = await arena().rpc(fn, args);
  if (error) console.error(`[arena] ${fn} falhou:`, error.code, error.message);
  return error ? { ok: false, aviso: erroDaSala(`${error.code ?? ""} ${error.message}`) } : { ok: true, dados: data as T };
}

export const criarSala = (mode: GameModeId, map: string | null, difficulty: Difficulty, hero: HeroId) =>
  chamar<Sala>("create_room", { p_mode: mode, p_map: map, p_difficulty: difficulty, p_hero: hero });
export const entrarPorCodigo = (code: string, hero: HeroId) => chamar<Sala>("join_room", { p_code: code, p_hero: hero });
export const sairDaSala = () => chamar<null>("leave_room");
export const meuEstado = (hero: HeroId | null, team: TimeSala | null, ready: boolean | null) => chamar<Membro>("set_my_state", { p_hero: hero, p_team: team, p_ready: ready });
export const configurarSala = (mode: GameModeId | null, map: string | null, difficulty: Difficulty | null) => chamar<Sala>("set_room", { p_mode: mode, p_map: map, p_difficulty: difficulty });
export const adicionarBot = (hero: HeroId, team: TimeSala | null) => chamar<Membro>("add_bot", { p_hero: hero, p_team: team });
export const removerMembro = (id: string) => chamar<null>("remove_member", { p_member: id });
export const iniciarSala = () => chamar<Sala>("start_room");
/** Host: avisa se um round está valendo (a troca de time fica bloqueada só nele). Exige a migration 003; sem ela, ignora o erro. */
export const rodadaValendo = (live: boolean) => chamar<null>("set_round_live", { p_live: live });
/** Host: devolve a sala para o lobby quando a partida acaba. Exige a migration 003. */
export const encerrarPartida = () => chamar<Sala>("finish_room");
export const convidarAmigo = (userId: string) => chamar<string>("invite_friend", { p_user: userId });
export const responderConvite = (id: string, aceitar: boolean, hero: HeroId) => chamar<Sala | null>("respond_invite", { p_invite: id, p_accept: aceitar, p_hero: hero });

/** Sala em que eu estou (ou null) com todas as vagas. As políticas de RLS só deixam ver a própria sala. */
export async function carregarSala(): Promise<{ sala: Sala | null; membros: Membro[] }> {
  if (!supabase) return { sala: null, membros: [] };
  const { data: salas } = await arena().from("rooms").select("*").neq("status", "closed").limit(1);
  const sala = ((salas as Sala[] | null) ?? [])[0] ?? null;
  if (!sala) return { sala: null, membros: [] };
  const { data: ms } = await arena().from("room_members").select("*").eq("room_id", sala.id).order("joined_at");
  return { sala, membros: (ms as Membro[]) ?? [] };
}

export async function convitesPendentes(): Promise<Convite[]> {
  if (!supabase) return [];
  const { data } = await arena().from("room_invites").select("*").eq("status", "pending").order("created_at", { ascending: false });
  return (data as Convite[]) ?? [];
}

/** Nome e foto de quem está na sala (ou convidou). */
export async function quemSao(ids: string[]): Promise<Record<string, Quem>> {
  if (!supabase || ids.length === 0) return {};
  const { data } = await social().from("profiles").select("id, username, display_name, avatar").in("id", [...new Set(ids)]);
  return Object.fromEntries(((data as Quem[]) ?? []).map((p) => [p.id, p]));
}
