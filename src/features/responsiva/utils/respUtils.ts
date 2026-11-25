import SignaturePad from "signature_pad";

export function initSignaturePad(canvas: HTMLCanvasElement): SignaturePad {
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  const w = canvas.offsetWidth || 400;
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
  const data = pad.toData();
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.scale(ratio, ratio);
  pad.clear();
  if (data.length > 0) pad.fromData(data);
}

export function fileToBase64(file: File, maxDim = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Error leyendo archivo"));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      if (!file.type.startsWith("image/")) {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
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
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function normalizeEmpId(v: string): string {
  let s = (v || "").toString().trim().toUpperCase().replace(/\s+/g, "");
  if (/^\d+\.0+$/.test(s)) s = s.split(".")[0];
  if (/^\d+$/.test(s)) s = String(parseInt(s, 10));
  return s;
}