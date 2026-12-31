"use client";

import { supabase } from "@/lib/conta";
import { detalheEfetivo, type Detalhe } from "@/lib/social/atividade";
import { detalhesDePresenca, mapaDePresenca } from "./presencaCore";
import type { Atividade } from "./tipos";

/**
 * Um único canal de presença para o app inteiro. O layout registra "site" em toda página; a Arena e a aba Social registram a
 * atividade mais específica. Dois canais com o mesmo nome no mesmo cliente se atrapalham, por isso tudo passa por aqui.
 */
type Canal = ReturnType<NonNullable<typeof supabase>["channel"]>;
const registros = new Map<symbol, Detalhe>();
const ouvintes = new Set<() => void>();
let canal: Canal | null = null;
let dono: string | null = null;
let mapa: Record<string, Atividade> = {};
let detalhes: Record<string, Detalhe> = {};

const avisar = () => ouvintes.forEach((f) => f());
const publicar = () => { const d = detalheEfetivo([...registros.values()]); if (canal && d) void canal.track({ atividade: d.atividade, modo: d.modo, heroi: d.heroi }); };

function abrir(eu: string) {
  if (!supabase) return;
  const c = supabase.channel("cronoverso-presenca", { config: { presence: { key: eu } } });
  c.on("presence", { event: "sync" }, () => {
    const estado = c.presenceState() as Record<string, { atividade?: Atividade; modo?: string; heroi?: string }[]>;
    mapa = mapaDePresenca(estado); detalhes = detalhesDePresenca(estado); avisar();
  })
    .subscribe((s) => { if (s === "SUBSCRIBED") publicar(); });
  canal = c; dono = eu;
}
function fechar() {
  if (canal && supabase) void supabase.removeChannel(canal);
  canal = null; dono = null; mapa = {}; detalhes = {}; avisar();
}

/** Entra na presença como `eu`. Devolve a função que sai; o canal fecha quando ninguém mais está registrado. */
export function registrarPresenca(id: symbol, eu: string, atividade: Atividade, extra?: { modo?: string; heroi?: string }): () => void {
  if (dono && dono !== eu) { registros.clear(); fechar(); }
  registros.set(id, { atividade, ...extra });
  if (!canal) abrir(eu); else publicar();
  return () => { registros.delete(id); if (registros.size === 0) fechar(); else publicar(); };
}
export function mudarAtividade(id: symbol, atividade: Atividade, extra?: { modo?: string; heroi?: string }) { if (registros.has(id)) { registros.set(id, { atividade, ...extra }); publicar(); } }
export const assinarPresenca = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const mapaAtual = () => mapa;
export const detalhesAtuais = () => detalhes;
