// Curtas One-Shots e séries da era Netflix: a MCUAPI não os lista. Posição na história é aproximada.
const curta = (id, titulo, original, lancamento, minutos, fase, depoisDe) => ({ id, titulo, original, tipo: "curta", lancamento, minutos, episodios: null, fase, depoisDe });
const rua = (id, titulo, original, lancamento, episodios, fase, depoisDe) => ({ id, titulo, original, tipo: "serie", lancamento, minutos: null, episodios, fase, depoisDe, opcional: true });

export const EXTRAS = [
  curta("curta-agente-carter", "Agente Carter (curta)", "Marvel One-Shot: Agent Carter", "2013-09-03", 15, 2, "filme-5"),
  curta("curta-consultor", "O Consultor", "Marvel One-Shot: The Consultant", "2011-09-13", 4, 1, "filme-2"),
  curta("curta-martelo", "Algo Engraçado Aconteceu no Caminho para o Martelo de Thor", "Marvel One-Shot: A Funny Thing Happened on the Way to Thor's Hammer", "2011-10-25", 4, 1, "curta-consultor"),
  curta("curta-item-47", "Item 47", "Marvel One-Shot: Item 47", "2012-09-25", 12, 2, "filme-6"),
  curta("curta-rei", "Todos Saúdam o Rei", "Marvel One-Shot: All Hail the King", "2014-02-04", 14, 2, "filme-7"),
  rua("rua-demolidor", "Demolidor (temporadas 1 a 3)", "Daredevil", "2015-04-10", 39, 2, "filme-11"),
  rua("rua-jessica", "Jessica Jones", "Jessica Jones", "2015-11-20", 39, 2, "rua-demolidor"),
  rua("rua-luke", "Luke Cage", "Luke Cage", "2016-09-30", 26, 3, "filme-13"),
  rua("rua-punho", "Punho de Ferro", "Iron Fist", "2017-03-17", 23, 3, "rua-luke"),
  rua("rua-defensores", "Os Defensores", "The Defenders", "2017-08-18", 8, 3, "rua-punho"),
  rua("rua-justiceiro", "O Justiceiro", "The Punisher", "2017-11-17", 26, 3, "rua-defensores"),
];

export function juntarExtras(titulos) {
  const lista = titulos.filter((t) => !EXTRAS.some((e) => e.id === t.id)).sort((a, b) => a.historia - b.historia);
  for (const { depoisDe, ...extra } of EXTRAS) {
    const i = lista.findIndex((t) => t.id === depoisDe);
    if (i < 0) throw new Error(`Extra ${extra.id}: não achei ${depoisDe}`);
    const seguinte = lista[i + 1]?.historia ?? lista[i].historia + 1;
    lista.splice(i + 1, 0, { ...extra, historia: (lista[i].historia + seguinte) / 2 });
  }
  return lista;
}
