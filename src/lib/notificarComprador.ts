// ============================================================
// Notificación al comprador cuando un proveedor responde
// ============================================================

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxQYLVdvRiDvBlPk9eS9qKtyDVaRwQzlsK1imKr60jcYDA73NlpsDb0I6-0hoffgFe0gg/exec";

export interface DatosNotificacion {
  prsTexto?: string;
  compradorEmail: string;
  compradorNombre: string;
  rfqNo: string;
  proveedorNombre: string;
  totalItems: number;
  total: number;
  moneda: string;
}

export async function notificarComprador(
  datos: DatosNotificacion
): Promise<{ ok: boolean; mensaje: string }> {
  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      mode: "cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        accion: "notificarComprador",
        notificacion: {
          comprador_email: datos.compradorEmail,
          comprador_nombre: datos.compradorNombre,
          prs_texto: datos.prsTexto || '',
          rfq_no: datos.rfqNo,
          proveedor_nombre: datos.proveedorNombre,
          total_items: datos.totalItems,
          total: datos.total.toFixed(2),
          moneda: datos.moneda,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const result = await response.json();
    return { ok: result.ok === true, mensaje: result.mensaje || "" };
  } catch (e: any) {
    console.error("Error notificando comprador:", e);
    return { ok: false, mensaje: e.message };
  }
}