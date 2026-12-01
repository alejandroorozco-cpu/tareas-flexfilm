import { useEffect, useState } from "react";
import {
  obtenerReporteCompletoTurno,
  type ReporteCompletoTurno,
} from "../utils/resumenTurnoService";
import type { TipoTurno } from "../utils/turnoSupabaseService";

interface ReporteTurnoHistorialProps {
  turno: TipoTurno;
  fechaReferencia: string;
  ginsPendientesPase?: string;
  tareasPendientesPase?: string;
}

export function ReporteTurnoHistorial({
  turno,
  fechaReferencia,
  ginsPendientesPase = "",
  tareasPendientesPase = "",
}: ReporteTurnoHistorialProps) {
  const [reporte, setReporte] = useState<ReporteCompletoTurno | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      setCargando(true);
      try {
        const refDate = fechaReferencia ? new Date(fechaReferencia) : new Date();
        const data = await obtenerReporteCompletoTurno(turno, refDate);
        if (activo) setReporte(data);
      } catch {
        if (activo) setReporte(null);
      } finally {
        if (activo) setCargando(false);
      }
    };
    void cargar();
    return () => {
      activo = false;
    };
  }, [turno, fechaReferencia]);

  if (cargando) {
    return (
      <div className="text-[11px] text-slate-400 bg-slate-50/70 border border-slate-200/70 rounded-lg px-3 py-2">
        Cargando reporte operativo del turno…
      </div>
    );
  }

  if (!reporte) {
    return null;
  }

  const pendientesEnviadosTexto = [
    ginsPendientesPase.trim() ? `GINs: ${ginsPendientesPase.trim()}` : "",
    tareasPendientesPase.trim() ? `Tareas: ${tareasPendientesPase.trim()}` : "",
    reporte.pendientesEnviados.foliosGinPendientes.length > 0
      ? `PEN activos: ${reporte.pendientesEnviados.foliosGinPendientes.slice(0, 6).join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="border border-slate-200/90 bg-slate-50/60 rounded-xl p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold uppercase tracking-wider text-slate-500">
          Reporte del Turno
        </span>
        <span className="font-semibold text-slate-500">
          Rango: {reporte.rangoLabel}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <div className="bg-white border border-slate-200/80 rounded-lg p-2">
          <div className="text-[10px] font-semibold text-slate-400 uppercase">
            Vales Atendidos
          </div>
          <div className="text-sm font-bold text-emerald-700 mt-0.5">
            {reporte.valesAtendidos.cantidad}
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            {reporte.valesAtendidos.foliosAtendidos.slice(0, 4).join(", ") || "Sin folios"}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-lg p-2">
          <div className="text-[10px] font-semibold text-slate-400 uppercase">
            Vales Manuales
          </div>
          <div className="text-sm font-bold text-blue-700 mt-0.5">
            {reporte.valesManuales.cantidad}
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            {reporte.valesManuales.folios.slice(0, 4).join(", ") || "Sin vales"}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-lg p-2">
          <div className="text-[10px] font-semibold text-slate-400 uppercase">
            Avance Inventario
          </div>
          <div className="text-sm font-bold text-indigo-700 mt-0.5">
            {reporte.avanceInventario.movimientos} mov.
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            Cant: {reporte.avanceInventario.cantidadTotal}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-lg p-2">
          <div className="text-[10px] font-semibold text-slate-400 uppercase">
            Entradas
          </div>
          <div className="text-sm font-bold text-teal-700 mt-0.5">
            {reporte.entradasRegistradas.registros} reg.
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            Cant: {reporte.entradasRegistradas.cantidadTotal}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-lg p-2 col-span-2 sm:col-span-1">
          <div className="text-[10px] font-semibold text-slate-400 uppercase">
            Pendientes
          </div>
          <div className="text-sm font-bold text-amber-700 mt-0.5">
            {reporte.pendientesEnviados.totalFoliosGin} PEN
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            {reporte.pendientesEnviados.foliosGinPendientes.slice(0, 3).join(", ") || "Revisar detalle"}
          </div>
        </div>
      </div>

      {pendientesEnviadosTexto && (
        <div className="text-[11px] text-slate-600 bg-white border border-slate-200/70 rounded-lg px-2.5 py-1.5 break-words">
          <span className="font-semibold text-slate-700">Pendientes enviados: </span>
          {pendientesEnviadosTexto}
        </div>
      )}
    </div>
  );
}