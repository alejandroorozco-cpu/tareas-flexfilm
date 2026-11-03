// ============================================================
// EnvÃ­o de RFQ por email (llama a Apps Script)
// ============================================================

import { supabase } from "./supabase";

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxQYLVdvRiDvBlPk9eS9qKtyDVaRwQzlsK1imKr60jcYDA73NlpsDb0I6-0hoffgFe0gg/exec";

export interface DatosEnvioRfq {
  instrucciones?: string;
  compradorEmail?: string;
  prsTexto?: string;
  rfqNo: string;
  proveedorEmail: string;
  proveedorNombre: string;
  compradorNombre: string;
  totalItems: number;
  pdfBlob: Blob;
  linkCotizar: string;
}

/**
 * Convierte un Blob a base64 (sin prefijo).
 */
async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1] || result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * EnvÃ­a el RFQ por email a travÃ©s del Apps Script.
 */
export async function enviarRfqPorEmail(
  datos: DatosEnvioRfq
): Promise<{ ok: boolean; mensaje: string }> {
  const pdfBase64 = await blobToBase64(datos.pdfBlob);

  // Obtener CCs del proveedor
  const { data: ccs } = await supabase
    .from("proveedores_cc")
    .select("cc_email")
    .eq("proveedor_email", datos.proveedorEmail);

  const ccString = (ccs || []).map((c: any) => c.cc_email).join(",");

  const payload = {
    accion: "enviarRfq",
    rfq: {
      rfq_no: datos.rfqNo,
      proveedor_email: datos.proveedorEmail,
      proveedor_nombre: datos.proveedorNombre,
      comprador_nombre: datos.compradorNombre,
      comprador_email: datos.compradorEmail || '',
      cc_proveedor: ccString,
      prs_texto: datos.prsTexto || '',
      total_items: datos.totalItems,
      pdf_base64: pdfBase64,
      link_cotizar: datos.linkCotizar,
      instrucciones: datos.instrucciones || "", // 🔥 FALTABA ESTA LÍNEA
    },
  };

  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      mode: "cors",
      headers: {
        "Content-Type": "text/plain",
      },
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
    // Si CORS falla, intentar con no-cors como fallback
    return {
      ok: false,
      mensaje: e.message || "Error de red",
    };
  }
}



