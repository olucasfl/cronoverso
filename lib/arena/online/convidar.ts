"use client";
import { convidarAmigo } from "./salas";
import { lotacao } from "./lotacao";
import type { Membro, Sala } from "./tipos";

/** Convida conferindo antes a lotação (o banco também confere, mas o aviso sai na hora e sem ida à rede). */
export async function convidarComChecagem(sala: Sala | null, membros: Membro[], userId: string): Promise<{ ok: true } | { ok: false; aviso: string }> {
  if (sala) { const l = lotacao(sala, membros); if (l.cheia) return { ok: false, aviso: l.aviso }; }
  const r = await convidarAmigo(userId);
  return r.ok ? { ok: true } : { ok: false, aviso: r.aviso };
}
