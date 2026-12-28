"use client";

import Link from "next/link";
import { useState } from "react";
import type { Personagem } from "@/lib/cronoverso";
import { corDoPoder, Emblema } from "./Emblema";
import { usarPoder } from "./Poderes";

const LADOS = ["todos", "herói", "anti-herói", "vilão"] as const;

export function GradePersonagens({ personagens }: { personagens: Personagem[] }) {
  const [lado, setLado] = useState<(typeof LADOS)[number]>("todos");
  const [busca, setBusca] = useState("");
  const limpa = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const lista = personagens.filter(
    (p) => (lado === "todos" || p.lado === lado) && limpa(`${p.nome} ${p.codinome}`).includes(limpa(busca)),
  );
  return (
    <main className="pagina">
      <p className="sobrelinha">Quem é quem</p>
      <h1>Personagens</h1>
      <input className="busca" type="search" placeholder="Buscar pelo nome" aria-label="Buscar personagem" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="seletor" role="group" aria-label="Lado">
        {LADOS.map((l) => (
          <button key={l} type="button" aria-pressed={lado === l} onClick={() => setLado(l)}>{l}</button>
        ))}
      </div>
      {lista.length === 0 && <p className="meta">Ninguém com esse nome por aqui ainda.</p>}
      <ul className="grade">
        {lista.map((p) => (
          <li key={p.id} style={{ "--cor": corDoPoder(p.poder) } as React.CSSProperties}>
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
              <Emblema personagem={p} />
              <b>{p.codinome}</b>
              <small>{p.nome}</small>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
