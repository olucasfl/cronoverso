import Link from "next/link";
import titulos from "@/data/titulos.json";
import { PERSONAGENS } from "@/data/personagens";
import { QUADRINHOS } from "@/data/quadrinhos";
import estilo from "./Quadrinhos.module.css";

const TITULOS = new Map(titulos.map((t) => [t.id, t.titulo]));
const NOMES = new Map(PERSONAGENS.map((p) => [p.id, p.codinome]));

export function Quadrinhos() {
  return (
    <main className="pagina">
      <p className="sobrelinha">Do papel para a tela</p>
      <h1>Guia de quadrinhos</h1>
      <p className="intro">Por onde começar a ler e os arcos que inspiraram os filmes e séries. Nenhum texto aqui conta o final.</p>
      <p className="meta">O ano é o do começo da publicação nos Estados Unidos.</p>
      {QUADRINHOS.map((grupo) => (
        <section key={grupo.nome} className={estilo.grupo}>
          <h2>{grupo.nome}</h2>
          <ul className={estilo.lista}>
            {grupo.arcos.map((a) => (
              <li key={`${a.nome}-${a.ano}`} className={estilo.arco}>
                <h3>{a.nome}</h3>
                <p className="meta">{a.ano} · {a.autores}</p>
                <p>{a.porque}</p>
                <p className={estilo.rotulo}>Na tela</p>
                <p className="quem">
                  {a.titulos.map((id) => (
                    <Link key={id} href={`/titulo/${id}`}>{TITULOS.get(id)}</Link>
                  ))}
                </p>
                {a.personagens.length > 0 && (
                  <>
                    <p className={estilo.rotulo}>Personagens</p>
                    <p className="quem">
                      {a.personagens.map((id) => (
                        <Link key={id} href={`/personagens/${id}`}>{NOMES.get(id)}</Link>
                      ))}
                    </p>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
