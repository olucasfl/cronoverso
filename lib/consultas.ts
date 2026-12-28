/** O que a IA pode perguntar. Só leitura, e spoiler só sai para quem viu ou pediu. */
import { ESCALA } from "../data/escala.ts";
import { EVENTOS } from "../data/eventos.ts";
import { GUIA } from "../data/guia.ts";
import grade from "../data/grade.json" with { type: "json" };
import { PERSONAGENS } from "../data/personagens.ts";
import { PONTES } from "../data/pontes.ts";
import { QUADRINHOS } from "../data/quadrinhos.ts";
import { HEROIS, VILOES } from "../data/ranking.ts";
import titulos from "../data/titulos.json" with { type: "json" };
import { aparicaoLiberada, ordenar, podeMostrar, proximo, type Personagem, type Titulo } from "./cronoverso.ts";

const TITULOS = titulos as Titulo[];
const EIXOS = ["inteligência", "força", "velocidade", "resistência", "energia", "luta"];
const chato = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

export type Visao = { vistos: Set<string>; liberar: boolean };

function achar<T>(lista: T[], termo: string, nomes: (x: T) => string[]): T | undefined {
  const t = chato(termo);
  if (!t) return undefined;
  return lista.find((x) => nomes(x).some((n) => chato(n) === t)) ?? lista.find((x) => nomes(x).some((n) => chato(n).includes(t)));
}
export const acharTitulo = (termo: string) => achar(TITULOS, termo, (t) => [t.id, t.titulo, t.original]);
export const acharPersonagem = (termo: string) => achar(PERSONAGENS, termo, (p) => [p.id, p.codinome, p.nome]);

/** Aceita ids ou nomes; o que não for reconhecido é ignorado. */
export const lerVistos = (itens: string[]) => new Set(itens.flatMap((i) => acharTitulo(i.trim())?.id ?? []));

const nomeDe = (id: string) => TITULOS.find((t) => t.id === id)?.titulo ?? id;
const trancado = (ids: string[]) => `[oculto para não dar spoiler de ${ids.map(nomeDe).join(", ")}]`;
const gate = (v: Visao, exige: string[], texto: string) =>
  v.liberar || podeMostrar(exige, v.vistos) ? texto : trancado(exige.filter((id) => !v.vistos.has(id)));
const resumo = (t: Titulo, v: Visao) => ({ id: t.id, titulo: t.titulo, original: t.original, tipo: t.tipo, ano: t.lancamento.slice(0, 4), fase: t.fase, ordemNaHistoria: t.historia, visto: v.vistos.has(t.id) });

export function listarTitulos(v: Visao, ordem: "historia" | "lancamento" = "historia") {
  const lista = ordenar(TITULOS, ordem);
  const seguinte = proximo(lista, v.vistos, new Date().toISOString().slice(0, 10));
  return { proximoDaFila: seguinte ? resumo(seguinte, v) : null, titulos: lista.map((t) => resumo(t, v)) };
}

export function verTitulo(t: Titulo, v: Visao) {
  const elenco = PERSONAGENS.flatMap((p) => {
    const a = p.aparicoes.find((x) => x.titulo === t.id);
    return a && (v.liberar || aparicaoLiberada(a, v.vistos)) ? [{ personagem: p.codinome, nome: p.nome, ator: p.ator, lado: p.lado, quemE: p.intro }] : [];
  });
  return {
    ...resumo(t, v),
    antesDeAssistir: PONTES.filter((p) => p.antesDe === t.id).map((p) => gate(v, p.exige, p.texto)),
    quemAparece: elenco,
    guia: GUIA[t.id] && {
      lembrarAntes: GUIA[t.id].antes,
      quantasCenasExtras: GUIA[t.id].cenas.length,
      cenasExtras: GUIA[t.id].cenas.map((c) => ({ quando: c.quando, texto: gate(v, [t.id], c.texto) })),
      conexoes: GUIA[t.id].conexoes.map((c) => gate(v, [t.id], `${c.titulo}: ${c.texto}`)),
      quadrinhos: GUIA[t.id].hqs,
    },
    fatosDesteTitulo: EVENTOS.filter((e) => e.cena === t.id).map((e) => gate(v, [t.id], `${e.data}: ${e.titulo}. ${e.resumo} ${e.ligacao}`)),
  };
}

export function verPersonagem(p: Personagem, v: Visao) {
  const notas = (grade as Record<string, { notas: number[] } | undefined>)[p.id]?.notas;
  return {
    codinome: p.codinome, nome: p.nome, ator: p.ator, lado: p.lado, quemE: p.intro,
    aparicoes: p.aparicoes.filter((a) => v.liberar || aparicaoLiberada(a, v.vistos)).map((a) => nomeDe(a.titulo)),
    historiaPorTitulo: p.capitulos.map((c) => ({ titulo: nomeDe(c.titulo), texto: gate(v, [c.titulo], c.texto) })),
    gradeDosManuais_1a7: notas ? Object.fromEntries(EIXOS.map((e, i) => [e, notas[i]])) : null,
  };
}

export function cronologia(v: Visao, personagem?: Personagem, tema?: string) {
  return EVENTOS.filter((e) => (!personagem || e.personagens.includes(personagem.id)) && (!tema || e.tags.some((t) => chato(t).includes(chato(tema))))).map((e) => ({
    data: e.data, fato: gate(v, [e.cena], `${e.titulo}. ${e.resumo} ${e.ligacao}`), mostradoEm: nomeDe(e.cena), temas: e.tags,
  }));
}

export function rankingCronoverso(v: Visao) {
  const linha = (p: (typeof HEROIS)[number], i: number) => ({ posicao: i + 1, personagem: PERSONAGENS.find((x) => x.id === p.id)!.codinome, motivo: gate(v, [p.titulo], p.motivo) });
  return { aviso: "Ranking editorial do Cronoverso; a Marvel não publica um oficial.", herois: HEROIS.map(linha), viloes: VILOES.map(linha), escalaNosQuadrinhos: ESCALA.map((n) => ({ patamar: n.patamar, nomes: n.nomes })) };
}

/** Arcos para ler, filtrados por título ou personagem. Os textos não contam finais. */
export function guiaQuadrinhos(titulo?: Titulo, personagem?: Personagem) {
  return QUADRINHOS.flatMap((g) => g.arcos.map((a) => ({ grupo: g.nome, a })))
    .filter(({ a }) => (!titulo || a.titulos.includes(titulo.id)) && (!personagem || a.personagens.includes(personagem.id)))
    .map(({ grupo, a }) => ({ grupo, nome: a.nome, ano: a.ano, autores: a.autores, porque: a.porque, naTela: a.titulos.map(nomeDe) }));
}
