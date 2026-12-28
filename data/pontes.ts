import type { Ponte } from "../lib/cronoverso.ts";

// Texto nosso. Cada explicação se apoia em uma cena dos próprios títulos em `exige`.
export const PONTES: Ponte[] = [
  {
    antesDe: "filme-6",
    exige: ["filme-5"],
    texto: "O Tesseract disputado aqui é o mesmo cubo que o Caveira Vermelha usou na Segunda Guerra.",
  },
  {
    antesDe: "filme-13",
    exige: ["filme-12"],
    texto: "A cena pós-créditos de Homem-Formiga mostra Bucky preso em uma prensa. Guerra Civil retoma esse momento.",
  },
  {
    antesDe: "filme-19",
    exige: ["filme-17"],
    texto: "No fim de Ragnarok, a nave dos asgardianos dá de cara com uma nave muito maior: a de Thanos.",
  },
  {
    antesDe: "filme-22",
    exige: ["filme-20", "filme-19"],
    texto: "Scott ficou preso no Reino Quântico porque quem ia trazê-lo de volta virou pó no estalo.",
  },
  {
    antesDe: "serie-3",
    exige: ["filme-22"],
    texto: "O Loki desta série é o de 2012, que fugiu com o Tesseract durante a viagem no tempo. Ele não viveu os filmes seguintes.",
  },
  {
    antesDe: "serie-5",
    exige: ["filme-24"],
    texto: "Na cena pós-créditos de Viúva Negra, Valentina aponta Clint Barton como alvo para Yelena.",
  },
];
