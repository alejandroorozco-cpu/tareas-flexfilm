import { useEffect, useState } from "react";
import {
  eliminarCambioTurnoLogico,
  listarHistorialTurnos,
  reintentarEnvioGasTurno,
  type CambioTurnoRegistro,
} from "../utils/turnoSupabaseService";
import { ReporteTurnoHistorial } from "./ReporteTurnoHistorial";

export function HistorialTurnos({ refreshKey = 0 }: { refreshKey?: number }) {
  const [registros, setRegistros] = useState<CambioTurnoRegistro[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reenviandoId, setReenviandoId] = useState<string | null>(null);

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await listarHistorialTurnos(50);
      setRegistros(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, [refreshKey]);

  const handleReintentarGas = async (reg: CambioTurnoRegistro) => {
    setReenviandoId(reg.id);
    try {
      await reintentarEnvioGasTurno(reg);
      await cargar();
    } catch (e) {
      alert("Error al reintentar GAS: " + (e as Error).message);
    } finally {
      setReenviandoId(null);
    }
  };

  const handleEliminar = async (id: string) => {
    if (!window.confirm("¿Archivar este pase de turno del historial?")) return;
    try {
      await eliminarCambioTurnoLogico(id);
      setRegistros((prev) => prev.filter((r) => r.id !== id));
    } catch (e) {
      alert("Error al archivar: " + (e as Error).message);
    }
  };

  if (cargando) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-400">
        Cargando historial desde Supabase…
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 flex items-center justify-between">
        <span>Error: {error}</span>
        <button
          type="button"
          onClick={() => void cargar()}
          className="px-3 py-1 bg-white border border-red-300 rounded-lg font-bold text-xs"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (registros.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-400">
        Aún no hay pases de turno registrados en Supabase.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-500">
          Últimos {registros.length} registros
        </span>
        <button
          type="button"
          onClick={() => void cargar()}
          className="px-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-50"
        >
          🔄 Actualizar
        </button>
      </div>

      {registros.map((r) => (
        <div
          key={r.id}
          className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-blue-50 text-blue-700">
                {r.turno}
              </span>
              <span className="text-xs text-slate-500 font-semibold">
                {new Date(r.created_at).toLocaleString("es-MX")}
              </span>
              {r.sincronizado_gas ? (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-green-50 text-green-700">
                  ✅ Sheets/Telegram OK
                </span>
              ) : (
                <button
                  type="button"
                  disabled={reenviandoId === r.id}
                  onClick={() => void handleReintentarGas(r)}
                  className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-300 hover:bg-amber-100"
                >
                  {reenviandoId === r.id ? "Reenviando…" : "⚠️ Reintentar envío GAS"}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleEliminar(r.id)}
              title="Archivar registro"
              className="text-xs text-slate-400 hover:text-red-600 font-semibold"
            >
              🗑️ Archivar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg">
            <div>
              <span className="text-slate-400 block">Saliente</span>
              <span className="font-bold text-slate-700">{r.responsable_saliente}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Entrante</span>
              <span className="font-bold text-slate-700">{r.responsable_entrante}</span>
            </div>
            <div>
              <span className="text-slate-400 block">GINs Realizados</span>
              <span className="font-bold text-blue-700">{r.gins_realizados}</span>
            </div>
          </div>

          <ReporteTurnoHistorial
            turno={r.turno}
            fechaReferencia={r.created_at}
            ginsPendientesPase={r.gins_pendientes}
            tareasPendientesPase={r.tareas_pendientes}
          />

          {(r.gins_pendientes || r.incidencias || r.tareas_pendientes || r.comentarios) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {r.gins_pendientes && (
                <div>
                  <span className="font-semibold text-slate-500">GINs Pendientes: </span>
                  <span className="text-slate-700">{r.gins_pendientes}</span>
                </div>
              )}
              {r.incidencias && (
                <div>
                  <span className="font-semibold text-slate-500">Incidencias: </span>
                  <span className="text-slate-700">{r.incidencias}</span>
                </div>
              )}
              {r.tareas_pendientes && (
                <div>
                  <span className="font-semibold text-slate-500">Tareas: </span>
                  <span className="text-slate-700">{r.tareas_pendientes}</span>
                </div>
              )}
              {r.comentarios && (
                <div>
                  <span className="font-semibold text-slate-500">Comentarios: </span>
                  <span className="text-slate-700">{r.comentarios}</span>
                </div>
              )}
            </div>
          )}

          {(r.foto_rampa_url || r.foto_inspect_url || r.foto_paqueteria_url) && (
            <div className="flex gap-2 pt-1 flex-wrap">
              {r.foto_rampa_url && (
                <a
                  href={r.foto_rampa_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg hover:bg-blue-100"
                >
                  📸 Ver Rampa
                </a>
              )}
              {r.foto_inspect_url && (
                <a
                  href={r.foto_inspect_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg hover:bg-blue-100"
                >
                  🔍 Ver Inspect
                </a>
              )}
              {r.foto_paqueteria_url && (
                <a
                  href={r.foto_paqueteria_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg hover:bg-blue-100"
                >
                  📦 Ver Paquetería
                </a>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}