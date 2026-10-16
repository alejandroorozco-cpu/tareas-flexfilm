// ============================================================
// Exportar solicitudes de Tiempo Extra a Excel
// 1 fila por bloque (si una solicitud tiene varios bloques)
// ============================================================
import * as XLSX from "xlsx";
import type { SolicitudTiempoExtra } from "./tiempoExtra";
import { formatearFecha } from "./tiempoExtra";

interface DatosExportacion {
  solicitudes: SolicitudTiempoExtra[];
  titulo?: string;
}

/**
 * Exporta las solicitudes de tiempo extra a un archivo .xlsx.
 * Cada bloque de cada solicitud se convierte en una fila.
 */
export function exportarTiempoExtraExcel({
  solicitudes,
  titulo = "Tiempo_Extra",
}: DatosExportacion) {
  // Aplanar: 1 fila por bloque
  const filas: any[] = [];

  solicitudes.forEach((s) => {
    s.bloques.forEach((b, idx) => {
      filas.push({
        "Folio": s.folio,
        "Bloque": s.bloques.length > 1 ? `${idx + 1}/${s.bloques.length}` : "",
        "Fecha aplicacion": formatearFecha(b.fechaAplicacion),
        "Hora inicio": b.horaInicio,
        "Hora fin": b.horaFin,
        "Total horas": b.totalHoras,
        "Tipo dia": b.tipoDia,
        "Motivo": b.motivo,
        "Descripcion": b.descripcion || "",
        "Pudo planearse": b.pudoPlanearse ? "Si" : "No",
        "Explicacion": b.explicacion || "",
        "Empleado": s.nombreCompleto,
        "No. Empleado": s.noEmpleado,
        "Departamento": s.departamento,
        "Turno": s.turno,
        "Puesto": s.puesto,
        "Categoria": s.categoria,
        "Creado por": s.creadaPorNombre,
        "Fecha creacion": formatearFechaCorta(s.creadaEn),
      });
    });
  });

  // Crear hoja
  const ws = XLSX.utils.json_to_sheet(filas);

  // Anchos de columna
  ws["!cols"] = [
    { wch: 12 }, // Folio
    { wch: 8 },  // Bloque
    { wch: 16 }, // Fecha aplicacion
    { wch: 10 }, // Hora inicio
    { wch: 10 }, // Hora fin
    { wch: 10 }, // Total horas
    { wch: 12 }, // Tipo dia
    { wch: 14 }, // Motivo
    { wch: 40 }, // Descripcion
    { wch: 14 }, // Pudo planearse
    { wch: 30 }, // Explicacion
    { wch: 28 }, // Empleado
    { wch: 12 }, // No. Empleado
    { wch: 14 }, // Departamento
    { wch: 12 }, // Turno
    { wch: 16 }, // Puesto
    { wch: 16 }, // Categoria
    { wch: 25 }, // Creado por
    { wch: 14 }, // Fecha creacion
  ];

  // Libro
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Tiempo Extra");

  // Nombre del archivo
  const ahora = new Date();
  const fechaStr = ahora
    .toISOString()
    .slice(0, 16)
    .replace("T", "_")
    .replace(":", "-");

  const nombreArchivo = `${titulo}_${fechaStr}.xlsx`;

  XLSX.writeFile(wb, nombreArchivo);

  return { filas: filas.length, nombreArchivo };
}

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------
function formatearFechaCorta(ms: number): string {
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = d.getFullYear();
  return `${dd}/${mm}/${yy}`;
}