"use client";

import { useState } from "react";
import { QUADRINHOS } from "@/data/quadrinhos";
import { LigaPersonagem, LigaTitulo } from "./Ligacao";
import { Abas } from "./Abas";
import estilo from "./Quadrinhos.module.css";

export function Quadrinhos() {
  const [aba, setAba] = useState(QUADRINHOS[0].nome);
  const grupo = QUADRINHOS.find((g) => g.nome === aba)!;
  return (
    <main className="pagina">
      <p className="sobrelinha">Do papel para a tela</p>
      <h1>Guia de quadrinhos</h1>
      <p className="intro">Por onde começar a ler e os arcos que inspiraram os filmes e séries. Nenhum texto aqui conta o final.</p>
      <p className="meta">O ano é o do começo da publicação nos Estados Unidos.</p>
      <Abas rotulo="Seções do guia" abas={QUADRINHOS.map((g) => [g.nome, g.nome] as [string, string])} atual={aba} aoMudar={setAba} />
      <section className="painel-aba" key={aba} id="painel" role="tabpanel" aria-label={grupo.nome}>
          <ul className={estilo.lista}>
            {grupo.arcos.map((a) => (
              <li key={`${a.nome}-${a.ano}`} className={estilo.arco}>
                <h3>{a.nome}</h3>
                <p className="meta">{a.ano} · {a.autores}</p>
                <p>{a.porque}</p>
                <p className={estilo.rotulo}>Na tela</p>
                <div className="ligas">{a.titulos.map((id) => <LigaTitulo key={id} id={id} />)}</div>
                {a.personagens.length > 0 && (
                  <>
                    <p className={estilo.rotulo}>Personagens</p>
                    <div className="ligas">{a.personagens.map((id) => <LigaPersonagem key={id} id={id} />)}</div>
                  </>
                )}
              </li>
            ))}
          </ul>
      </section>
    </main>
  );
}
