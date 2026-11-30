import jsPDF from "jspdf";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";

export interface EtiquetaItem {
  code: string;
  description: string;
  qty: number | string;
  ubicacion: string;
  location?: string;
  user: string;
  elaboradoPor?: string;
  factura: string;
  fechaFactura?: string;
  po: string;
  gin: string;
  imprimir: "SENCILLA" | "DOBLE" | "TRIPLE" | "NO";
  copies: number;
}

const GAS_URL = "https://script.google.com/macros/s/AKfycbxmz8gpFIDlcogZpVRhk2LJLfpeJubkIiCjE4mmxse-M8SPfZ-fG2182wCM3hq-WIuxaA/exec";

// LOGO LOCAL servido desde public/ -> mismo origen: sin CORS y carga instantanea
const LOGO_BASE = import.meta.env.BASE_URL || "/";
const LOGO_CANDIDATOS = [
  LOGO_BASE + "logo-flex-americas.png",
  LOGO_BASE + "logo-etiqueta.png",
  LOGO_BASE + "logo-etiqueta.jpg",
  LOGO_BASE + "logo-flex.png",
  LOGO_BASE + "logo-flex.jpg",
];

let logoImgCache: HTMLImageElement | null = null;
let logoPromise: Promise<HTMLImageElement | null> | null = null;

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No cargo: " + src));
    img.src = src;
  });
}

export function getLogoImg(): Promise<HTMLImageElement | null> {
  if (logoImgCache) return Promise.resolve(logoImgCache);
  if (!logoPromise) {
    logoPromise = (async () => {
      for (const src of LOGO_CANDIDATOS) {
        try {
          const img = await cargarImagen(src);
          logoImgCache = img;
          return img;
        } catch {
          // intentar siguiente candidato
        }
      }
      return null;
    })();
  }
  return logoPromise;
}

// Precarga al importar el modulo: la primera impresion ya tiene el logo en memoria
void getLogoImg();
async function generateStockQR(code: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(GAS_URL + "?stock=" + encodeURIComponent(code), {
      width: 400,
      margin: 1,
      errorCorrectionLevel: "M",
    });
  } catch {
    return null;
  }
}

async function generateBarcode(code: string, w: number, h: number): Promise<string | null> {
  try {
    const canvas = document.createElement("canvas");
    JsBarcode(canvas, code, {
      format: "CODE128",
      width: 2.5,
      height: Math.round(h * 0.85),
      displayValue: false,
      margin: 2,
      background: "#ffffff",
      lineColor: "#000000",
    });
    const out = document.createElement("canvas");
    out.width = w;
    out.height = Math.round(canvas.height * (w / canvas.width));
    out.getContext("2d")!.drawImage(canvas, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  } catch {
    return null;
  }
}

function fitFs(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxSize: number,
  bold: boolean
): number {
  let fs = maxSize;
  while (fs >= 5) {
    ctx.font = `${bold ? "bold " : " "}${fs}px Helvetica,Arial,sans-serif`;
    if (ctx.measureText(text).width <= maxW) return fs;
    fs -= 0.5;
  }
  return 5;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxPx: number,
  maxLines: number
): string[] {
  if (!text) return [""];
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width > maxPx && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines.length ? lines : [""];
}

function fmtLabelDate(raw: string): string {
  const MESES = ["ENE","FEB","MAR","ABR","MAY","JUN","JUL","AGO","SEP","OCT","NOV","DIC"];
  if (!raw) return new Date().toLocaleDateString("es-MX");
  let d: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, dd] = raw.split("-");
    d = new Date(parseInt(y), parseInt(m) - 1, parseInt(dd));
  } else {
    d = new Date(raw);
  }
  if (isNaN(d.getTime())) return raw;
  return `${String(d.getDate()).padStart(2, "0")}/${MESES[d.getMonth()]}/${d.getFullYear()}`;
}

async function drawLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  item: EtiquetaItem,
  logoImg: HTMLImageElement | null,
  stockQrImg: HTMLImageElement | null,
  barcodeImg: HTMLImageElement | null,
  maxChars: number
) {
  ctx.save();
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, w, h);

  const pad = w * 0.035;
  const iw = w - pad * 2;
  const cx = x + w / 2;
  const zh = { hdr: 0.16, po: 0.10, rcv: 0.10, usr: 0.10, loc: 0.10, cod: 0.14, bot: 0.30 };
  let zy = y;
  const zs: Record<string, number> = {};
  for (const k of ["hdr", "po", "rcv", "usr", "loc", "cod", "bot"]) {
    zs[k] = zy;
    zy += zh[k as keyof typeof zh] * h;
  }

  const hh = zh.hdr * h;
  const titleStr = "FLEX AMERICAS";
  const titleFs = fitFs(ctx, titleStr, iw * 0.68, hh * 0.68, true);
  ctx.font = `bold ${titleFs}px Helvetica,Arial,sans-serif`;
  const titleW = ctx.measureText(titleStr).width;
  const logoSz = Math.min(hh * 0.8, titleFs * 1.05);
  const gap = logoSz * 0.28;
  const blockW = logoSz + gap + titleW;
  const hMidY = zs.hdr + hh / 2;

  if (logoImg) {
    try { ctx.drawImage(logoImg, cx - blockW / 2, hMidY - logoSz / 2, logoSz, logoSz); } catch {}
  } else {
    ctx.fillStyle = "#1e3c72";
    ctx.fillRect(cx - blockW / 2, hMidY - logoSz / 2, logoSz, logoSz);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.max(logoSz * 0.3, 6)}px Helvetica,Arial,sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("FLEX", cx - blockW / 2 + logoSz / 2, hMidY);
  }

  ctx.fillStyle = "#000";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${titleFs}px Helvetica,Arial,sans-serif`;
  ctx.fillText(titleStr, cx - blockW / 2 + logoSz + gap, hMidY);

  const qrZoneH = (y + h) - zs.po - pad * 0.5;
  const qrZoneW = w * 0.26;
  const qrSz = Math.min(qrZoneW - pad, qrZoneH);
  const qrX = x + (qrZoneW - qrSz) / 2;
  const qrY = zs.po + (qrZoneH - qrSz) / 2;

  const textStartX = x + qrZoneW + pad * 0.3;
  const textAvailW = (x + w - pad) - textStartX;
  const textCx = textStartX + textAvailW / 2;

  function row(text: string, zone: keyof typeof zh, bold2: boolean, underline: boolean) {
    const rh = zh[zone] * h;
    const fs = fitFs(ctx, text, textAvailW, rh * 0.72, bold2);
    ctx.font = `${bold2 ? "bold " : " "}${fs}px Helvetica,Arial,sans-serif`;
    ctx.fillStyle = "#000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ry = zs[zone] + rh / 2;
    ctx.fillText(text, textCx, ry);
    if (underline) {
      const tw = ctx.measureText(text).width;
      ctx.beginPath();
      ctx.moveTo(textCx - tw / 2, ry + fs * 0.55);
      ctx.lineTo(textCx + tw / 2, ry + fs * 0.55);
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
  }

  row(`PO:${item.po || ""}        GIN:${item.gin || ""}`, "po", false, false);
  row(`RECEIVED ON: ${fmtLabelDate(item.fechaFactura || "")}`, "rcv", false, false);
  row(`USER: ${item.user || item.elaboradoPor || ""}`, "usr", false, false);
  row(`LOCATION: ${item.ubicacion || item.location || ""}`, "loc", true, true);

  const codRh = zh.cod * h;
  const codFs = fitFs(ctx, item.code || "", textAvailW, codRh * 0.8, true);
  ctx.font = `bold ${codFs}px Helvetica,Arial,sans-serif`;
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(item.code || "", textCx, zs.cod + codRh / 2);

  const botY = zs.bot;
  const botH = zh.bot * h;
  const bcH = botH * 0.35;
  const bcW = textAvailW;
  const bcX = textStartX;
  const bcY = botY + botH * 0.03;
  if (barcodeImg) {
    try { ctx.drawImage(barcodeImg, bcX, bcY, bcW, bcH); } catch {}
  }

  const descY0 = bcY + bcH + botH * 0.04;
  const descH = (y + h) - descY0 - pad * 0.2;
  const lineH = descH / 2;
  const dfs = Math.max(lineH * 0.8, 8);
  ctx.font = `${dfs}px Helvetica,Arial,sans-serif`;
  const descLines = wrapText(ctx, item.description || "", textAvailW, 2);
  const descCx = textStartX + textAvailW / 2;
  const dlh = dfs * 1.2;
  const totalDH = descLines.length * dlh;
  let dy = descY0 + (descH - totalDH) / 2 + dfs * 0.75;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#000";
  descLines.forEach((l) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(textStartX, dy - dfs * 1.1, textAvailW, dfs * 1.4);
    ctx.clip();
    ctx.fillText(l, descCx, dy);
    ctx.restore();
    dy += dlh;
  });

  if (stockQrImg) {
    try { ctx.drawImage(stockQrImg, qrX, qrY, qrSz, qrSz); } catch {}
  }
  ctx.restore();
}

export async function generarEtiquetaPDF(items: EtiquetaItem[]): Promise<Record<string, string>> {
  const CHAR_LIMITS = { SENCILLA: 80, DOBLE: 40, TRIPLE: 30 };
  const grupos: Record<string, EtiquetaItem[]> = { SENCILLA: [], DOBLE: [], TRIPLE: [] };
  items.forEach((r) => {
    const t = (r.imprimir || "SENCILLA").toUpperCase() as keyof typeof grupos;
    if (grupos[t]) {
      const pages = Math.max(1, parseInt(String(r.copies || 1), 10));
      for (let i = 0; i < pages; i++) grupos[t].push({ ...r });
    }
  });

  const logoImg = await getLogoImg();
  const pdfFiles: Record<string, string> = {};
  const MG = 8;

  for (const tipo of ["SENCILLA", "DOBLE", "TRIPLE"] as const) {
    const itemsTipo = grupos[tipo];
    if (!itemsTipo.length) continue;
    const maxChars = CHAR_LIMITS[tipo];
    let doc: jsPDF;
    let PW: number, PH: number;
    if (tipo === "SENCILLA") {
      doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "letter" });
      PW = 279; PH = 216;
    } else {
      doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "letter" });
      PW = 216; PH = 279;
    }
    const DPI = 3.78;
    const slotsPerPage = tipo === "SENCILLA" ? 1 : tipo === "DOBLE" ? 2 : 3;
    const gapMM = tipo === "TRIPLE" ? 3 : 4;
    const labelH = (PH - MG * 2 - (slotsPerPage - 1) * gapMM) / slotsPerPage;
    const labelW = PW - MG * 2;

    for (let idx = 0; idx < itemsTipo.length; idx++) {
      if (idx > 0) doc.addPage();
      const it = itemsTipo[idx];
      const cv = document.createElement("canvas");
      cv.width = Math.round(PW * DPI);
      cv.height = Math.round(PH * DPI);
      const ctx = cv.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, cv.width, cv.height);

      const stockQrURL = it.code ? await generateStockQR(it.code) : null;
      const stockQrImg = stockQrURL ? await new Promise<HTMLImageElement | null>((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => res(null);
        i.src = stockQrURL;
      }) : null;

      const bcTargetW = Math.round(labelW * DPI * 0.7);
      const bcTargetH = Math.round(labelH * DPI * 0.22);
      const barcodeURL = it.code ? await generateBarcode(it.code, bcTargetW, bcTargetH) : null;
      const barcodeImg = barcodeURL ? await new Promise<HTMLImageElement | null>((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => res(null);
        i.src = barcodeURL;
      }) : null;

      for (let s = 0; s < slotsPerPage; s++) {
        const lx = MG * DPI;
        const ly = (MG + s * (labelH + gapMM)) * DPI;
        await drawLabel(ctx, lx, ly, labelW * DPI, labelH * DPI, it, logoImg, stockQrImg, barcodeImg, maxChars);
      }

      const imgData = cv.toDataURL("image/jpeg", 0.92);
      doc.addImage(imgData, "JPEG", 0, 0, PW, PH);
    }
    pdfFiles[tipo] = doc.output("datauristring").split(",")[1];
  }
  return pdfFiles;
}

export function abrirPDFBase64(b64: string) {
  const bytes = atob(b64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  window.open(URL.createObjectURL(new Blob([arr], { type: "application/pdf" })), "_blank");
}