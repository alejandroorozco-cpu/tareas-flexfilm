// ============================================================
// Envío de PO por email al proveedor ganador
// ============================================================

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxQYLVdvRiDvBlPk9eS9qKtyDVaRwQzlsK1imKr60jcYDA73NlpsDb0I6-0hoffgFe0gg/exec";

export interface DatosEnvioPo {
  poNumero: string;
  rfqNo: string;
  proveedorEmail: string;
  proveedorNombre: string;
  descripcionServicio?: string;
  poPdfBlob: Blob;
  cotizacionPdfBlob?: Blob | null;
  ccLista?: string;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] || result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Descarga un PDF desde una URL pública (Cloudinary) y lo convierte a Blob.
 */
async function fetchPdfBlob(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.blob();
  } catch (e) {
    console.error("Error descargando PDF:", e);
    return null;
  }
}

export async function enviarPoPorEmail(
  datos: DatosEnvioPo
): Promise<{ ok: boolean; mensaje: string }> {
  const poPdfBase64 = await blobToBase64(datos.poPdfBlob);
  let cotizacionPdfBase64: string | null = null;

  if (datos.cotizacionPdfBlob) {
    cotizacionPdfBase64 = await blobToBase64(datos.cotizacionPdfBlob);
  }

  const payload = {
    accion: "enviarPo",
    po: {
      po_numero: datos.poNumero,
      rfq_no: datos.rfqNo,
      proveedor_email: datos.proveedorEmail,
      proveedor_nombre: datos.proveedorNombre,
      descripcion_servicio: datos.descripcionServicio || "",
      po_pdf_base64: poPdfBase64,
      cotizacion_pdf_base64: cotizacionPdfBase64,
      cc_lista: datos.ccLista || "",
    },
  };

  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      mode: "cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    return {
      ok: result.ok === true,
      mensaje: result.mensaje || "Sin mensaje del servidor",
    };
  } catch (e: any) {
    console.error("Error llamando Apps Script:", e);
    return { ok: false, mensaje: e.message || "Error de red" };
  }
}

/**
 * Descarga un PDF desde una URL (Cloudinary) y devuelve Blob.
 */
export async function descargarPdfComoBlob(url: string): Promise<Blob | null> {
  return fetchPdfBlob(url);
}