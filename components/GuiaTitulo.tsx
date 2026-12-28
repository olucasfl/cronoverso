"use client";

import Link from "next/link";
import type { Guia } from "@/data/guia";
import { Revelar } from "./Revelar";

export function GuiaTitulo({ guia, visto, nomes, serie }: { guia: Guia; visto: boolean; nomes: Record<string, string>; serie: boolean }) {
  const n = guia.cenas.length;
  return (
    <>
      <section>
        <h2>Cenas extras</h2>
        <p className="meta">
          {n === 0 ? (serie ? "Não temos cena extra registrada no último episódio." : "Não há cena extra em vídeo.") : n === 1 ? "1 cena extra. Vale esperar." : `${n} cenas extras. Vale esperar.`}
        </p>
        <ol className="cenas">
          {guia.cenas.map((cena) => (
            <li key={cena.texto}>
              <b>{cena.quando}</b>
              <Revelar liberado={visto} aviso="O que acontece está oculto.">
                <p>{cena.texto}</p>
              </Revelar>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2>O que o filme não explica</h2>
        <Revelar liberado={visto} aviso="Assista e marque este título para abrir as conexões.">
          <ul className="cenas">
            {guia.conexoes.map((x) => (
              <li key={x.titulo}>
                <b>{x.titulo}</b>
                <p>{x.texto}</p>
                {x.liga && nomes[x.liga] && <Link href={`/titulo/${x.liga}`} className="fonte">{nomes[x.liga]} →</Link>}
              </li>
            ))}
          </ul>
        </Revelar>
      </section>
      <section>
        <h2>Nos quadrinhos</h2>
        <ul className="quem">
          {guia.hqs.map((h) => <li key={h}><span className="arco">{h}</span></li>)}
        </ul>
      </section>
    </>
  );
}
