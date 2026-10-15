// scripts/generar-iconos.mjs
import sharp from "sharp";
import { readdirSync } from "node:fs";
import { join } from "node:path";

const PUBLIC_DIR = "./public";

// Usar logo-flex-americas.png como base (el PNG es mejor que JPG)
const FUENTE = join(PUBLIC_DIR, "logo-flex-americas.png");

async function main() {
  console.log("\n=== GENERANDO ICONOS ===\n");

  const meta = await sharp(FUENTE).metadata();
  console.log(`Fuente: logo-flex-americas.png (${meta.width}x${meta.height})\n`);

  // Iconos a generar: (nombre, tamaño, fondo, ratio del logo)
  const iconos = [
    { name: "favicon-16x16.png", size: 16, bg: "#ffffff", ratio: 1.0 },
    { name: "favicon-32x32.png", size: 32, bg: "#ffffff", ratio: 1.0 },
    { name: "favicon-48x48.png", size: 48, bg: "#ffffff", ratio: 1.0 },
    { name: "apple-touch-icon.png", size: 180, bg: "#ffffff", ratio: 0.9 },
    { name: "icon-192.png", size: 192, bg: "#ffffff", ratio: 0.85 },
    { name: "icon-512.png", size: 512, bg: "#ffffff", ratio: 0.85 },
    { name: "icon-maskable-512.png", size: 512, bg: "#2563eb", ratio: 0.7 },
  ];

  for (const ico of iconos) {
    const logoSize = Math.floor(ico.size * ico.ratio);

    // Redimensionar el logo al tamaño final (manteniendo aspecto)
    const logoBuf = await sharp(FUENTE)
      .resize(logoSize, logoSize, {
        fit: "contain",
        background: { r: 255, g: 255, b: 255, alpha: 0 },
        kernel: "lanczos3", // mejor interpolacion para upscale
      })
      .png()
      .toBuffer();

    // Componer sobre canvas con fondo
    await sharp({
      create: {
        width: ico.size,
        height: ico.size,
        channels: 4,
        background: ico.bg,
      },
    })
      .composite([{ input: logoBuf, gravity: "center" }])
      .png()
      .toFile(join(PUBLIC_DIR, ico.name));

    console.log(
      "  OK  " + ico.name.padEnd(28) + ico.size + "x" + ico.size
    );
  }

  // OG Image (1200x630)
  const ogLogoSize = 400;
  const ogLogoBuf = await sharp(FUENTE)
    .resize(ogLogoSize, ogLogoSize, {
      fit: "contain",
      background: { r: 255, g: 255, b: 255, alpha: 0 },
      kernel: "lanczos3",
    })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: 1200,
      height: 630,
      channels: 4,
      background: "#ffffff",
    },
  })
    .composite([{ input: ogLogoBuf, gravity: "center" }])
    .png()
    .toFile(join(PUBLIC_DIR, "og-image.png"));

  console.log("  OK  " + "og-image.png".padEnd(28) + "1200x630");

  console.log("\n=============================================");
  console.log(" ICONOS GENERADOS ✅");
  console.log("=============================================\n");
  console.log("Nota: el favicon.ico se genera en https://favicon.io");
  console.log("      (sube public/icon-512.png y descarga el ZIP)");
  console.log("");
}

main().catch((e) => {
  console.error("ERROR:", e);
  process.exit(1);
});