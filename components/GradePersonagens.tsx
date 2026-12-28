"use client";

import Link from "next/link";
import { useState } from "react";
import { COR_PODER, type Personagem } from "@/lib/cronoverso";
import { Retrato } from "./Retrato";
import { Vazio } from "./Vazio";
import { usarPoder } from "./Poderes";

const LADOS = ["todos", "herói", "anti-herói", "vilão"] as const;
const PLURAL = { todos: "Todos", "herói": "Heróis", "anti-herói": "Anti-heróis", "vilão": "Vilões" };

export function GradePersonagens({ personagens }: { personagens: Personagem[] }) {
  const [lado, setLado] = useState<(typeof LADOS)[number]>("todos");
  const [busca, setBusca] = useState("");
  const limpa = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const lista = personagens.filter(
    (p) => (lado === "todos" || p.lado === lado) && limpa(`${p.nome} ${p.codinome}`).includes(limpa(busca)),
  );
  return (
    <>
      <input className="busca" type="search" placeholder="Buscar pelo nome" aria-label="Buscar personagem" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="seletor" role="group" aria-label="Lado">
        {LADOS.map((l) => (
          <button key={l} type="button" aria-pressed={lado === l} onClick={() => setLado(l)}>{PLURAL[l]}</button>
        ))}
      </div>
      {lista.length === 0 && <Vazio texto="Ninguém com esse nome por aqui ainda." limpar={() => { setBusca(""); setLado("todos"); }} />}
      <ul className="grade">
        {lista.map((p) => (
          <li key={p.id} style={{ "--cor": COR_PODER[p.poder] } as React.CSSProperties}>
            <Link
              href={`/personagens/${p.id}`}
              className="carta"
              onClick={(e) => usarPoder(p.poder, e.clientX, e.clientY)}
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 16}deg`);
                e.currentTarget.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 16}deg`);
              }}
              onPointerLeave={(e) => e.currentTarget.removeAttribute("style")}
            >
              <Retrato personagem={p} />
              <b>{p.codinome}</b>
              <small>{p.nome}</small>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
