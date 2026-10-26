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

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new Error("Error leyendo archivo"));
    r.readAsDataURL(file);
  });
}

export function normalizeEmpId(v: string): string {
  let s = (v || "").toString().trim().toUpperCase().replace(/\s+/g, "");
  if (/^\d+\.0+$/.test(s)) s = s.split(".")[0];
  if (/^\d+$/.test(s)) s = String(parseInt(s, 10));
  return s;
}