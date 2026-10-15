// ============================================================
// Exportar a Excel con SheetJS
// ============================================================
import * as XLSX from "xlsx";
import type { Tarea, Usuario } from "@/types";
import { formatFechaHora, formatDuracion } from "./tiempo";

interface DatosExportacion {
  tareas: Tarea[];
  usuarios: Record<string, Usuario>;
  tipo: "activas" | "historico";
  titulo?: string;
}

/**
 * Exporta tareas a un archivo Excel (.xlsx).
 */
export function exportarTareasExcel({
  tareas,
  usuarios,
  tipo,
  titulo,
}: DatosExportacion) {
  // Preparar datos para el Excel
  const filas = tareas.map((t) => {
    const operador = usuarios[t.asignadoA];
    const asignador = usuarios[t.asignadoPor];
    const finalizador = t.finalizadaPor ? usuarios[t.finalizadaPor] : null;

    return {
      "Numero": t.numero,
      "Titulo": t.titulo,
      "Descripcion": t.descripcion || "",
      "Tipo": t.tipo === "supervisor" ? "Supervisor" : "Montacargas",
      "Estatus": t.estatus,
      "Montacargas": t.montacargas || "N/A",
      "Operador": operador?.nombre ?? "—",
      "Operador No. Emp": operador?.noEmpleado ?? "—",
      "Asignado por": asignador?.nombre ?? "—",
      "Asignado por No. Emp": asignador?.noEmpleado ?? "—",
      "Autoasignada": t.autoasignada ? "Sí" : "No",
      "Creada": formatFechaHora(t.creadaEn),
      "Iniciada": t.iniciadaEn ? formatFechaHora(t.iniciadaEn) : "—",
      "Finalizada": t.finalizadaEn ? formatFechaHora(t.finalizadaEn) : "—",
      "Finalizada por": finalizador?.nombre ?? "—",
      "Duracion": formatDuracion(t.tiempoAcumuladoMs),
      "Foto inicio": t.fotoInicio ? "Sí" : t.motivoSinFotoInicio ? "No (con motivo)" : "No",
      "Fotos fin": t.fotosFin?.length || 0,
      "Fotos referencia": t.fotosReferencia?.length || 0,
      "Motivo cancelacion": t.motivoCancelacion ?? "",
    };
  });

  // Crear libro de trabajo
  const ws = XLSX.utils.json_to_sheet(filas);

  // Ajustar ancho de columnas
  const anchos = [
    { wch: 12 }, // Numero
    { wch: 30 }, // Titulo
    { wch: 40 }, // Descripcion
    { wch: 15 }, // Tipo
    { wch: 15 }, // Estatus
    { wch: 12 }, // Montacargas
    { wch: 25 }, // Operador
    { wch: 12 }, // Operador No. Emp
    { wch: 25 }, // Asignado por
    { wch: 12 }, // Asignado por No. Emp
    { wch: 12 }, // Autoasignada
    { wch: 18 }, // Creada
    { wch: 18 }, // Iniciada
    { wch: 18 }, // Finalizada
    { wch: 25 }, // Finalizada por
    { wch: 12 }, // Duracion
    { wch: 12 }, // Foto inicio
    { wch: 10 }, // Fotos fin
    { wch: 12 }, // Fotos referencia
    { wch: 30 }, // Motivo cancelacion
  ];
  ws["!cols"] = anchos;

  // Crear libro y hoja
  const wb = XLSX.utils.book_new();
  const nombreHoja = tipo === "activas" ? "Tareas Activas" : "Historial";
  XLSX.utils.book_append_sheet(wb, ws, nombreHoja);

  // Nombre del archivo con fecha
  const ahora = new Date();
  const fechaStr = ahora
    .toISOString()
    .slice(0, 16)
    .replace("T", "_")
    .replace(":", "-");

  const nombreArchivo =
    (titulo || "Tareas") + "_" + fechaStr + ".xlsx";

  // Descargar
  XLSX.writeFile(wb, nombreArchivo);

  return { filas: filas.length, nombreArchivo };
}
