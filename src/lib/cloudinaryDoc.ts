// ============================================================
// Cloudinary — Subida de documentos (PDFs) con raw/upload
// Usa el mismo preset unsigned existente
// ============================================================

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

if (!CLOUD_NAME || !UPLOAD_PRESET) {
  console.warn("Cloudinary no configurado. Revisa .env.local");
}

export interface ResultadoSubidaDoc {
  url: string;
  publicId: string;
  bytes: number;
  formato: string;
}

/**
 * Sube un PDF o imagen a Cloudinary.
 * - Si es PDF → raw/upload
 * - Si es imagen → image/upload
 */
export async function subirDocumento(
  archivo: File,
  carpeta = "compras",
  onProgreso?: (pct: number) => void
): Promise<ResultadoSubidaDoc> {
  if (!CLOUD_NAME || !UPLOAD_PRESET) {
    throw new Error("Cloudinary no configurado");
  }

  if (archivo.size > 20 * 1024 * 1024) {
    throw new Error("Archivo muy grande (máximo 20 MB)");
  }

  // Detectar tipo
  const esPdf = archivo.type === "application/pdf" || archivo.name.toLowerCase().endsWith(".pdf");
  const tipoUpload = esPdf ? "raw" : "image";
  
  const formData = new FormData();
  formData.append("file", archivo);
  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("folder", carpeta);

  const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${tipoUpload}/upload`;

  console.log(`📤 Subiendo ${esPdf ? "PDF" : "imagen"} a Cloudinary: ${url}`);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.timeout = 60000;

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgreso) {
        onProgreso(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          console.log("✅ Subida OK:", data);
          resolve({
            url: data.secure_url,
            publicId: data.public_id,
            bytes: data.bytes,
            formato: data.format || (esPdf ? "pdf" : "image"),
          });
        } catch {
          reject(new Error("Respuesta inválida de Cloudinary"));
        }
      } else {
        console.error("❌ Error Cloudinary:", xhr.status, xhr.responseText);
        reject(new Error(`Error subiendo (${xhr.status}): ${xhr.responseText.substring(0, 200)}`));
      }
    };

    xhr.onerror = () => reject(new Error("Error de red al subir"));
    xhr.ontimeout = () => reject(new Error("Timeout subiendo documento"));
    xhr.send(formData);
  });
}