// Renderiza a composição (vídeo mudo) e depois o ffmpeg mixa a trilha sintetizada: saída em public/videos/arena-trailer.mp4
const path = require("path");
const { execFileSync } = require("child_process");
const { bundle } = require("@remotion/bundler");
const { renderMedia, selectComposition } = require("@remotion/renderer");

const browserExecutable = process.env.TRAILER_CHROME || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
(async () => {
  const entry = path.join(__dirname, "src", "index.ts");
  const serveUrl = await bundle({ entryPoint: entry, publicDir: path.join(__dirname, "public") });
  const chromiumOptions = { gl: "swangle", args: ["--no-sandbox"] };
  const composition = await selectComposition({ serveUrl, id: "Trailer", browserExecutable, chromiumOptions });
  const silent = path.join(__dirname, "out", "trailer-silent.mp4");
  await renderMedia({ composition, serveUrl, codec: "h264", crf: 17, outputLocation: silent, browserExecutable, chromiumOptions, concurrency: 3, timeoutInMilliseconds: 120000,
    onProgress: ({ progress }) => { if (Math.round(progress * 100) % 10 === 0) process.stdout.write(`\r${Math.round(progress * 100)}%`); } });
  const dest = path.join(__dirname, "..", "public", "videos", "arena-trailer.mp4");
  require("fs").mkdirSync(path.dirname(dest), { recursive: true });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", silent, "-i", path.join(__dirname, "public", "trailer-audio.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", dest]);
  console.log("\nok", dest);
})();
