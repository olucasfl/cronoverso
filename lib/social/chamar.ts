"use client";

import { convidarComChecagem } from "@/lib/arena/online/convidar";
import { modoParaSala } from "@/lib/arena/online/modoSala";
import { carregarSala, criarSala } from "@/lib/arena/online/salas";
import { loadPrefs } from "@/lib/arena/storage";

export type ResultadoChamar = { ok: true; codigo: string; novaSala: boolean } | { ok: false; aviso: string };

/**
 * "Chamar pra jogar" de qualquer página do Cronoverso: usa a sala em que você já está ou abre uma nova (no modo e herói das suas
 * opções) e manda o convite. O amigo recebe o aviso animado onde estiver; você segue para a Arena pelo botão que a tela mostra.
 */
export async function chamarParaJogar(amigo: string): Promise<ResultadoChamar> {
  let { sala, membros } = await carregarSala();
  let novaSala = false;
  if (!sala) {
    const p = loadPrefs();
    const r = await criarSala(modoParaSala(p.mode), null, p.difficulty, p.hero);
    if (!r.ok) return { ok: false, aviso: r.aviso };
    novaSala = true;
    ({ sala, membros } = await carregarSala());
    if (!sala) return { ok: false, aviso: "Não consegui abrir a sala. Tente de novo." };
  }
  const c = await convidarComChecagem(sala, membros, amigo);
  return c.ok ? { ok: true, codigo: sala.code, novaSala } : { ok: false, aviso: c.aviso };
}
