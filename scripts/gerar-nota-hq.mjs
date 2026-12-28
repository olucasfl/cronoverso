// Nota oficial da Marvel (Power Grid, reunida pelo Marvel Database) para cada personagem da base.
// Uso: NODE_USE_ENV_PROXY=1 node scripts/gerar-nota-hq.mjs
import { writeFileSync } from "node:fs";

const { buscarRanking } = await import("../lib/heroesService.ts");
const r = await fetch("https://marvel.fandom.com/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&titles=Module:Power_Grid/List&format=json");
const txt = Object.values((await r.json()).query.pages)[0].revisions[0].slots.main["*"];
// Faixas como "2-6" valem pelo maior número.
const grade = new Map([...txt.matchAll(/^\s*\["([^"]+) \(Earth-616\)"\]\s*=\s*\{(.*)$/gm)].map((m) =>
  [m[1], [...m[2].matchAll(/\s*("[^"]*"|\d+)\s*,?/gy)].slice(0, 6).map((x) => Math.max(...(x[1].match(/\d+/g) ?? [0]).map(Number)))]));

/** Quando o nome da base não é o da página. */
const MAO = {
  "346-iron-man": "Anthony Stark",
  "149-captain-america": "Steven Rogers",
  "414-loki": "Loki Laufeyson",
  "275-gamora": "Gamora",
  "717-wolverine": "James Howlett",
  "339-iceman": "Robert Drake",
  "345-iron-fist": "Daniel Rand",
  "619-spider-gwen": "Gwendolyne Stacy",
  "658-thing": "Benjamin Grimm",
  "280-ghost-rider": "Johnathon Blaze",
  "577-scarlet-spider": "Ben Reilly",
  "344-invisible-woman": "Susan Storm",
  "416-luke-cage": "Lucas Cage",
  "640-sunspot": "Roberto da Costa",
  "333-human-torch": "Jonathan Storm",
  "714-winter-soldier": "James Barnes",
  "480-mystique": "Raven Darkholme",
  "201-daredevil": "Matthew Murdock",
  "530-punisher": "Francis Castle",
  "107-black-widow": "Natalia Romanova",
  "587-shang-chi": "Zheng Shang-Chi",
  "586-shadowcat": "Katherine Pryde",
  "40-archangel": "Warren Worthington III",
  "24-angel": "Warren Worthington III",
  "251-falcon": "Samuel Wilson",
  "313-hawkeye": "Clinton Barton",
  "568-ronin": "Clinton Barton",
  "30-ant-man": "Henry Pym",
  "726-yellowjacket": "Henry Pym",
  "423-magneto": "Max Eisenhardt",
  "34-anti-venom": "Edward Brock",
  "687-venom": "Edward Brock",
  "672-toxin": "Edward Brock",
  "441-medusa": "Medusalith Amaquelin",
  "191-crystal": "Crystalia Amaquelin",
  "653-taskmaster": "Anthony Masters",
  "141-bullseye": "Bullseye (Lester)",
  "431-mantis": "Mantis (Brandt)",
  "235-ego": "Ego",
  "325-hercules": "Hercules Panhellenios",
  "460-mister-sinister": "Nathaniel Essex",
};

const notas = {}, sem = [];
for (const h of await buscarRanking()) {
  const real = h.nomeReal.replace(/\s*\(.*?\)/g, "").trim(), p = real.split(" ");
  const pagina = [MAO[h.slug], real, p.length > 2 ? `${p[0]} ${p.at(-1)}` : "", h.nome].find((n) => n && grade.has(n));
  if (pagina) notas[h.slug] = { pagina: `${pagina} (Earth-616)`, valores: grade.get(pagina) };
  else sem.push(`${h.slug}|${h.nomeReal}`);
}
writeFileSync(new URL("../data/nota-hq.json", import.meta.url), JSON.stringify(notas) + "\n");
console.log("com nota", Object.keys(notas).length, "sem", sem.length);
console.log(sem.join("; "));
if (process.argv.includes("--busca")) for (const s of sem) { const n = s.split("|")[0].replace(/^\d+-/, "").split("-").filter((w) => w.length > 3); console.log(s, "→", [...grade.keys()].filter((k) => n.every((w) => k.toLowerCase().includes(w))).slice(0, 4).join(" ; ")); }
