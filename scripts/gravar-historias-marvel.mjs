/** Completa data/historias.json com a Marvel Database (marvel.fandom.com, CC BY-SA 3.0) quando a Wikipédia recusa.
 *  Só busca o que falta. Depois, escreva o resumo em português de cada entrada nova em data/historias-pt.json.
 *  Uso: node scripts/gravar-historias-marvel.mjs   (atrás de proxy: NODE_USE_ENV_PROXY=1) */
import { readFileSync, writeFileSync } from "node:fs";

const ARQUIVO = new URL("../data/historias.json", import.meta.url);
const AGENTE = "Cronoverso/0.1 (guia de fa sem fins lucrativos; baixo volume)";
// Slug do ranking → página do personagem certo na Marvel Database.
const e=(n)=>n+" (Earth-616)";
const MAPA={
"503-one-above-all":"One-Above-All (Multiverse)","80-beyonder":e("Beyonder"),"631-stardust":e("Stardust"),"517-phoenix":e("Jean Grey"),"659-thor":e("Thor Odinson"),"338-hyperion":"Mark Milton (Earth-712)","232-dormammu":e("Dormammu"),"496-nova":e("Richard Rider"),"498-odin":e("Odin Borson"),"332-hulk":e("Bruce Banner"),
"273-galactus":e("Galan"),"425-magus":e("Magus (Technarch)"),"410-living-tribunal":"Living Tribunal (Multiverse)","157-captain-marvel":e("Carol Danvers"),"655-thanos":e("Thanos"),"252-fallen-one-ii":e("Fallen One (Herald)"),"583-sentry":e("Robert Reynolds"),"285-gladiator":e("Kallark"),"35-apocalypse":e("En Sabah Nur"),"346-iron-man":e("Anthony Stark"),
"709-watcher":e("Uatu"),"697-vision":e("Vision"),"703-war-machine":e("James Rhodes"),"5-abraxas":"Abraxas (Multiverse)","690-venompool":"Wade Wilson (Earth-90211)","167-century":e("Century (Alien)"),"325-hercules":e("Hercules Panhellenios"),"96-black-bolt":e("Blackagar Boltagon"),"660-thor-girl":e("Tarene"),"598-silver-surfer":e("Norrin Radd"),
"680-ultron":e("Ultron"),"504-onslaught":e("Onslaught"),"724-x-man":"Nathaniel Grey (Earth-295)","34-anti-venom":e("Edward Brock"),"594-sif":e("Sif"),"42-ardina":e("Ardina"),"705-warlock":e("Adam Warlock"),"12-air-walker":e("Gabriel Lan"),"162-carnage":e("Cletus Kasady"),"497-nova":e("Frankie Raye"),
"43-ares":e("Ares"),"79-beta-ray-bill":e("Beta Ray Bill"),"218-destroyer":"Destroyer (Enchanted Armor)","321-hela":e("Hela"),"160-captain-planet":"Captain Planet","213-deadpool":e("Wade Wilson"),"247-evil-deadpool":e("Evil Deadpool"),"687-venom":e("Edward Brock"),"423-magneto":e("Max Eisenhardt"),"481-namor":e("Namor McKenzie"),
"235-ego":e("Ego"),"672-toxin":e("Edward Brock"),"379-kang":"Nathaniel Richards (Kang) (Earth-6311)","620-spider-man":e("Peter Parker"),"719-wonder-man":e("Simon Williams"),"443-mephisto":e("Mephisto"),"4-abomination":e("Emil Blonsky"),"414-loki":e("Loki Laufeyson"),"374-juggernaut":e("Cain Marko"),"120-bloodaxe":e("Jackie Lukus"),
"275-gamora":e("Gamora"),"336-hybrid":e("Scott Washington"),"547-red-hulk":e("Thaddeus Ross"),"222-doctor-doom":e("Victor von Doom"),"671-toxin":e("Patrick Mulligan"),"460-mister-sinister":e("Nathaniel Essex (Original)"),"717-wolverine":e("James Howlett"),"589-she-hulk":e("Jennifer Walters"),"303-groot":e("Groot"),"433-marvel-girl":"Rachel Summers (Earth-811)",
"48-atlas":e("Erik Josten"),"572-sandman":e("William Baker"),"339-iceman":e("Robert Drake"),"664-thunderstrike":e("Eric Masterson"),"345-iron-fist":e("Daniel Rand"),"605-skaar":e("Skaar"),"6-absorbing-man":e("Carl Creel"),"241-emma-frost":e("Emma Frost"),"185-colossus":e("Piotr Rasputin"),"269-franklin-richards":e("Franklin Richards"),
"728-ymir":e("Ymir"),"595-silk":e("Cindy Moon"),"256-fin-fang-foom":e("Fin Fang Foom"),"619-spider-gwen":"Gwendolyn Stacy (Earth-65)","658-thing":e("Benjamin Grimm"),"403-legion":e("David Haller"),"145-cable":e("Nathan Summers"),"148-cannonball":e("Samuel Guthrie"),"723-x-23":e("Laura Kinney"),"280-ghost-rider":e("Johnathon Blaze"),
"689-venom-iii":e("MacDonald Gargan"),"579-scarlet-witch":e("Wanda Maximoff"),"584-shadow-king":e("Amahl Farouk"),"11-agent-zero":e("Christoph Nord"),"536-quicksilver":e("Pietro Maximoff"),"681-utgard-loki":e("Utgard-Loki"),"57-azazel":e("Azazel"),"570-sabretooth":e("Victor Creed"),"29-annihilus":e("Annihilus"),"231-doppelganger":e("Doppelganger (Spider-Man)")};

const feitas = JSON.parse(readFileSync(ARQUIVO, "utf8"));
const PARAM={};
const campo=(c,k)=>{if(!PARAM[c.length+c.slice(0,200)]){const o={};let d=0,l=0,ini=0;const fim=(i)=>{const m=c.slice(ini,i).match(/^\s*([A-Za-z0-9_]+)\s*=([\s\S]*)$/);if(m)o[m[1]]=m[2].trim()};
 const s=c.indexOf("{{Marvel Database:");for(let i=s;i<c.length;i++){const p=c.substr(i,2);if(p==="{{"){d++;i++}else if(p==="}}"){d--;i++;if(d===0){fim(i-1);break}}else if(p==="[["){l++;i++}else if(p==="]]"){l--;i++}else if(c[i]==="|"&&d===1&&l<=0){fim(i);ini=i+1}}
 PARAM[c.length+c.slice(0,200)]=o}return PARAM[c.length+c.slice(0,200)][k]??""};
function limpar(t){
 t=t.replace(/<!--[\s\S]*?-->/g,"").replace(/<ref[^>]*\/>/gi,"").replace(/<ref[\s\S]*?<\/ref>/gi,"").replace(/<(gallery|tabber)[\s\S]*?<\/\1>/gi,"");
 let a;
 do{a=t;t=t.replace(/\[\[([^\[\]]*)\]\]/g,(_,d)=>{if(/^\s*(File|Image|Category):/i.test(d))return "";const s=d.split("|");return (s.length>1?s.at(-1):s[0].replace(/^:/,""))})}while(a!==t);
 do{a=t;t=t.replace(/\{\{([^{}]*)\}\}/g,(_,d)=>{const [n,...args]=d.split("|").map(s=>s.trim());const k=n.toLowerCase();if(k==="navigation"||k==="messagebox"){const b=d.match(/\|\s*(?:body|message|text)\s*=([\s\S]*)/i);return b?"\n"+b[1]:""}
   if(["power","wc","wp","dc","wikipedia","ability","image wiki"].includes(k)) return (k==="power"?args[1]||args[0]:args[1]||args[0])??"";return ""})}while(a!==t);
 do{a=t;t=t.replace(/\{\|(?:(?!\{\|)[\s\S])*?\|\}/g,"")}while(a!==t);
 return t.replace(/\[https?:\/\/\S+ ?([^\]]*)\]/g,"$1").replace(/'{2,}/g,"").replace(/<br\s*\/?>/gi,"\n").replace(/<[^>]+>/g,"")
  .replace(/&nbsp;/g," ").replace(/&mdash;/g,"—").replace(/&ndash;/g,"–").replace(/&amp;/g,"&").replace(/__[A-Z]+__/g,"")
  .replace(/^ *(={2,6})\s*(.+?)\s*\1 *$/gm,(_,__,h)=>"\n"+h.replace(/:$/,"")+"\n").replace(/^[*#:;]+ */gm,"")
  .replace(/\(\s*\)/g,"").replace(/[ \t]+/g," ").replace(/ +([.,;])/g,"$1").replace(/^ +| +$/gm,"").replace(/\n{3,}/g,"\n\n").trim();
}
const cortar=(t,n)=>{if(t.length<=n)return t;const ps=t.split("\n");let o="";for(const p of ps){if((o+p).length>n&&o.replace(/\s/g,"").length>200)break;o+=p+"\n"}
 o=o.trim().split("\n");while(o.length>1&&!/[.!?…"”)]$/.test(o.at(-1)))o.pop();o=o.join("\n");if(o.length>n*1.5){const c=o.slice(0,n);o=c.slice(0,c.lastIndexOf(". ")+1)}return o+"\n…"};
for (const [slug, titulo] of Object.entries(MAPA)) {
  if (feitas[slug]?.found) continue;
  const busca = new URLSearchParams({ action: "query", prop: "revisions|info", rvprop: "content", rvslots: "main", inprop: "url", redirects: "1", format: "json", formatversion: "2", titles: titulo });
  const r = await fetch(`https://marvel.fandom.com/api.php?${busca}`, { headers: { "User-Agent": AGENTE } });
  if (!r.ok) throw new Error(`Marvel Database respondeu ${r.status}; espere ${r.headers.get("retry-after") ?? "um pouco"} e rode de novo.`);
  await new Promise((ok) => setTimeout(ok, 2000));
  const pagina = (await r.json()).query.pages[0];
  const texto = pagina.revisions?.[0].slots.main.content;
  if (!texto || texto.startsWith("{{Disambig")) { console.log("sem artigo", slug, titulo); continue; }
  const historia = limpar(campo(texto, "History"));
  let resumo = limpar(campo(texto, "Overview"));
  if (resumo.length < 150) resumo = historia.split("\n").filter((l) => l.length > 150).slice(0, 3).join("\n\n");
  const sections = [["Resumo", cortar(resumo, 750).replace(/\n…$/, "")], ["Origem e História", cortar(historia, 7000)], ["Poderes e Habilidades", cortar(limpar(campo(texto, "Powers")), 7000)]]
    .filter(([, c]) => c.length > 40).map(([title, content]) => ({ title, content }));
  feitas[slug] = { found: true, source: "Marvel Database", url: pagina.fullurl, license: "CC BY-SA 3.0", sections };
  writeFileSync(ARQUIVO, JSON.stringify(feitas));
  console.log("ok", slug, pagina.title);
}
