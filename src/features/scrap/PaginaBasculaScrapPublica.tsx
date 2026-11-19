import { useState, useEffect, useMemo } from "react";
import { CalendarClock, Truck, RefreshCw } from "lucide-react";
import type { PlanDiarioItem } from "./types";
import { listarPlanDiario } from "./services/scrapService";

function hoyISO(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
}

export function PaginaBasculaScrapPublica() {
  const [planesRecientes, setPlanesRecientes] = useState<PlanDiarioItem[]>([]);
  const [cargandoDatos, setCargandoDatos] = useState(false);
  const [fechaDashboard, setFechaDashboard] = useState<string>(hoyISO());

  const cargarPlan = async () => {
    setCargandoDatos(true);
    try {
      const data = await listarPlanDiario(fechaDashboard, fechaDashboard);
      setPlanesRecientes(data);
    } catch {
      // silencioso
    } finally {
      setCargandoDatos(false);
    }
  };

  useEffect(() => {
    void cargarPlan();
  }, [fechaDashboard]);

  const totalUnidades = useMemo(
    () =>
      planesRecientes
        .filter((p) => p.estado !== "CANCELADO")
        .reduce((acc, p) => acc + (Number(p.cantidad_unidades) || 1), 0),
    [planesRecientes]
  );

  return (
    <div className="min-h-screen bg-slate-100 py-5 px-3 sm:px-6 pb-16">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* ENCABEZADO */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl shrink-0">
              <CalendarClock className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold">Plan Diario de Retiros — Scrap FlexFilm</h1>
              <p className="text-xs text-slate-300">
                Consulta en tiempo real de unidades programadas y estatus de cumplimiento.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void cargarPlan()}
            disabled={cargandoDatos}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 rounded-xl border border-slate-700 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cargandoDatos ? "animate-spin" : ""}`} />
            Actualizar
          </button>
        </div>

        {/* DETALLE DEL PLAN PARA LA FECHA SELECCIONADA */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Truck className="w-4 h-4 text-amber-600" />
              <h2 className="text-sm font-bold text-slate-800">Detalle del Plan para {fechaDashboard}</h2>
              <span className="text-xs font-bold text-slate-500">
                ({totalUnidades} unidad(es) en {planesRecientes.length} partida(s))
              </span>
            </div>
            <input
              type="date"
              value={fechaDashboard}
              onChange={(e) => setFechaDashboard(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-bold bg-white"
            />
          </div>

          {cargandoDatos ? (
            <div className="p-8 text-center text-slate-400 text-sm">Cargando avance del plan...</div>
          ) : planesRecientes.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              No hay unidades programadas para {fechaDashboard}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {planesRecientes.map((p) => (
                <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 bg-slate-900 text-white text-xs font-extrabold rounded">
                        {p.cantidad_unidades || 1} × {p.tipo_unidad || "UNIDAD"}
                      </span>
                      <span className="font-bold text-sm text-slate-900">{p.material_descripcion}</span>
                      {p.hora_objetivo && (
                        <span className="text-xs font-mono text-slate-500">⏰ {p.hora_objetivo}</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Proveedor: <b>{p.consignatario_nombre}</b>
                      {p.linea_transporte ? ` · Línea: ${p.linea_transporte}` : ""}
                      {p.observaciones ? ` · ${p.observaciones}` : ""}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {p.estado === "CUMPLIDO" && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">
                        ✅ Cumplido {p.remision_no_cumplida ? `(${p.remision_no_cumplida})` : ""}
                      </span>
                    )}
                    {p.estado === "PARCIAL" && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-800">
                        ⚠️ Cumplimiento Parcial
                      </span>
                    )}
                    {p.estado === "PROGRAMADO" && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-blue-100 text-blue-800">
                        ⏳ Pendiente de Retiro
                      </span>
                    )}
                    {p.estado === "CANCELADO" && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-red-100 text-red-800">
                        ❌ No Cumplido / Cancelado
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}