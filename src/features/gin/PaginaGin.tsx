import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { PendientesGin } from "./components/PendientesGin";
import { MisPendientesGin } from "./components/MisPendientesGin";
import { DashboardGin } from "./components/DashboardGin";

export function PaginaGin() {
  const { usuario } = useAuthStore();
  const esComprador = usuario?.rol === "comprador";
  const [tab, setTab] = useState<"bandeja" | "nuevo" | "dashboard">(esComprador ? "bandeja" : "nuevo");

  useEffect(() => {
    if (usuario?.rol === "comprador") {
      setTab("bandeja");
    }
  }, [usuario?.rol]);

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-slate-800">Gestión de Pendientes GIN</h1>

          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            <button
              onClick={() => setTab("bandeja")}
              className={
                "px-3.5 py-1.5 rounded-md transition " +
                (tab === "bandeja"
                  ? "bg-white text-violet-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900")
              }
            >
              {esComprador ? "Mis Pendientes" : "Bandeja de Pendientes"}
            </button>
            <button
              onClick={() => setTab("dashboard")}
              className={
                "px-3.5 py-1.5 rounded-md transition " +
                (tab === "dashboard"
                  ? "bg-white text-violet-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900")
              }
            >
              📊 Dashboard
            </button>
            <button
              onClick={() => setTab("nuevo")}
              className={
                "px-3.5 py-1.5 rounded-md transition " +
                (tab === "nuevo"
                  ? "bg-white text-violet-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900")
              }
            >
              + Nuevo Pendiente
            </button>
          </div>
        </div>
      </div>

      {tab === "bandeja" ? (
        <MisPendientesGin />
      ) : tab === "dashboard" ? (
        <DashboardGin />
      ) : (
        <PendientesGin onRegistrado={() => setTab("bandeja")} />
      )}
    </div>
  );
}