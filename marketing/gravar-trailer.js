// Grava o trailer quadro a quadro (1080x1920, 30 fps) e gera o MP4 com ffmpeg.
// Uso: node marketing/gravar-trailer.js [pasta-de-saida]
// - Continua de onde parou (pula quadros já gravados)
// - Grava numa aba só (WORKERS=1): com várias abas o fundo pode sair diferente e o vídeo treme
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

// 1 aba só: abas diferentes podem desenhar o fundo com pequenas diferenças (o vídeo "treme")
const FPS = 30, DURATION = 27.5, WORKERS = Number(process.env.WORKERS) || 1;
const outDir = process.argv[2] || path.join(__dirname, "saida");
const framesDir = path.join(outDir, "frames");
const frameFile = (f) => path.join(framesDir, `f${String(f).padStart(4, "0")}.jpg`);

(async () => {
  fs.mkdirSync(framesDir, { recursive: true });
  const total = Math.round(FPS * DURATION);
  const todo = Array.from({ length: total }, (_, f) => f).filter((f) => !fs.existsSync(frameFile(f)));
  console.log(`faltam ${todo.length} de ${total} quadros`);
  const browser = await chromium.launch();
  let done = 0;
  await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
    await page.goto("file://" + path.join(__dirname, "trailer.html"));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    for (let i = w; i < todo.length; i += WORKERS) {
      const f = todo[i];
      // congela todas as animações no instante exato do quadro
      await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), (f / FPS) * 1000);
      const tmp = frameFile(f) + ".tmp";
      await page.screenshot({ path: tmp, type: "jpeg", quality: 92 });
      fs.renameSync(tmp, frameFile(f)); // só conta o quadro quando ele está completo
      if (++done % 60 === 0) console.log(`quadros: ${done}/${todo.length}`);
    }
  }));
  await browser.close();
  const mp4 = path.join(outDir, "LUMA-trailer.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(framesDir, "f%04d.jpg"),
    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
  console.log("vídeo:", mp4);
})();
