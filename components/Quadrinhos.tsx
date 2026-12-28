import { QUADRINHOS } from "@/data/quadrinhos";
import { LigaPersonagem, LigaTitulo } from "./Ligacao";
import estilo from "./Quadrinhos.module.css";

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
      ))}
    </main>
  );
}
