// Prepara as 3 trilhas oficiais em public/audio/music/ (corte, fade e loudness comum de -16 LUFS).
// Uso: AUDIO_LOBBY=… AUDIO_VICTORY=… AUDIO_DEFEAT=… node tools/audio/musica.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
const { AUDIO_LOBBY, AUDIO_VICTORY, AUDIO_DEFEAT } = process.env;
if (!AUDIO_LOBBY || !AUDIO_VICTORY || !AUDIO_DEFEAT) { console.error("defina AUDIO_LOBBY, AUDIO_VICTORY e AUDIO_DEFEAT"); process.exit(1); }
mkdirSync("public/audio/music", { recursive: true });
const LN = "loudnorm=I=-16:TP=-1.5:LRA=9";
const faixas = [
  // lobby: laço contínuo; entra com 0,4 s de fade e sai com 0,4 s (o laço do Howler emenda sem estalo)
  { src: AUDIO_LOBBY, out: "lobby_theme", af: `afade=t=in:d=0.4,afade=t=out:st=%OUT%:d=0.4,${LN}` },
  // vitória: inteira, fade de 1,2 s no fim
  { src: AUDIO_VICTORY, out: "victory", af: `afade=t=out:st=%OUT%:d=1.2,${LN}` },
  // derrota: 0:00–1:35 com fade-out de 2 s terminando em 1:35
  { src: AUDIO_DEFEAT, out: "defeat", to: 95, af: `afade=t=out:st=93:d=2,${LN}` },
];
for (const f of faixas) {
  const dur = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f.src], { encoding: "utf8" }));
  const fim = f.to ?? dur;
  const af = f.af.replace("%OUT%", String(+(fim - (f.out === "lobby_theme" ? 0.4 : 1.2)).toFixed(2)));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", f.src, ...(f.to ? ["-t", String(f.to)] : []), "-af", af, "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "160k", `public/audio/music/${f.out}.mp3`]);
  const d2 = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `public/audio/music/${f.out}.mp3`], { encoding: "utf8" }).trim();
  console.log(f.out.padEnd(12), `fonte ${dur.toFixed(1)} s -> ${(+d2).toFixed(1)} s`);
}
