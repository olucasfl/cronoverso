// Corta, mistura, normaliza e codifica os sons da arena em public/audio/.
// Uso (de dentro de cronoverso/):  AUDIO_RAW=/pasta/com/mp3 AUDIO_KENNEY=/pasta/com/os/4/kenney node tools/audio/processar.mjs
//   AUDIO_RAW      : os mp3 baixados (qualquer subpasta; o script acha pelo trecho do nome)
//   AUDIO_KENNEY   : pasta com rpg/ impact/ scifi/ ui/ (zips da Kenney, CC0, já extraídos)
// Os originais NÃO vão para o repositório; só o resultado em public/audio/ e o relatório audio-report.json.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, statSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const RAW = process.env.AUDIO_RAW, KEN = process.env.AUDIO_KENNEY;
if (!RAW || !KEN) { console.error("defina AUDIO_RAW e AUDIO_KENNEY"); process.exit(1); }
const OUT = "public/audio", TMP = join(process.env.TMPDIR ?? "/tmp", "arena-audio-tmp");
rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });

const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const rawFiles = walk(RAW), kenFiles = walk(KEN);
const raw = (frag) => { const m = rawFiles.filter((f) => f.includes(frag)); if (!m.length) throw new Error("não achei " + frag); return m[0]; };
const ken = (name) => { const m = kenFiles.filter((f) => f.endsWith("/" + name)); if (!m.length) throw new Error("não achei " + name); return m[0]; };
const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" });

/** Pico (dBFS) e loudness integrada (LUFS) de um arquivo. */
function medir(f) {
  const vd = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-i", f, "-af", "volumedetect,ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const pk = /max_volume: (-?[\d.]+) dB/.exec(vd), li = [...vd.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  const dur = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }));
  return { peak: pk ? +pk[1] : null, lufs: li ? +li[1] : null, dur: +dur.toFixed(2) };
}

const FADE_IN = 0.002, FADE_OUT = 0.03, ALVO_PICO = -1.5; // -1,5: sobra para o estouro do mp3 (pico real fica ≤ -1)
/**
 * Cada som: camadas { f, ss, to, vol (dB), delay (s) } mixadas; depois corte final, fade, normalização de pico a -1 dBFS.
 * `src` é só para o relatório (de qual arquivo veio).
 */
const SONS = [
  // compartilhados
  ...[0, 1, 2, 3, 4].map((i) => ({ id: `shared/footstep_${i + 1}`, layers: [{ f: ken(`footstep_concrete_00${i}.ogg`) }], src: `Kenney impact: footstep_concrete_00${i}` })),
  { id: "shared/hit_crit", layers: [{ f: ken("impactMetal_light_000.ogg") }], src: "Kenney impact: impactMetal_light_000" },
  // Fase 2: interface e movimento (Kenney Interface/Impact Sounds, CC0). O volume relativo fica em lib/arena/audio/slots.ts.
  { id: "ui/hover", layers: [{ f: ken("tick_001.ogg") }], src: "Kenney interface: tick_001" },
  { id: "ui/click", layers: [{ f: ken("click_002.ogg") }], src: "Kenney interface: click_002" },
  { id: "ui/hero_select", layers: [{ f: ken("confirmation_001.ogg") }], src: "Kenney interface: confirmation_001" },
  { id: "ui/countdown", layers: [{ f: ken("bong_001.ogg") }], src: "Kenney interface: bong_001" },
  { id: "shared/jump", layers: [{ f: ken("impactSoft_medium_000.ogg") }], src: "Kenney impact: impactSoft_medium_000" },
  { id: "shared/land", layers: [{ f: ken("impactSoft_heavy_000.ogg") }], src: "Kenney impact: impactSoft_heavy_000" },
  { id: "shared/hit_normal", layers: [{ f: ken("impactGeneric_light_000.ogg") }], src: "Kenney impact: impactGeneric_light_000" },
  // Golpe rápido (F): chiado curto de movimento e impacto seco; o Capitão ganha o estalo metálico do escudo/manopla
  { id: "shared/melee_swing", layers: [{ f: raw("heavy-whoosh-06"), ss: 0.15, to: 0.4 }], src: "dragon-studio heavy-whoosh-06 0.15–0.4" },
  { id: "shared/melee_hit", layers: [{ f: ken("impactPunch_medium_001.ogg") }], src: "Kenney impact: impactPunch_medium_001" },
  { id: "bastiao/melee_hit", layers: [{ f: ken("impactMetal_light_001.ogg") }, { f: ken("impactPunch_medium_000.ogg"), vol: -4 }], src: "Kenney impact: impactMetal_light_001 + impactPunch_medium_000" },
  // Homem de Ferro (Kenney Sci-Fi): Disparo Perfurante, trava de mira, pulso do escudo, pouso de impacto e salva de mísseis
  { id: "armadura/pierce_shot", layers: [{ f: ken("laserLarge_002.ogg") }], src: "Kenney sci-fi: laserLarge_002" },
  { id: "armadura/lock_on", layers: [{ f: ken("computerNoise_001.ogg"), ss: 0, to: 0.25 }], src: "Kenney sci-fi: computerNoise_001 (0–0.25 s)" },
  { id: "armadura/shield_pulse", layers: [{ f: ken("forceField_002.ogg") }], src: "Kenney sci-fi: forceField_002" },
  { id: "armadura/crash_land", layers: [{ f: ken("lowFrequency_explosion_000.ogg") }, { f: ken("impactMetal_heavy_003.ogg"), vol: -4 }], src: "Kenney sci-fi lowFrequency_explosion_000 + impact impactMetal_heavy_003" },
  { id: "armadura/missile_salvo", layers: [{ f: ken("thrusterFire_003.ogg") }], src: "Kenney sci-fi: thrusterFire_003" },
  { id: "armadura/missile_boom", layers: [{ f: ken("explosionCrunch_001.ogg") }], src: "Kenney sci-fi: explosionCrunch_001" },
  // Capitão: pancada de escudo no chão (Golpe Sísmico) e Descarga Cinética
  { id: "bastiao/quake_slam", layers: [{ f: ken("impactPlate_heavy_003.ogg") }, { f: ken("impactMetal_heavy_002.ogg"), vol: -3 }], src: "Kenney impact: impactPlate_heavy_003 + impactMetal_heavy_002" },
  { id: "bastiao/discharge", layers: [{ f: ken("impactMetal_heavy_004.ogg") }, { f: raw("heavy-whoosh-06"), ss: 0.1, to: 0.5, vol: -6 }], src: "Kenney impactMetal_heavy_004 + dragon-studio heavy-whoosh-06" },
  // Homem de Ferro
  { id: "armadura/repulsor_fire", layers: [{ f: ken("laserSmall_004.ogg") }], src: "Kenney sci-fi: laserSmall_004 (substitui dragon_studio-laser-sfx-570440, não enviado)" },
  { id: "armadura/pulse_blast", layers: [{ f: raw("short-energy-beam-shot-4") }], src: "yodguard short-energy-beam-shot-4" },
  { id: "armadura/unibeam_ult", layers: [{ f: raw("short-energy-beam-shot-2") }], src: "yodguard short-energy-beam-shot-2 (substitui space-laser-74047, não enviado)" },
  { id: "armadura/thruster_loop", loop: 0.5, layers: [{ f: raw("thruster-loop") }], src: "benvibrant thruster-loop (emendado em loop contínuo)" },
  // Homem-Aranha
  { id: "tecelao/web_shot", layers: [{ f: raw("string-tightens-and-whips"), ss: 1.0, to: 3.0 }], src: "string-tightens-and-whips 0:01–0:03" },
  { id: "tecelao/acrobatic_whoosh", layers: [{ f: raw("fast-swoosh-02"), ss: 0.2, to: 0.85 }], src: "universfield fast-swoosh-02 0.2–0.85" },
  { id: "tecelao/web_swing", layers: [{ f: raw("fast-swoosh-02"), ss: 0.2, to: 0.85 }], filter: "atempo=0.75,lowpass=f=5200", src: "universfield fast-swoosh-02 mais lento e abafado (só há um whoosh rápido enviado)" },
  // Capitão América
  { id: "bastiao/shield_bash", layers: [{ f: raw("classic-punch-impact"), ss: 0, to: 0.5 }], src: "universfield classic-punch-impact 0–0.5" },
  { id: "bastiao/shield_throw", layers: [{ f: raw("whoosh-dark"), ss: 0.2, to: 1.0 }], src: "whoosh-dark 0.2–1.0" },
  { id: "bastiao/shield_ricochet", layers: [{ f: raw("sword-slash-with-metal-shield-impact"), ss: 0.15, to: 0.85 }], src: "daviddumaisaudio sword-slash-with-metal-shield-impact 0.15–0.85" },
  { id: "bastiao/shield_block", layers: [{ f: raw("shield-guard-6963.mp3"), ss: 0, to: 0.6 }], src: "shield-guard-6963 0–0.6" },
  { id: "bastiao/shield_block_heavy", layers: [{ f: ken("impactMetal_heavy_001.ogg") }, { f: raw("shield-guard-6963.mp3"), ss: 0, to: 0.6, vol: -6, delay: 0.02 }], src: "Kenney impact: impactMetal_heavy_001 + shield-guard-6963 (-6 dB)" },
  // Thor
  { id: "estrondo/mjolnir_swing", layers: [{ f: raw("heavy-whoosh-06"), ss: 0, to: 1.2 }], src: "dragon-studio heavy-whoosh-06 0–1.2" },
  // golpe básico repetitivo (botão esquerdo): curto, macio e baixo; o som forte fica para as habilidades
  { id: "estrondo/mjolnir_basic", layers: [{ f: raw("heavy-whoosh-06"), ss: 0.1, to: 0.65, vol: -8 }], src: "dragon-studio heavy-whoosh-06 0.1–0.65, -8 dB" },
  // tiro de longe (botão esquerdo, a cada 0,38 s): estalo elétrico curto; o trovão de 4 s fica só para o Golpe Trovão e a Ultimate
  { id: "estrondo/bolt_zap", layers: [{ f: raw("whoosh-dark"), ss: 0.25, to: 0.75, vol: -3 }, { f: raw("powerful-thunder-crack"), ss: 0.05, to: 0.5, vol: -12 }], filter: "lowpass=f=1100,afade=t=out:st=0.35:d=0.15", src: "whoosh-dark 0.25–0.75 + zenosounds powerful-thunder-crack 0.05–0.5 (-12 dB), passa-baixa 1,1 kHz: grave e macio" },
  { id: "estrondo/mjolnir_hit", layers: [{ f: raw("cinematic-impact-hit"), ss: 0, to: 1.5 }], src: "universfield cinematic-impact-hit 0–1.5" },
  { id: "estrondo/lightning_call", layers: [{ f: raw("powerful-thunder-crack"), ss: 0, to: 4 }], src: "zenosounds powerful-thunder-crack 0:00–0:04" },
  { id: "estrondo/thunder_slam", layers: [{ f: ken("lowFrequency_explosion_000.ogg") }, { f: raw("powerful-thunder-crack"), ss: 4, to: 8, vol: -3, delay: 0.1 }], src: "Kenney sci-fi: lowFrequency_explosion_000 + thunder-crack 0:04–0:08 (a faixa de 8 s do pedido não foi enviada)" },
];

const relatorio = [];
for (const s of SONS) {
  const tmp = join(TMP, s.id.replace("/", "_"));
  const inputs = [], filt = [];
  s.layers.forEach((l, i) => {
    inputs.push(...(l.ss != null ? ["-ss", String(l.ss)] : []), ...(l.to != null ? ["-to", String(l.to)] : []), "-i", l.f);
    filt.push(`[${i}:a]aformat=sample_rates=44100:channel_layouts=mono,volume=${l.vol ?? 0}dB${l.delay ? `,adelay=${Math.round(l.delay * 1000)}` : ""}[a${i}]`);
  });
  const mix = s.layers.length > 1 ? `${s.layers.map((_, i) => `[a${i}]`).join("")}amix=inputs=${s.layers.length}:normalize=0:duration=longest[m]` : "[a0]anull[m]";
  let chain = "[m]" + (s.filter ? s.filter + "," : "") + "anull[x]";
  ff([...inputs, "-filter_complex", [...filt, mix, chain].join(";"), "-map", "[x]", "-c:a", "pcm_s16le", tmp + ".wav"]);
  let alvo = tmp + ".wav";
  if (s.loop) { // emenda: a cauda do corpo se dissolve na cabeça, e o fim leva de volta ao começo sem estalo
    const x = s.loop, d = medir(alvo).dur;
    const lb = +(d - x).toFixed(3);
    ff(["-i", alvo, "-filter_complex", `[0:a]asplit[s1][s2];[s1]atrim=${x}:${d},asetpts=PTS-STARTPTS,afade=t=out:st=${(lb - x).toFixed(3)}:d=${x}[b];[s2]atrim=0:${x},asetpts=PTS-STARTPTS,afade=t=in:d=${x},adelay=${Math.round((lb - x) * 1000)}[h];[b][h]amix=inputs=2:normalize=0:duration=longest[o]`, "-map", "[o]", tmp + "_loop.wav"]);
    alvo = tmp + "_loop.wav";
  }
  const dur0 = medir(alvo).dur;
  const fades = s.loop ? "" : `afade=t=in:d=${FADE_IN},afade=t=out:st=${Math.max(0, dur0 - FADE_OUT).toFixed(3)}:d=${FADE_OUT}`;
  const fadedWav = tmp + "_f.wav";
  ff(["-i", alvo, "-af", fades || "anull", "-c:a", "pcm_s16le", fadedWav]);
  const antes = medir(alvo), pk = medir(fadedWav).peak ?? 0, ganho = ALVO_PICO - pk;
  mkdirSync(join(OUT, s.id.split("/")[0]), { recursive: true });
  const dest = join(OUT, s.id + ".mp3");
  ff(["-i", fadedWav, "-af", `volume=${ganho.toFixed(2)}dB`, "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-q:a", "3", dest]);
  const depois = medir(dest);
  relatorio.push({ slot: s.id, origem: s.src, duracao_s: depois.dur, pico_antes_db: antes.peak, ganho_db: +ganho.toFixed(2), pico_depois_db: depois.peak, lufs: depois.lufs, bytes: statSync(dest).size });
}
writeFileSync(join(OUT, "audio-report.json"), JSON.stringify(relatorio, null, 1));
console.table(relatorio.map((r) => ({ slot: r.slot, dur: r.duracao_s, antes: r.pico_antes_db, ganho: r.ganho_db, depois: r.pico_depois_db, lufs: r.lufs, kb: Math.round(r.bytes / 1024) })));
