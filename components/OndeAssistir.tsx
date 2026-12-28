/* eslint-disable @next/next/no-img-element */
import dados from "@/data/onde.json";

type Servico = { nome: string; logo: string };
type Item = { assinatura: Servico[]; aluguel: Servico[]; compra: Servico[]; link: string | null };
const TITULOS = dados.titulos as Record<string, Item>;
const [ano, mes, dia] = dados.consultado.split("-");

function Lista({ rotulo, servicos }: { rotulo: string; servicos: Servico[] }) {
  if (!servicos.length) return null;
  return (
    <div className="onde-grupo">
      <span>{rotulo}</span>
      <ul>
        {servicos.map((s) => (
          <li key={s.nome}><img src={s.logo} alt="" width="40" height="40" loading="lazy" /><b>{s.nome}</b></li>
        ))}
      </ul>
    </div>
  );
}

/** Em quais serviços o título está no Brasil. Os dados são uma foto da data da consulta. */
export function OndeAssistir({ id, estreou }: { id: string; estreou: boolean }) {
  const item = TITULOS[id];
  return (
    <section className="onde" aria-label="Onde assistir">
      <h2>Onde assistir</h2>
      {item ? (
        <>
          <Lista rotulo="Por assinatura" servicos={item.assinatura} />
          <Lista rotulo="Alugar" servicos={item.aluguel} />
          <Lista rotulo="Comprar" servicos={item.compra} />
        </>
      ) : (
        <p className="meta">{estreou ? "Não achamos este título em nenhum serviço no Brasil." : "Ainda não estreou."}</p>
      )}
      <p className="onde-fonte">
        Brasil · dados da JustWatch, via TMDB, em {dia}/{mes}/{ano}.
        {item?.link && <> <a href={item.link} target="_blank" rel="noreferrer">Ver opções e preços ↗</a></>}
      </p>
    </section>
  );
}
