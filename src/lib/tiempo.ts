// ============================================================
// Utilidades de tiempo
// ============================================================

export function formatDuracion(ms: number): string {
  if (!ms || ms < 0) ms = 0;
  const totalSeg = Math.floor(ms / 1000);
  const h = Math.floor(totalSeg / 3600);
  const m = Math.floor((totalSeg % 3600) / 60);
  const s = totalSeg % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return pad(h) + ":" + pad(m) + ":" + pad(s);
}

export function formatHora(ms: number | null): string {
  if (!ms) return "--:--";
  const d = new Date(ms);
  return d.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatFechaHora(ms: number | null): string {
  if (!ms) return "--";
  const d = new Date(ms);
  return d.toLocaleString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatFecha(ms: number | null): string {
  if (!ms) return "--";
  const d = new Date(ms);
  return d.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function fechaClave(ms: number = Date.now()): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}

export function minutosDesde(ms: number | null): number {
  if (!ms) return 0;
  return Math.floor((Date.now() - ms) / 60000);
}

export function minutosRestantes(msFin: number | null): number {
  if (!msFin) return 0;
  return Math.max(0, Math.floor((msFin - Date.now()) / 60000));
}

/**
 * Formato inteligente de fecha:
 *  - Hoy 12:02
 *  - Ayer 18:45
 *  - Antier 09:15
 *  - 22/09 10:30 (si es mas antiguo)
 */
export function formatFechaInteligente(ms: number | null): string {
  if (!ms) return "--";

  const d = new Date(ms);
  const hora = d.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const hoy = new Date();
  const hoyClave = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();

  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  const ayerClave = new Date(ayer.getFullYear(), ayer.getMonth(), ayer.getDate()).getTime();

  const antier = new Date(hoy);
  antier.setDate(hoy.getDate() - 2);
  const antierClave = new Date(antier.getFullYear(), antier.getMonth(), antier.getDate()).getTime();

  const fecha = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

  if (fecha === hoyClave) return "Hoy " + hora;
  if (fecha === ayerClave) return "Ayer " + hora;
  if (fecha === antierClave) return "Antier " + hora;

  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return dd + "/" + mm + " " + hora;
}
