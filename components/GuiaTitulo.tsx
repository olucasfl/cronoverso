"use client";

import Link from "next/link";
import type { Guia } from "@/data/guia";
import { QUADRINHOS } from "@/data/quadrinhos";
import titulos from "@/data/titulos.json";
import { COR_PODER, podeMostrar, type Personagem, type Ponte, type Titulo } from "@/lib/cronoverso";
import { TMDB } from "@/lib/imagens";
import { useLiberacao } from "@/lib/preferencias";
import { traduzirPapel } from "@/lib/papeis";
import { Capa } from "./Capa";
import { LigaTitulo } from "./Ligacao";
import { usarPoder } from "./Poderes";
import { Retrato } from "./Retrato";
import { Revelar } from "./Revelar";

/* Cada aba da página do título tem o seu próprio desenho. */

const PORID = new Map((titulos as Titulo[]).map((t) => [t.id, t]));

export const arcosDoTitulo = (id: string) => QUADRINHOS.flatMap((g) => g.arcos).filter((a) => a.titulos.includes(id));

/** Lista de conferência e, quando há um lembrete ligado a outro título, a capa dele. */
export function AntesDoPlay({ titulo, guia, pontes, vistos }: { titulo: Titulo; guia?: Guia; pontes: Ponte[]; vistos: Set<string> }) {
  const sinopse = TMDB[titulo.id]?.sinopse;
  return (
    <div className="aba-antes">
      {sinopse && <p className="intro">{sinopse}</p>}
      <section>
        <h2>Antes de dar play</h2>
        {guia && (
          <ul className="checagem">
            {guia.antes.map((d) => <li key={d}>{d}</li>)}
          </ul>
        )}
        {!guia && pontes.length === 0 && <p className="meta">Ainda não escrevemos o guia deste título.</p>}
        {pontes.map((ponte) => (
          <article key={ponte.texto} className="lembrete">
            <ul className="vale-ver" aria-label="Vale ter visto">
              {ponte.exige.map((id) => (
                <li key={id}>
                  <Link href={`/titulo/${id}`}>
                    <Capa titulo={PORID.get(id)!} />
                    <span>{vistos.has(id) ? "✓ Já viu" : "Vale ter visto"}</span>
                    <b>{PORID.get(id)!.titulo}</b>
                  </Link>
                </li>
              ))}
            </ul>
            <Revelar
              liberado={podeMostrar(ponte.exige, vistos)}
              aviso={`Spoiler de: ${ponte.exige.filter((id) => !vistos.has(id)).map((id) => PORID.get(id)!.titulo).join(", ")}.`}
            >
              <p className="ponte">{ponte.texto}</p>
            </Revelar>
          </article>
        ))}
      </section>
    </div>
  );
}

// Onde a cena fica, numa barra que vai do filme ao fim dos créditos.
const POSICAO = { "Antes dos créditos": 62, "Meio dos créditos": 80, "Final dos créditos": 96 };

export function CenasExtras({ guia, visto, serie }: { guia: Guia; visto: boolean; serie: boolean }) {
  const n = guia.cenas.length;
  return (
    <section className="aba-cenas">
      <h2>Cenas extras</h2>
      <div className="contador">
        <strong>{n}</strong>
        <p>
          <b>{n === 1 ? "cena extra" : "cenas extras"}</b>
          <span>{n > 0 ? "Vale esperar." : serie ? "Não temos cena extra registrada no último episódio." : "Não há cena extra em vídeo."}</span>
        </p>
      </div>
      <ol>
        {guia.cenas.map((cena, i) => (
          <li key={cena.texto} style={{ animationDelay: `${i * 0.08}s` }}>
            <b>{cena.quando}</b>
            <span className="rolo" aria-hidden="true" style={{ "--p": `${POSICAO[cena.quando]}%` } as React.CSSProperties}><i /></span>
            <small aria-hidden="true"><span>{serie ? "Episódio" : "Filme"}</span><span>Fim dos créditos</span></small>
            <Revelar liberado={visto} aviso="O que acontece está oculto.">
              <p>{cena.texto}</p>
            </Revelar>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Linha que sai deste título e chega às conexões. Tudo aqui é spoiler. */
export function NaoExplica({ titulo, guia, visto }: { titulo: Titulo; guia: Guia; visto: boolean }) {
  return (
    <section className="aba-explica">
      <h2>{titulo.tipo === "serie" ? "O que a série não explica" : "O que o filme não explica"}</h2>
      <div className="origem">
        <Capa titulo={titulo} className="mini" />
        <p><b>{titulo.titulo}</b><span>Ponto de partida das conexões</span></p>
      </div>
      <Revelar liberado={visto} aviso="Assista e marque este título para abrir as conexões.">
        <ol className="teia">
          {guia.conexoes.map((x, i) => (
            <li key={x.titulo} style={{ animationDelay: `${i * 0.08}s` }}>
              <h3>{x.titulo}</h3>
              <p>{x.texto}</p>
              {x.liga && <LigaTitulo id={x.liga} />}
            </li>
          ))}
        </ol>
      </Revelar>
    </section>
  );
}

export function Elenco({ titulo, personagens, vistos }: { titulo: Titulo; personagens: Personagem[]; vistos: Set<string> }) {
  const libera = useLiberacao();
  const atores = TMDB[titulo.id]?.elenco ?? [];
  // Surpresas trancadas vão para o fim, para a posição não entregar quem é.
  const cartoes = personagens
    .map((p) => ({ p, liberado: libera.aparicao(p.aparicoes.find((a) => a.titulo === titulo.id)!) }))
    .toSorted((a, b) => Number(!a.liberado) - Number(!b.liberado));
  return (
    <section className="aba-elenco">
      <h2>Quem aparece</h2>
      {personagens.length === 0 && <p className="meta">Ainda não cadastramos os personagens deste título.</p>}
      <ul className="duplas">
        {cartoes.map(({ p, liberado }) => {
          // Só mostra o ator quando ele está no elenco deste título (há trocas de ator).
          const ator = atores.find((a) => a.ator === p.ator);
          return (
            <li key={p.id}>
              <Revelar liberado={liberado} aviso="Participação surpresa.">
                <Link href={`/personagens/${p.id}`} className="dupla" style={{ "--cor": COR_PODER[p.poder] } as React.CSSProperties} onClick={(e) => usarPoder(p.poder, e.clientX, e.clientY)}>
                  <span className="artes">
                    <Retrato personagem={p} />
                    {ator?.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ator.foto} alt="" loading="lazy" className="rosto" />
                    ) : (
                      <span className="rosto sem-rosto" aria-hidden="true">
                        <svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9c1-5 15-5 16 0" /></svg>
                      </span>
                    )}
                  </span>
                  <b>{p.codinome}</b>
                  <small>{p.nome}<span>{ator ? ator.ator : "Ator não informado"}</span></small>
                </Link>
              </Revelar>
            </li>
          );
        })}
      </ul>
      {atores.length > 0 && (
        <>
          <h2>Atores e papéis</h2>
          <Revelar liberado={vistos.has(titulo.id)} aviso="Os nomes dos papéis podem entregar participações surpresa.">
            <ul className="atores">
              {atores.map((a) => (
                <li key={`${a.ator}-${a.papel}`}>
                  {a.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.foto} alt="" loading="lazy" />
                  ) : (
                    <span className="sem-foto" aria-hidden="true">{a.ator.charAt(0)}</span>
                  )}
                  <b>{a.ator}</b>
                  <small>{traduzirPapel(a.papel)}</small>
                </li>
              ))}
            </ul>
          </Revelar>
        </>
      )}
    </section>
  );
}

export function HqsDoTitulo({ titulo, guia }: { titulo: Titulo; guia?: Guia }) {
  const arcos = arcosDoTitulo(titulo.id);
  return (
    <section className="aba-hq">
      <h2>Nos quadrinhos</h2>
      {arcos.length > 0 && (
        <ul className="arcos">
          {arcos.map((a, i) => (
            <li key={`${a.nome}-${a.ano}`} style={{ animationDelay: `${i * 0.08}s` }}>
              <strong>{a.ano}</strong>
              <h3>{a.nome}</h3>
              <small>{a.autores}</small>
              <p>{a.porque}</p>
            </li>
          ))}
        </ul>
      )}
      {!!guia?.hqs.length && (
        <>
          <p className="meta">Edições citadas no guia deste título</p>
          <ul className="quem">
            {guia.hqs.map((h) => <li key={h}><span className="arco">{h}</span></li>)}
          </ul>
        </>
      )}
      <Link href="/quadrinhos" className="botao-guia">Guia de quadrinhos: por onde começar →</Link>
    </section>
  );
}
