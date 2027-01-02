import { Match, type OnlineSlot } from "./core/match.ts";
import { emptyInput } from "./core/kit.ts";
import { NavGrid } from "./core/nav.ts";
import { DEFAULT_MAP, layoutFor } from "./core/maps.ts";
import type { Team } from "./core/kit.ts";
import type { Difficulty, GameModeId, HeroId } from "./core/types.ts";

/**
 * Ferramentas de análise: partidas só de bots, rápidas (a simulação é determinística e roda ~14x mais depressa que o tempo real).
 * Sem import de "@/": roda direto no Node (scripts/arena/analisar.ts) e nos testes.
 *
 * Limite honesto: os bots só andam no chão. Torres, lajes e telhados aparecem como "nunca visitados" mesmo quando jogadores
 * humanos os usam, então o mapa de calor mostra por onde a IA luta, não por onde as pessoas jogam.
 */
export const HEROIS: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo", "colosso", "optimus"];
export const MODOS_ANALISADOS: GameModeId[] = ["duelo", "arena2v2", "dominacao", "caos", "horda"];

export interface PartidaBots {
  /** Time vencedor (null = empate ou sem fim dentro do limite). No Caos todos são "solo": só importa se o jogador local ganhou. */
  vencedor: Team | "solo" | null;
  segundos: number;
  terminou: boolean;
  linhas: { hero: HeroId | "dummy"; team: Team; kills: number; deaths: number; damage: number; heal: number; blocked: number }[];
}

export interface OpcoesPartida {
  modo: GameModeId; hero: HeroId; seed: number; dificuldade?: Difficulty;
  /** Os outros lutadores (partida online só de máquinas). Sem isso vale o elenco padrão do modo. */
  vagas?: OnlineSlot[];
  limiteSeg?: number;
  /** Chamado a cada 0,25 s de jogo e a cada morte, para quem quiser coletar dados. */
  amostra?: (m: Match) => void;
  morte?: (m: Match, x: number, z: number, hero: HeroId | "dummy", team: Team) => void;
}

/** Joga uma partida inteira só com bots e devolve o resultado. Nunca lança por causa do jogo: o limite de tempo encerra tudo. */
export function jogarBots(o: OpcoesPartida): PartidaBots {
  const m = new Match({ mode: o.modo, hero: o.hero, difficulty: o.dificuldade ?? "dificil", seed: o.seed, auto: true, online: o.vagas });
  const limite = Math.round((o.limiteSeg ?? 600) * 60);
  const vivos = new Map<string, boolean>();
  const entrada = emptyInput();
  let i = 0;
  for (; i < limite && m.phase !== "over"; i++) {
    m.step(entrada);
    for (const c of m.world.combatants) {
      const antes = vivos.get(c.id) ?? true;
      if (antes && !c.alive && c.hero !== "dummy") o.morte?.(m, c.pos.x, c.pos.z, c.hero, c.team);
      vivos.set(c.id, c.alive);
    }
    if (o.amostra && i % 15 === 0) o.amostra(m);
  }
  const s = m.summary();
  const terminou = m.phase === "over";
  let vencedor: PartidaBots["vencedor"] = null;
  if (terminou && s.result !== "end") {
    const meuTime = m.player.team;
    vencedor = s.result === "win" ? meuTime : meuTime === "a" ? "b" : meuTime === "b" ? "a" : "solo";
  }
  return { vencedor, segundos: Math.round((i / 60) * 10) / 10, terminou, linhas: s.rows.map((r) => ({ hero: r.hero, team: r.team, kills: r.kills, deaths: r.deaths, damage: r.damage, heal: r.heal, blocked: r.blocked })) };
}

// ------------------------------------------------------------------ mapa de calor
export interface RelatorioMapa {
  modo: GameModeId; mapa: string; nome: string; raio: number; celula: number; n: number;
  partidas: number; terminaram: number; segundosMedios: number;
  /** Visitas por célula (índice j*n+i), amostradas a cada 0,25 s, todos os lutadores somados. */
  visitas: number[]; mortes: number[]; bloqueadas: number[];
  /** Células do chão (livres para os bots) e quantas nunca receberam ninguém. */
  chao: number; vazias: number; pctVazio: number;
  /** Parcela das mortes que cai nos 5% de células mais quentes: perto de 100% = luta concentrada num ponto só. */
  concentracaoMortes: number;
  totalMortes: number;
}

export function mapaDeCalor(modo: GameModeId, partidas: number, seed0 = 1, limiteSeg = 240, hero: HeroId = "armadura"): RelatorioMapa {
  const mapa = DEFAULT_MAP[modo];
  const layout = layoutFor(modo, mapa);
  const grade = new NavGrid(layout.terrain, layout.obstacles, layout.radius, 0.45, 2);
  const n = grade.n, metade = grade.half, celula = grade.cell;
  const visitas = new Array<number>(n * n).fill(0), mortes = new Array<number>(n * n).fill(0);
  const idx = (x: number, z: number) => Math.min(n - 1, Math.max(0, Math.floor((z + metade) / celula))) * n + Math.min(n - 1, Math.max(0, Math.floor((x + metade) / celula)));
  const bloqueadas: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) bloqueadas.push(grade.isBlocked(-metade + (i + 0.5) * celula, -metade + (j + 0.5) * celula) ? 1 : 0);
  // "chão" = o que um bot consegue alcançar andando a partir dos pontos de nascimento (não conta o que fica fora das paredes do mapa)
  const nasce = [...layout.spawnsA, ...layout.spawnsB, ...layout.ffa].slice(0, 6);
  grade.flow(nasce.length ? nasce : [{ x: 0, z: 0 }]);
  const alcanca = (k: number) => Number.isFinite(grade.cost(-metade + ((k % n) + 0.5) * celula, -metade + (Math.floor(k / n) + 0.5) * celula));
  let terminaram = 0, segundos = 0, totalMortes = 0;
  for (let p = 0; p < partidas; p++) {
    const heroi = HEROIS[(HEROIS.indexOf(hero) + p) % HEROIS.length]; // varia o herói do bot "jogador" entre as partidas
    const r = jogarBots({
      modo, hero: heroi, seed: seed0 + p, limiteSeg,
      amostra: (m) => { for (const c of m.world.combatants) if (c.alive && c.hero !== "dummy" && !c.cls) visitas[idx(c.pos.x, c.pos.z)]++; },
      morte: (_m, x, z) => { mortes[idx(x, z)]++; totalMortes++; },
    });
    if (r.terminou) terminaram++;
    segundos += r.segundos;
  }
  let chao = 0, vazias = 0;
  for (let k = 0; k < n * n; k++) if (!bloqueadas[k] && alcanca(k)) { chao++; if (visitas[k] === 0) vazias++; }
  const ordenadas = [...mortes].sort((a, b) => b - a);
  const top = Math.max(1, Math.round(chao * 0.05));
  const naTopo = ordenadas.slice(0, top).reduce((t, x) => t + x, 0);
  return {
    modo, mapa, nome: layout.nome, raio: layout.radius, celula, n, partidas, terminaram, segundosMedios: Math.round((segundos / Math.max(1, partidas)) * 10) / 10,
    visitas, mortes, bloqueadas, chao, vazias, pctVazio: chao ? Math.round((vazias / chao) * 1000) / 10 : 0,
    concentracaoMortes: totalMortes ? Math.round((naTopo / totalMortes) * 1000) / 10 : 0, totalMortes,
  };
}

/** Desenho do mapa de calor: azul = por onde passaram, vermelho = onde morreram, cinza = parede ou prédio. */
export function svgDoMapa(r: RelatorioMapa, px = 6): string {
  const lado = r.n * px;
  const maxV = Math.max(1, ...r.visitas), maxM = Math.max(1, ...r.mortes);
  const partes: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" width="${lado}" height="${lado}" role="img" aria-label="Mapa de calor: ${r.nome}">`, `<rect width="${lado}" height="${lado}" fill="#0b1018"/>`];
  const metade = (r.n * r.celula) / 2;
  partes.push(`<circle cx="${lado / 2}" cy="${lado / 2}" r="${(r.raio / (metade * 2)) * lado}" fill="none" stroke="#2a3a55" stroke-width="1"/>`);
  for (let j = 0; j < r.n; j++) for (let i = 0; i < r.n; i++) {
    const k = j * r.n + i, x = i * px, y = j * px;
    if (r.bloqueadas[k]) { partes.push(`<rect x="${x}" y="${y}" width="${px}" height="${px}" fill="#3a4152"/>`); continue; }
    const v = r.visitas[k];
    if (v > 0) partes.push(`<rect x="${x}" y="${y}" width="${px}" height="${px}" fill="#2f8cff" fill-opacity="${(0.12 + 0.88 * Math.sqrt(v / maxV)).toFixed(2)}"/>`);
    const d = r.mortes[k];
    if (d > 0) partes.push(`<circle cx="${x + px / 2}" cy="${y + px / 2}" r="${(px * (0.3 + 0.9 * Math.sqrt(d / maxM))).toFixed(1)}" fill="#ff4057" fill-opacity="0.85"/>`);
  }
  partes.push("</svg>");
  return partes.join("");
}

// ------------------------------------------------------------------ equilíbrio entre heróis
export interface Confronto { a: HeroId; b: HeroId; partidas: number; vitoriasA: number; vitoriasB: number; empates: number; segundosMedios: number }
export interface LinhaHeroi { hero: HeroId; jogos: number; vitorias: number; pct: number; /** Margem de erro (95%) em pontos percentuais. */ margem: number; danoPorMin: number; abatesPorMin: number; curaPorMin: number; veredito: string }
export interface RelatorioBalanco { modo: "duelo" | "arena2v2"; partidasPorPar: number; confrontos: Confronto[]; herois: LinhaHeroi[]; vantagemDoLadoA: number }

/**
 * Duelos 1v1 de todos os pares (inclusive espelho e lados trocados). Quem aparece muito fora de 50% numa amostra decente é candidato a ajuste;
 * dentro da margem de erro é só ruído. A margem sai da fórmula binomial, para não vender sorte como desequilíbrio.
 */
export function tabelaBalanco(partidasPorPar: number, seed0 = 100, limiteSeg = 240): RelatorioBalanco {
  const confrontos: Confronto[] = [];
  const acc = new Map<HeroId, { jogos: number; vit: number; dano: number; abates: number; cura: number; seg: number }>();
  for (const h of HEROIS) acc.set(h, { jogos: 0, vit: 0, dano: 0, abates: 0, cura: 0, seg: 0 });
  let vitLadoA = 0, decididas = 0;
  for (const a of HEROIS) for (const b of HEROIS) {
    const c: Confronto = { a, b, partidas: 0, vitoriasA: 0, vitoriasB: 0, empates: 0, segundosMedios: 0 };
    for (let p = 0; p < partidasPorPar; p++) {
      const r = jogarBots({ modo: "duelo", hero: a, seed: seed0 + p, limiteSeg, vagas: [{ id: "rival", name: "Rival", hero: b, team: "b", human: false }] });
      c.partidas++; c.segundosMedios += r.segundos;
      if (r.vencedor === "a") { c.vitoriasA++; vitLadoA++; decididas++; } else if (r.vencedor === "b") { c.vitoriasB++; decididas++; } else c.empates++;
      if (a !== b) {
        const ra = r.linhas.find((l) => l.team === "a"), rb = r.linhas.find((l) => l.team === "b");
        for (const [h, lin, venceu] of [[a, ra, r.vencedor === "a"], [b, rb, r.vencedor === "b"]] as const) {
          const s = acc.get(h)!; s.jogos++; if (venceu) s.vit++;
          if (lin) { s.dano += lin.damage; s.abates += lin.kills; s.cura += lin.heal; s.seg += r.segundos; }
        }
      }
    }
    c.segundosMedios = Math.round((c.segundosMedios / Math.max(1, c.partidas)) * 10) / 10;
    confrontos.push(c);
  }
  const herois: LinhaHeroi[] = HEROIS.map((h) => {
    const s = acc.get(h)!, p = s.jogos ? s.vit / s.jogos : 0, margem = s.jogos ? 1.96 * Math.sqrt((p * (1 - p)) / s.jogos) * 100 : 0, pct = p * 100;
    const min = Math.max(1 / 60, s.seg / 60);
    const veredito = s.jogos < 20 ? "amostra pequena" : pct - margem > 50 ? "forte demais" : pct + margem < 50 ? "fraco demais" : "equilibrado";
    return { hero: h, jogos: s.jogos, vitorias: s.vit, pct: Math.round(pct * 10) / 10, margem: Math.round(margem * 10) / 10, danoPorMin: Math.round(s.dano / min), abatesPorMin: Math.round((s.abates / min) * 100) / 100, curaPorMin: Math.round(s.cura / min), veredito };
  });
  return { modo: "duelo", partidasPorPar: partidasPorPar, confrontos, herois, vantagemDoLadoA: decididas ? Math.round((vitLadoA / decididas) * 1000) / 10 : 50 };
}

// ------------------------------------------------------------------ texto dos relatórios
/** Abaixo disso a concentração de mortes não diz nada (poucas mortes cabem em poucas células por qualquer motivo). */
const POUCAS_MORTES = 200;
export function relatorioMapasMd(rels: RelatorioMapa[], svgDe: (r: RelatorioMapa) => string): string {
  const l: string[] = ["# Mapas de calor dos bots", "", "Gerado por `npm run analisar:mapas`. Cada mapa é jogado só por bots (dificuldade difícil), amostrando a posição de todos a cada 0,25 s e cada morte.", "",
    "**Como ler:** azul = por onde os bots passaram, vermelho = onde morreram, cinza = parede/prédio. **Limite:** os bots só andam no chão, então torres, lajes e telhados aparecem como vazios mesmo sendo usados por pessoas. Use para achar cantos mortos no chão e lutas concentradas demais, não para julgar os andares.", "",
    "| Modo | Mapa | Partidas | Terminaram | Duração média | Chão sem ninguém | Mortes nos 5% mais quentes |", "|---|---|---|---|---|---|---|"];
  for (const r of rels) l.push(`| ${r.modo} | ${r.nome} | ${r.partidas} | ${r.terminaram}/${r.partidas} | ${r.segundosMedios} s | ${r.pctVazio}% | ${r.totalMortes < POUCAS_MORTES ? `n/d (${r.totalMortes} mortes)` : r.concentracaoMortes + "%"} |`);
  l.push("");
  for (const r of rels) l.push(`## ${r.nome} (${r.modo})`, "", `![${r.nome}](${svgDe(r)})`, "", r.pctVazio > 40 ? `Atenção: ${r.pctVazio}% do chão nunca recebeu ninguém.` : `${r.pctVazio}% do chão sem visita.`, r.totalMortes >= POUCAS_MORTES && r.concentracaoMortes > 60 ? `Atenção: ${r.concentracaoMortes}% das mortes estão em 5% do mapa.` : "", "");
  return l.join("\n");
}

export function relatorioBalancoMd(b: RelatorioBalanco): string {
  const l: string[] = ["# Equilíbrio dos heróis (bot contra bot)", "", `Gerado por \`npm run analisar:herois\`. Duelos 1v1 de todos os pares (inclusive espelho e lados trocados), ${b.partidasPorPar} partidas por par, dificuldade difícil.`, "",
    "**Limite:** a IA não joga como uma pessoa. Um herói que a IA usa mal pode parecer fraco (e o contrário). Trate como alarme para olhar com atenção, não como veredito. A margem é o intervalo de 95% da taxa de vitória: dentro dela é ruído.", "",
    `Vantagem do lado A (spawn): ${b.vantagemDoLadoA}% das partidas decididas (50% = sem viés).`, "",
    "| Herói | Jogos | Vitórias | Taxa | Margem | Dano/min | Abates/min | Cura/min | Leitura |", "|---|---|---|---|---|---|---|---|---|"];
  for (const h of b.herois) l.push(`| ${h.hero} | ${h.jogos} | ${h.vitorias} | ${h.pct}% | ±${h.margem} | ${h.danoPorMin} | ${h.abatesPorMin} | ${h.curaPorMin} | ${h.veredito} |`);
  l.push("", "## Quem ganha de quem (vitórias da linha, em %, só pares diferentes)", "", `| | ${HEROIS.join(" | ")} |`, `|---|${HEROIS.map(() => "---").join("|")}|`);
  for (const a of HEROIS) l.push(`| **${a}** | ${HEROIS.map((x) => { if (x === a) return "-"; const c = b.confrontos.find((q) => q.a === a && q.b === x)!, d = b.confrontos.find((q) => q.a === x && q.b === a)!; const tot = c.partidas + d.partidas; return tot ? Math.round(((c.vitoriasA + d.vitoriasB) / tot) * 100) + "%" : "-"; }).join(" | ")} |`);
  l.push("");
  return l.join("\n");
}
