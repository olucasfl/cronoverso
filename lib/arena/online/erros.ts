/** Mensagem curta em português para os erros que o banco levanta. */
export function erroDaSala(bruto: unknown): string {
  // o banco pode devolver texto, um objeto de erro ou nada; qualquer coisa vira texto antes de comparar
  const msg = typeof bruto === "string" ? bruto : String((bruto as { message?: unknown } | null)?.message ?? bruto ?? "");
  if (/room_not_found/.test(msg)) return "Sala não encontrada. Confira o código.";
  if (/team_cooldown/.test(msg)) return "Espere alguns segundos para trocar de time de novo.";
  if (/locked_during_round/.test(msg)) return "Não dá para trocar de time com o round em andamento.";
  if (/team_full/.test(msg)) return "Esse time está cheio.";
  if (/hero_locked/.test(msg)) return "Na partida o herói não muda. Só no Treino livre.";
  if (/room_full/.test(msg)) return "A sala está cheia.";
  if (/not_all_ready/.test(msg)) return "Ainda tem jogador sem estar pronto.";
  if (/need_both_teams/.test(msg)) return "Precisa de pelo menos um jogador em cada time.";
  if (/not_friends/.test(msg)) return "Só dá para convidar amigos.";
  if (/not_host/.test(msg)) return "Só o Host pode fazer isso.";
  if (/not_in_room/.test(msg)) return "Crie ou entre em uma sala antes de convidar.";
  if (/invite_not_found/.test(msg)) return "Esse convite não vale mais.";
  if (/rooms_mode_chk|23514/.test(msg)) return "Esse modo não funciona em sala online. Escolha outro modo.";
  if (/not_authenticated|JWT|jwt/.test(msg)) return "Você precisa entrar na sua conta para criar ou entrar em salas.";
  if (/PGRST106|Invalid schema|schema must be one of/i.test(msg)) return "O banco ainda não expõe o schema \"arena\". No Supabase: Settings > API > Exposed schemas > adicione arena.";
  if (/PGRST202|Could not find the function|does not exist|42883|42P01/i.test(msg)) return "As tabelas da Arena não estão no banco. Rode as migrações 002 a 005 no Supabase.";
  if (/permission denied|42501/i.test(msg)) return "Sem permissão no banco da Arena. Reaplique a migração 002 (os grants).";
  return "Não deu certo. Tente de novo.";
}
