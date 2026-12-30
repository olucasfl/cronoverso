// Uso: node scripts/arena/analisar.ts mapas|herois|tudo [--partidas N] [--saida pasta]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MODOS_ANALISADOS, mapaDeCalor, relatorioBalancoMd, relatorioMapasMd, svgDoMapa, tabelaBalanco } from "../../lib/arena/analise.ts";

const args = process.argv.slice(2);
const cmd = args[0] ?? "tudo";
const opt = (nome: string, padrao: string) => { const i = args.indexOf(`--${nome}`); return i >= 0 && args[i + 1] ? args[i + 1] : padrao; };
const partidas = Math.max(1, Math.floor(Number(opt("partidas", cmd === "herois" ? "10" : "12"))) || 1);
const saida = opt("saida", "docs/arena-relatorios");
mkdirSync(saida, { recursive: true });

if (cmd === "mapas" || cmd === "tudo") {
  const rels = MODOS_ANALISADOS.map((m) => { const t = Date.now(); const r = mapaDeCalor(m, partidas); console.log(`${m}: ${r.partidas} partidas em ${((Date.now() - t) / 1000).toFixed(1)} s, chão vazio ${r.pctVazio}%`); return r; });
  for (const r of rels) writeFileSync(join(saida, `calor-${r.modo}.svg`), svgDoMapa(r));
  writeFileSync(join(saida, "mapas.md"), relatorioMapasMd(rels, (r) => `calor-${r.modo}.svg`));
  writeFileSync(join(saida, "mapas.json"), JSON.stringify(rels.map((r) => ({ modo: r.modo, mapa: r.mapa, partidas: r.partidas, terminaram: r.terminaram, pctVazio: r.pctVazio, concentracaoMortes: r.concentracaoMortes, totalMortes: r.totalMortes })), null, 2));
}
if (cmd === "herois" || cmd === "tudo") {
  const t = Date.now(); const b = tabelaBalanco(partidas);
  console.log(`herois: ${partidas} partidas por par em ${((Date.now() - t) / 1000).toFixed(1)} s`);
  for (const h of b.herois) console.log(`  ${h.hero.padEnd(9)} ${String(h.pct).padStart(5)}% ±${h.margem}  ${h.veredito}`);
  writeFileSync(join(saida, "herois.md"), relatorioBalancoMd(b));
  writeFileSync(join(saida, "herois.json"), JSON.stringify(b, null, 2));
}
