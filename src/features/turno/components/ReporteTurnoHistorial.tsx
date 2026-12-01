import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  obtenerReporteCompletoTurno,
  type ReporteCompletoTurno,
} from "../utils/resumenTurnoService";
import type { TipoTurno } from "../utils/turnoSupabaseService";

type SeccionModal =
  | "vales_atendidos"
  | "vales_manuales"
  | "inventario"
  | "entradas"
  | "pendientes"
  | null;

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
  const [seccionActiva, setSeccionActiva] = useState<SeccionModal>(null);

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
      ? `PEN enviados: ${reporte.pendientesEnviados.foliosGinPendientes.slice(0, 6).join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <div className="border border-slate-200/90 bg-slate-50/60 rounded-xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold uppercase tracking-wider text-slate-500">
            Reporte del Turno (clic en cada dato para ver detalle)
          </span>
          <span className="font-semibold text-slate-500">
            Rango: {reporte.rangoLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSeccionActiva("vales_atendidos")}
            className="text-left bg-white border border-slate-200/80 hover:border-emerald-400 rounded-lg p-2 transition"
          >
            <div className="text-[10px] font-semibold text-slate-400 uppercase">
              Vales Atendidos
            </div>
            <div className="text-sm font-bold text-emerald-700 mt-0.5">
              {reporte.valesAtendidos.cantidad}
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {reporte.valesAtendidos.foliosAtendidos.slice(0, 4).join(", ") || "Ver detalle"}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSeccionActiva("vales_manuales")}
            className="text-left bg-white border border-slate-200/80 hover:border-blue-400 rounded-lg p-2 transition"
          >
            <div className="text-[10px] font-semibold text-slate-400 uppercase">
              Vales Manuales
            </div>
            <div className="text-sm font-bold text-blue-700 mt-0.5">
              {reporte.valesManuales.cantidad}
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {reporte.valesManuales.folios.slice(0, 4).join(", ") || "Ver detalle"}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSeccionActiva("inventario")}
            className="text-left bg-white border border-slate-200/80 hover:border-indigo-400 rounded-lg p-2 transition"
          >
            <div className="text-[10px] font-semibold text-slate-400 uppercase">
              Avance Inventario
            </div>
            <div className="text-sm font-bold text-indigo-700 mt-0.5">
              {reporte.avanceInventario.movimientos} mov.
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              Cant: {reporte.avanceInventario.cantidadTotal}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSeccionActiva("entradas")}
            className="text-left bg-white border border-slate-200/80 hover:border-teal-400 rounded-lg p-2 transition"
          >
            <div className="text-[10px] font-semibold text-slate-400 uppercase">
              Entradas
            </div>
            <div className="text-sm font-bold text-teal-700 mt-0.5">
              {reporte.entradasRegistradas.registros} reg.
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              Cant: {reporte.entradasRegistradas.cantidadTotal}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSeccionActiva("pendientes")}
            className="text-left bg-white border border-slate-200/80 hover:border-amber-400 rounded-lg p-2 transition col-span-2 sm:col-span-1"
          >
            <div className="text-[10px] font-semibold text-slate-400 uppercase">
              Pendientes / Resueltos
            </div>
            <div className="text-sm font-bold text-amber-700 mt-0.5">
              {reporte.pendientesResueltos.cantidad} resueltos · {reporte.pendientesEnviados.totalFoliosGin} PEN
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {reporte.pendientesResueltos.folios.slice(0, 3).join(", ") || "Ver detalle"}
            </div>
          </button>
        </div>

        <div className="text-[11px] text-slate-600 bg-white border border-slate-200/70 rounded-lg px-2.5 py-1.5 space-y-1">
          <div>
            <span className="font-semibold text-emerald-700">Pendientes resueltos en el turno: </span>
            {reporte.pendientesResueltos.items.length > 0
              ? reporte.pendientesResueltos.items
                  .map((p) => `${p.pen}${p.gins ? ` (GIN: ${p.gins})` : ""}`)
                  .join(", ")
              : "Ninguno"}
          </div>
          {pendientesEnviadosTexto && (
            <div className="break-words">
              <span className="font-semibold text-slate-700">Pendientes enviados: </span>
              {pendientesEnviadosTexto}
            </div>
          )}
        </div>
      </div>

      {seccionActiva && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  {seccionActiva === "vales_atendidos" &&
                    `Detalle Vales Atendidos (${reporte.valesAtendidos.cantidad})`}
                  {seccionActiva === "vales_manuales" &&
                    `Detalle Vales Manuales (${reporte.valesManuales.cantidad})`}
                  {seccionActiva === "inventario" &&
                    `Detalle Avance Inventario (${reporte.avanceInventario.movimientos} mov.)`}
                  {seccionActiva === "entradas" &&
                    `Detalle Entradas Registradas (${reporte.entradasRegistradas.registros} reg.)`}
                  {seccionActiva === "pendientes" &&
                    `Detalle Pendientes Resueltos (${reporte.pendientesResueltos.cantidad}) y Pendientes (${reporte.pendientesEnviados.totalFoliosGin})`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Turno {turno.toUpperCase()} · Rango {reporte.rangoLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSeccionActiva(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2 text-xs">
              {seccionActiva === "vales_atendidos" &&
                (reporte.valesAtendidos.items.length === 0 ? (
                  <p className="text-slate-400">Sin vales atendidos en este rango de turno.</p>
                ) : (
                  reporte.valesAtendidos.items.map((item) => (
                    <div
                      key={item.id}
                      className="border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-slate-800">#{item.numero_vale}</span>{" "}
                        <span className="text-slate-700">{item.nombre_empleado}</span>{" "}
                        <span className="text-slate-400">
                          · {item.area} / {item.linea}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {item.estado}
                      </span>
                    </div>
                  ))
                ))}

              {seccionActiva === "vales_manuales" &&
                (reporte.valesManuales.items.length === 0 ? (
                  <p className="text-slate-400">Sin vales manuales en este rango de turno.</p>
                ) : (
                  reporte.valesManuales.items.map((item) => (
                    <div
                      key={item.id}
                      className="border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-slate-800">#{item.numero_vale}</span>{" "}
                        <span className="text-slate-700">{item.nombre_empleado}</span>{" "}
                        <span className="text-slate-400">
                          · {item.area} / {item.linea}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                        {item.estado}
                      </span>
                    </div>
                  ))
                ))}

              {seccionActiva === "inventario" &&
                (reporte.avanceInventario.items.length === 0 ? (
                  <p className="text-slate-400">Sin movimientos de inventario en este rango de turno.</p>
                ) : (
                  reporte.avanceInventario.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono font-bold text-indigo-700">{item.codigo}</span>
                        {item.detalle && (
                          <span className="text-slate-600 ml-2">{item.detalle}</span>
                        )}
                      </div>
                      <span className="font-bold text-slate-800">Cant: {item.cantidad}</span>
                    </div>
                  ))
                ))}

              {seccionActiva === "entradas" &&
                (reporte.entradasRegistradas.items.length === 0 ? (
                  <p className="text-slate-400">Sin entradas registradas en este rango de turno.</p>
                ) : (
                  reporte.entradasRegistradas.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-teal-700">{item.code}</span>{" "}
                        <span className="text-slate-700">{item.description}</span>
                        {item.gin && (
                          <span className="text-slate-400 ml-2">· GIN: {item.gin}</span>
                        )}
                      </div>
                      <span className="font-bold text-slate-800 shrink-0">QTY: {item.qty}</span>
                    </div>
                  ))
                ))}

              {seccionActiva === "pendientes" && (
                <div className="space-y-3">
                  <div>
                    <div className="font-bold text-emerald-700 mb-1">
                      Pendientes Resueltos en el Turno ({reporte.pendientesResueltos.cantidad})
                    </div>
                    {reporte.pendientesResueltos.items.length === 0 ? (
                      <p className="text-slate-400">No se cerraron pendientes en este rango.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {reporte.pendientesResueltos.items.map((p) => (
                          <div
                            key={p.pen}
                            className="border border-emerald-200 bg-emerald-50/40 rounded-lg p-2 flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-bold text-slate-800">{p.pen}</span>
                              {p.po && <span className="text-slate-500 ml-2">PO: {p.po}</span>}
                              {p.factura && (
                                <span className="text-slate-500 ml-2">Fac: {p.factura}</span>
                              )}
                            </div>
                            <span className="font-semibold text-emerald-800">
                              {p.gins ? `GIN: ${p.gins}` : "Cerrado"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-bold text-amber-700 mb-1">
                      Pendientes GIN Activos ({reporte.pendientesEnviados.totalFoliosGin})
                    </div>
                    <p className="text-slate-700 break-words">
                      {reporte.pendientesEnviados.foliosGinPendientes.join(", ") || "Ninguno"}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}