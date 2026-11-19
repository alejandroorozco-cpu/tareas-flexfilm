import { useState } from "react";
import { CambioTurno } from "./components/CambioTurno";
import { HistorialTurnos } from "./components/HistorialTurnos";

export function PaginaTurno() {
  const [tab, setTab] = useState<"registro" | "historial">("registro");
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="max-w-5xl mx-auto p-4 pb-16 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-slate-800">Cambio de Turno</h1>
          <div className="flex gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setTab("registro")}
              className={
                "px-3.5 py-1.5 rounded-lg text-xs font-bold transition " +
                (tab === "registro"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-50")
              }
            >
              📝 Nuevo Pase
            </button>
            <button
              type="button"
              onClick={() => setTab("historial")}
              className={
                "px-3.5 py-1.5 rounded-lg text-xs font-bold transition " +
                (tab === "historial"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-50")
              }
            >
              📚 Historial
            </button>
          </div>
        </div>

        {tab === "registro" ? (
          <CambioTurno onGuardadoExitoso={() => setRefreshKey((k) => k + 1)} />
        ) : (
          <HistorialTurnos refreshKey={refreshKey} />
        )}
      </div>
    </div>
  );
}