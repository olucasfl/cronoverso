"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import { casa } from "@/lib/busca";
import type { Titulo } from "@/lib/cronoverso";
import { useVistos } from "@/lib/progresso";
import { Capa } from "./Capa";
import { Retrato } from "./Retrato";
import { Vazio } from "./Vazio";

const TITULOS = [...(titulos as Titulo[])].sort((a, b) => a.lancamento.localeCompare(b.lancamento));
const TIPOS = [["tudo", "Tudo"], ["filme", "Filmes"], ["serie", "Séries"], ["extra", "Curtas e especiais"], ["personagem", "Personagens"]] as const;
type Tipo = (typeof TIPOS)[number][0];
const NOME_TIPO: Record<string, string> = { filme: "Filme", serie: "Série", curta: "Curta", especial: "Especial" };

export function Busca() {
  const { vistos } = useVistos();
  const [termo, setTermo] = useState(useSearchParams().get("q") ?? "");
  const [tipo, setTipo] = useState<Tipo>("tudo");

  // O que foi digitado fica no endereço, para continuar lá ao voltar de um resultado.
  const digitar = (valor: string) => {
    setTermo(valor);
    window.history.replaceState(null, "", valor ? `?q=${encodeURIComponent(valor)}` : window.location.pathname);
  };

  const achados = tipo === "personagem" ? [] : TITULOS.filter(
    (t) => (tipo === "tudo" || (tipo === "extra" ? t.tipo === "curta" || t.tipo === "especial" : t.tipo === tipo)) && casa(termo, [t.titulo, t.original, t.lancamento.slice(0, 4)]),
  );
  // Sem nada digitado, "Tudo" mostra só os títulos: os personagens têm a própria aba.
  const gente = tipo === "personagem" || (tipo === "tudo" && termo.trim()) ? PERSONAGENS.filter((p) => casa(termo, [p.codinome, p.nome, p.ator])) : [];

  return (
    <main className="pagina">
      <p className="sobrelinha">Achar na hora</p>
      <h1>Buscar</h1>
      <input className="busca" type="search" autoFocus placeholder="Nome do filme, série, personagem ou ator" aria-label="Buscar filme, série ou personagem" value={termo} onChange={(e) => digitar(e.target.value)} />
      <div className="seletor" role="group" aria-label="Tipo">
        {TIPOS.map(([v, nome]) => <button key={v} type="button" aria-pressed={tipo === v} onClick={() => setTipo(v)}>{nome}</button>)}
      </div>
      <p className="meta" role="status">{achados.length + gente.length === 1 ? "1 resultado" : `${achados.length + gente.length} resultados`}</p>
      {!achados.length && !gente.length && <Vazio texto="Nada com esse nome por aqui." limpar={() => { digitar(""); setTipo("tudo"); }} />}
      {!!achados.length && (
        <ul className="posteres">
          {achados.map((t) => (
            <li key={t.id}>
              <Link href={`/titulo/${t.id}`}>
                <Capa titulo={t} />
                <b>{t.titulo}</b>
                <small>{vistos.has(t.id) ? "✓ Visto · " : ""}{NOME_TIPO[t.tipo]} · {t.lancamento.slice(0, 4)}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!!gente.length && (
        <>
          {!!achados.length && <h2 className="subtitulo-busca">Personagens</h2>}
          <ul className="posteres">
            {gente.map((p) => (
              <li key={p.id}>
                <Link href={`/personagens/${p.id}`}>
                  <Retrato personagem={p} />
                  <b>{p.codinome}</b>
                  <small>{p.nome}</small>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
