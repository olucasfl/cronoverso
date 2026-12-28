"use client";

import Link from "next/link";
import titulos from "@/data/titulos.json";
import { PERSONAGENS } from "@/data/personagens";
import { COR_PODER, type Titulo } from "@/lib/cronoverso";
import { Capa, corDaFase } from "./Capa";
import { Retrato } from "./Retrato";
import { usarPoder } from "./Poderes";

const PERSONAGEM = new Map(PERSONAGENS.map((p) => [p.id, p]));
const TITULO = new Map((titulos as Titulo[]).map((t) => [t.id, t]));
const TIPO: Record<string, string> = { filme: "Filme", serie: "Série", especial: "Especial", curta: "Curta" };

/** Atalho para um personagem: foto, nome de herói e nome civil. */
export function LigaPersonagem({ id }: { id: string }) {
  const p = PERSONAGEM.get(id);
  if (!p) return null;
  return (
    <Link href={`/personagens/${p.id}`} className="liga" style={{ "--cor": COR_PODER[p.poder] } as React.CSSProperties} onClick={(e) => usarPoder(p.poder, e.clientX, e.clientY)}>
      <Retrato personagem={p} />
      <span><b>{p.codinome}</b><small>{p.nome}</small></span>
    </Link>
  );
}

/** Atalho para um filme ou série: capa, nome, tipo e ano. */
export function LigaTitulo({ id }: { id: string }) {
  const t = TITULO.get(id);
  if (!t) return null;
  return (
    <Link href={`/titulo/${t.id}`} className="liga" style={{ "--cor": corDaFase(t.fase) } as React.CSSProperties}>
      <Capa titulo={t} className="mini" />
      <span><b>{t.titulo}</b><small>{TIPO[t.tipo]} · {t.lancamento.slice(0, 4)}</small></span>
      <i aria-hidden="true">→</i>
    </Link>
  );
}
