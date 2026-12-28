import { dosFilmes, dosQuadrinhos } from "./rankingOficial.ts";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import gravadas from "../data/historias.json" with { type: "json" };
import traducoes from "../data/historias-pt.json" with { type: "json" };
import * as q from "./consultas.ts";
import { buscarRanking } from "./heroesService.ts";
import { buscarHistoria, criarPedir, type Historia } from "./wiki.ts";

const INSTRUCOES =
  "Base do Cronoverso (Marvel). A pessoa pode estar assistindo agora: não conte o que vem depois. " +
  "Passe em `vistos` o que ela já viu, inclusive o que ela disser na conversa. " +
  "Para 'qual é o próximo?' use proximo_titulo e responda com o campo `proximo` (ordem da história); só use lançamento se ela pedir. " +
  "Responda só o que foi perguntado, sem misturar outros títulos. " +
  " Só use liberar_spoilers=true se ela pedir spoiler com todas as letras. " +
  "Trechos marcados como ocultos não devem ser completados com o seu próprio conhecimento. " +
  "A base não descreve cena por cena: se a dúvida for sobre um detalhe que não está aqui, diga isso antes de responder por conta própria.";

const comum = {
  vistos: z.array(z.string()).optional().describe("Títulos já vistos (nome ou id), além dos que vieram no endereço do conector"),
  liberar_spoilers: z.boolean().optional().describe("Só true se a pessoa pedir spoilers explicitamente"),
};
type Comum = { vistos?: string[]; liberar_spoilers?: boolean };

const texto = (dados: unknown) => ({ content: [{ type: "text" as const, text: typeof dados === "string" ? dados : JSON.stringify(dados) }] });

export function criarServidor(vistosDoEndereco: string[] = []) {
  const s = new McpServer({ name: "cronoverso", version: "0.1.0" }, { instructions: INSTRUCOES });
  const visao = (a: Comum) => ({ vistos: q.lerVistos([...vistosDoEndereco, ...(a.vistos ?? [])]), liberar: a.liberar_spoilers === true });
  const leitura = { readOnlyHint: true };
  const naoAchei = (o: string) => texto(`Não encontrei "${o}" na base.`);

  s.registerTool("proximo_titulo", { description: "Qual é o próximo filme ou série que a pessoa deve assistir. Use sempre que ela perguntar o que ver agora.", inputSchema: comum, annotations: leitura },
    async (a) => texto(q.proximoTitulo(visao(a))));

  s.registerTool("listar_titulos", { description: "Filmes e séries na ordem da história ou de lançamento, com o próximo da fila.", inputSchema: { ...comum, ordem: z.enum(["historia", "lancamento"]).optional() }, annotations: leitura },
    async (a) => texto(q.listarTitulos(visao(a), a.ordem)));

  s.registerTool("ver_titulo", { description: "Um filme ou série: o que saber antes, quem aparece e fatos. Use quando a pessoa estiver assistindo.", inputSchema: { ...comum, titulo: z.string() }, annotations: leitura },
    async (a) => { const t = q.acharTitulo(a.titulo); if (!t) return naoAchei(a.titulo);
      const outros = q.parecidos(a.titulo, t);
      return texto({ ...q.verTitulo(t, visao(a)), ...(outros.length && { outrosTitulosComEsseNome: outros }) }); });

  s.registerTool("ver_personagem", { description: "Quem é um herói ou vilão: ator, aparições, história por título e grade de poder.", inputSchema: { ...comum, nome: z.string() }, annotations: leitura },
    async (a) => { const p = q.acharPersonagem(a.nome); return p ? texto(q.verPersonagem(p, visao(a))) : naoAchei(a.nome); });

  s.registerTool("cronologia", { description: "Fatos na ordem em que acontecem no universo, com filtro por personagem ou tema.", inputSchema: { ...comum, personagem: z.string().optional(), tema: z.string().optional() }, annotations: leitura },
    async (a) => {
      const p = a.personagem ? q.acharPersonagem(a.personagem) : undefined;
      return a.personagem && !p ? naoAchei(a.personagem) : texto(q.cronologia(visao(a), p, a.tema));
    });

  s.registerTool("ranking", { description: "Os dois rankings de poder do Cronoverso: filmes, séries e curtas, e quadrinhos.", inputSchema: { ...comum, quantos: z.number().int().min(1).max(100).optional().describe("Quantos mostrar (padrão 20)") }, annotations: leitura },
    async (a) => {
      const base = await buscarRanking();
      const primeiros = (lista: ReturnType<typeof dosFilmes>) => lista.filter((x) => x.posicao).slice(0, a.quantos ?? 20).map((x) => ({ posicao: x.posicao, nome: x.nome }));
      return texto({ filmesSeriesECurtas: primeiros(dosFilmes(base)), quadrinhos: primeiros(dosQuadrinhos(base)) });
    });

  s.registerTool("historia_nos_quadrinhos", { description: "Artigo da Wikipédia ou da Marvel Database sobre um personagem da Marvel. Contém spoilers: exige liberar_spoilers=true.", inputSchema: { nome: z.string().max(60).describe("Nome em inglês, ex.: Iron Man"), liberar_spoilers: z.boolean().optional() }, annotations: leitura },
    async (a) => {
      if (a.liberar_spoilers !== true) return texto("Este texto tem spoilers. Pergunte à pessoa se ela quer antes de chamar com liberar_spoilers=true.");
      // Os 100 primeiros do ranking já estão gravados: não dependem de requisição.
      const heroi = (await buscarRanking()).find((h) => h.nome.toLowerCase() === a.nome.trim().toLowerCase());
      const gravada = heroi && (gravadas as unknown as Record<string, Historia>)[heroi.slug];
      if (heroi && gravada?.found) return texto({ ...gravada, resumoEmPortugues: (traducoes as Record<string, string>)[heroi.slug] });
      try {
        return texto(await buscarHistoria(a.nome, criarPedir()));
      } catch {
        return texto("A fonte não respondeu agora.");
      }
    });

  return s;
}
