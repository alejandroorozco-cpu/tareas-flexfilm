import SignaturePad from "signature_pad";

export function normalizeEmpId(raw: string): string {
  const s = String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!s) return "";
  if (/^\d+\.0+$/.test(s)) return s.split(".")[0];
  if (/^\d+$/.test(s)) return String(Number.parseInt(s, 10));
  return s;
}

export function initSignaturePad(canvas: HTMLCanvasElement): SignaturePad {
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  const w = canvas.offsetWidth || 420;
  const h = canvas.offsetHeight || 160;
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.scale(ratio, ratio);
  canvas.style.touchAction = "none";
  return new SignaturePad(canvas, { backgroundColor: "white" });
}

export function resizeSignaturePad(canvas: HTMLCanvasElement, pad: SignaturePad): void {
  const w = canvas.offsetWidth;
  const h = canvas.offsetHeight;
  if (!w || !h) return;
  const strokes = pad.toData();
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.scale(ratio, ratio);
  pad.clear();
  if (strokes.length > 0) pad.fromData(strokes);
}

export function fileToBase64(file: File, maxDim = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen"));
    reader.onload = () => {
      const raw = String(reader.result || "");
      if (!file.type.startsWith("image/")) {
        resolve(raw);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(raw);
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = "image/png"): Blob {
  const parts = dataUrl.split(",");
  const mimeMatch = parts[0]?.match(/data:([^;]+);base64/i);
  const mime = mimeMatch?.[1] || fallbackMime;
  const bin = atob(parts[1] || "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}