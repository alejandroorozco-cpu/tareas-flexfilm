import { useEffect, useState, useCallback } from "react";
import { RefreshCw, ClipboardList, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TipoTurno } from "../utils/turnoSupabaseService";
import {
  obtenerResumenValesBitacoraTurno,
  type ResumenValesBitacoraTurno,
} from "../utils/resumenTurnoService";

interface Props {
  turno: TipoTurno | "";
}

export function ValesYBitacoraTurno({ turno }: Props) {
  const [resumen, setResumen] = useState<ResumenValesBitacoraTurno | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!turno) {
      setResumen(null);
      setError(null);
      return;
    }
    setCargando(true);
    setError(null);
    try {
      const data = await obtenerResumenValesBitacoraTurno(turno);
      setResumen(data);
    } catch (e) {
      setError((e as Error).message || "No se pudo cargar vales y bitácora del turno");
    } finally {
      setCargando(false);
    }
  }, [turno]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Vales y Bitácora del Turno
          </div>
          {resumen && (
            <div className="text-xs text-slate-500 mt-0.5">
              Horario: <span className="font-semibold text-slate-700">{resumen.rangoLabel}</span>
            </div>
          )}
        </div>

        {turno && (
          <button
            type="button"
            onClick={() => void cargar()}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", cargando && "animate-spin")} />
            Actualizar
          </button>
        )}
      </div>

      {!turno && (
        <div className="text-xs text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
          Selecciona un Turno Saliente para consultar los vales y la bitácora del turno.
        </div>
      )}

      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
          {error}
        </div>
      )}

      {turno && resumen && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="border border-slate-200 rounded-xl p-3 space-y-2.5 bg-slate-50/40">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <ClipboardList className="w-4 h-4 text-blue-600" />
                Vales Manuales ({resumen.vales.total})
              </span>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  Abiertos: {resumen.vales.abiertos}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Cerrados: {resumen.vales.cerrados}
                </span>
              </div>
            </div>

            {resumen.vales.items.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">
                Sin vales registrados en este rango de turno.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {resumen.vales.items.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-bold text-slate-800">#{v.numero_vale}</span>{" "}
                      <span className="text-slate-700">{v.nombre_empleado}</span>{" "}
                      <span className="text-slate-400">· {v.area} / {v.linea}</span>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold",
                        v.estado === "Cerrado"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      )}
                    >
                      {v.estado}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-slate-200 rounded-xl p-3 space-y-2.5 bg-slate-50/40">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <BookOpen className="w-4 h-4 text-indigo-600" />
                Bitácora de Vales ({resumen.bitacora.total})
              </span>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  Pendientes: {resumen.bitacora.pendientes}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Atendidos: {resumen.bitacora.atendidos}
                </span>
              </div>
            </div>

            {resumen.bitacora.items.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">
                Sin movimientos en bitácora en este rango de turno.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {resumen.bitacora.items.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-bold text-slate-800">#{b.numero_vale}</span>{" "}
                      <span className="text-slate-700">{b.nombre_empleado}</span>{" "}
                      <span className="text-slate-400">· {b.area} / {b.linea}</span>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold",
                        b.estado === "Atendido"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      )}
                    >
                      {b.estado}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}