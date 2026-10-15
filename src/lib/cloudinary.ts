// ============================================================
// Cloudinary — Subida de imagenes con compresion en navegador
// ============================================================
import imageCompression from "browser-image-compression";

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

if (!CLOUD_NAME || !UPLOAD_PRESET) {
  console.warn("Cloudinary no configurado.");
}

export interface OpcionesCompresion {
  maxSizeMB?: number;
  maxWidthOrHeight?: number;
  useWebWorker?: boolean;
}

// Configuracion mas conservadora para evitar "out of memory" en celulares
const COMPRESION_DEFAULT: OpcionesCompresion = {
  maxSizeMB: 0.5,          // 500 KB maximo (antes era 1 MB)
  maxWidthOrHeight: 1280,  // 1280 px maximo (antes era 1920)
  useWebWorker: false,     // DESACTIVADO: en celulares viejos causa crash
};

export async function comprimirImagen(
  archivo: File,
  opciones?: OpcionesCompresion
): Promise<File> {
  const opts = { ...COMPRESION_DEFAULT, ...opciones };
  try {
    const comprimido = await imageCompression(archivo, opts);
    return comprimido;
  } catch (e) {
    console.warn("Error comprimiendo, subiendo original:", e);
    return archivo;
  }
}

export interface ResultadoSubida {
  url: string;
  publicId: string;
  width: number;
  height: number;
  bytes: number;
  formato: string;
}

export async function subirImagen(
  archivo: File,
  carpeta = "montacargas",
  onProgreso?: (pct: number) => void
): Promise<ResultadoSubida> {
  if (!CLOUD_NAME || !UPLOAD_PRESET) {
    throw new Error("Cloudinary no esta configurado");
  }

  const comprimido = await comprimirImagen(archivo);

  const formData = new FormData();
  formData.append("file", comprimido);
  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("folder", carpeta);

  const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.timeout = 60000; // 60 segundos

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgreso) {
        onProgreso(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          resolve({
            url: data.secure_url,
            publicId: data.public_id,
            width: data.width,
            height: data.height,
            bytes: data.bytes,
            formato: data.format,
          });
        } catch {
          reject(new Error("Respuesta invalida de Cloudinary"));
        }
      } else {
        reject(new Error(`Error subiendo (${xhr.status}): ${xhr.statusText}`));
      }
    };

    xhr.onerror = () => reject(new Error("Error de red al subir"));
    xhr.ontimeout = () => reject(new Error("Timeout subiendo foto"));
    xhr.send(formData);
  });
}

export function urlOptimizada(
  urlOriginal: string,
  ancho = 800,
  alto = 600
): string {
  if (!urlOriginal.includes("res.cloudinary.com")) return urlOriginal;
  if (!urlOriginal.includes("/upload/")) return urlOriginal;
  const transform = `w_${ancho},h_${alto},c_limit,q_auto,f_auto`;
  return urlOriginal.replace("/upload/", `/upload/${transform}/`);
}
