export interface FotoComprimida { compressed: string; kb: number; }

export function compressImageFile(file: File): Promise<FotoComprimida> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const b64 = (ev.target?.result as string);
      const img = new Image();
      img.src = b64;
      img.onload = () => {
        const MAX = 800;
        let w = img.width;
        let h = img.height;
        if (w > MAX || h > MAX) {
          if (w > h) { h = Math.round((h * MAX) / w); w = MAX; }
          else { w = Math.round((w * MAX) / h); h = MAX; }
        }
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext("2d");
        if (!ctx) { resolve({ compressed: b64, kb: 0 }); return; }
        ctx.drawImage(img, 0, 0, w, h);
        let compressed = cv.toDataURL("image/jpeg", 0.45);
        if (Math.round((compressed.length * 0.75) / 1024) > 600) {
          compressed = cv.toDataURL("image/jpeg", 0.3);
        }
        resolve({ compressed, kb: Math.round((compressed.length * 0.75) / 1024) });
      };
      img.onerror = () => resolve({ compressed: b64, kb: 0 });
    };
    reader.onerror = () => reject(new Error("Error leyendo imagen"));
    reader.readAsDataURL(file);
  });
}