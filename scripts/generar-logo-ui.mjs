// scripts/generar-logo-ui.mjs
import sharp from "sharp";
import { join } from "node:path";

const FUENTE = "./public/logo-flex-americas.png";
const DESTINO = "./public/logo-flex.png";

async function main() {
  // Generar version 512x512 con fondo transparente para usar en React
  // (el logo original tiene fondo blanco, pero al escalar queda bien)
  await sharp(FUENTE)
    .resize(512, 512, {
      fit: "contain",
      background: { r: 255, g: 255, b: 255, alpha: 0 },
      kernel: "lanczos3",
    })
    .png()
    .toFile(DESTINO);

  console.log("  OK  logo-flex.png (512x512)");
}

main().catch((e) => {
  console.error("ERROR:", e);
  process.exit(1);
});