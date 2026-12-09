// Grava o trailer quadro a quadro (1080x1920, 30 fps) e gera o MP4 com ffmpeg.
// Uso: node marketing/gravar-trailer.js [pasta-de-saida]
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const FPS = 30, DURATION = 27.5;
const outDir = process.argv[2] || path.join(__dirname, "saida");
const framesDir = path.join(outDir, "frames");

(async () => {
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  await page.goto("file://" + path.join(__dirname, "trailer.html"));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const total = Math.round(FPS * DURATION);
  for (let f = 0; f < total; f++) {
    const ms = (f / FPS) * 1000;
    // congela todas as animações no instante exato do quadro
    await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), ms);
    await page.screenshot({ path: path.join(framesDir, `f${String(f).padStart(4, "0")}.jpg`), type: "jpeg", quality: 92 });
    if (f % 60 === 0) process.stdout.write(`quadro ${f}/${total}\n`);
  }
  await browser.close();
  const mp4 = path.join(outDir, "LUMA-trailer.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(framesDir, "f%04d.jpg"),
    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
  console.log("vídeo:", mp4);
})();
