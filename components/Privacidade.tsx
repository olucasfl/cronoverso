"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { meuPerfil, salvarPerfil } from "@/lib/social/profiles";
import type { Perfil, Visibilidade } from "@/lib/social/types";

const OPCOES: [Visibilidade, string][] = [["public", "Público"], ["friends", "Só amigos"], ["private", "Privado"]];

/** Quem pode ver o progresso da trilha e as estatísticas da Arena no seu perfil público. */
export function Privacidade() {
  const [p, setP] = useState<Perfil | null>(null);
  const [aviso, setAviso] = useState("");
  useEffect(() => { void meuPerfil().then(setP); }, []);
  if (!p) return null;

  async function mudar(campo: "show_trail" | "show_arena", v: Visibilidade) {
    const ok = await salvarPerfil({ [campo]: v });
    if (ok) setP((x) => (x ? { ...x, [campo]: v } : x));
    setAviso(ok ? "Salvo." : "Não deu para salvar. Tente de novo.");
  }

  return (
    <div className="privacidade-perfil">
      {([["show_trail", "Progresso da Trilha"], ["show_arena", "Estatísticas da Arena"]] as const).map(([campo, nome]) => (
        <fieldset key={campo} className="ajuste">
          <legend>{nome}: quem pode ver</legend>
          <div className="modos">
            {OPCOES.map(([v, rotulo]) => <button key={v} type="button" aria-pressed={p[campo] === v} onClick={() => mudar(campo, v)}>{rotulo}</button>)}
          </div>
        </fieldset>
      ))}
      <p role="status" className="meta">{aviso}</p>
      {p.username && <Link href={`/perfil/${p.username}`} className="fonte">Ver meu perfil público (@{p.username}) →</Link>}
    </div>
  );
}
