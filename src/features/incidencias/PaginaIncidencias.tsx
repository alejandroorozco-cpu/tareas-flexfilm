import { useState } from "react";
import { useIncidencias } from "@/hooks/useIncidencias";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useTareasActivas } from "@/hooks/useTareasActivas";
import { TarjetaIncidencia } from "./TarjetaIncidencia";
import { ModalCrearIncidencia } from "./ModalCrearIncidencia";
import { actualizarEstatusIncidencia } from "@/lib/firestore";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { Loader2, Plus, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EstatusIncidencia } from "@/types";

const filtros: { key: EstatusIncidencia | "todas"; label: string }[] = [
  { key: "todas", label: "Todas" },
  { key: "abierta", label: "Abiertas" },
  { key: "en_revision", label: "En revision" },
  { key: "resuelta", label: "Resueltas" },
];

export function PaginaIncidencias() {
  const { items, cargando } = useIncidencias();
  const { usuarios } = useUsuarios();
  const { tareas } = useTareasActivas();
  const { usuario } = useAuthStore();
  const [filtro, setFiltro] = useState<EstatusIncidencia | "todas">("todas");
  const [modalAbierto, setModalAbierto] = useState(false);

  if (cargando || !usuario) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  const filtradas =
    filtro === "todas" ? items : items.filter((i) => i.estatus === filtro);

  const puedeCambiar =
    usuario.rol === "admin" || usuario.rol === "supervisor";

  async function handleCambiarEstatus(
    numero: string,
    nuevo: "abierta" | "en_revision" | "resuelta"
  ) {
    try {
      await actualizarEstatusIncidencia(numero, nuevo, usuario!.uid);
      toast.success("Incidencia " + numero + " actualizada");
    } catch (e) {
      console.error(e);
      toast.error("Error al actualizar");
    }
  }

  const contadores = {
    todas: items.length,
    abierta: items.filter((i) => i.estatus === "abierta").length,
    en_revision: items.filter((i) => i.estatus === "en_revision").length,
    resuelta: items.filter((i) => i.estatus === "resuelta").length,
  };

  return (
    <>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
              <AlertTriangle className="w-8 h-8 text-amber-500" />
              Incidencias
            </h1>
            <p className="text-slate-500 mt-1">
              {items.length} incidencia{items.length !== 1 ? "s" : ""} en total
            </p>
          </div>
          <button
            onClick={() => setModalAbierto(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-semibold shadow-lg shadow-amber-500/20 hover:bg-amber-600 transition"
          >
            <Plus className="w-4 h-4" />
            Nueva incidencia
          </button>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap gap-2">
          {filtros.map((f) => (
            <button
              key={f.key}
              onClick={() => setFiltro(f.key)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-sm font-semibold transition border",
                filtro === f.key
                  ? "bg-brand text-white border-brand"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
              )}
            >
              {f.label}
              <span
                className={cn(
                  "ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold",
                  filtro === f.key
                    ? "bg-white/20"
                    : "bg-slate-100 text-slate-600"
                )}
              >
                {contadores[f.key]}
              </span>
            </button>
          ))}
        </div>

        {/* Lista */}
        {filtradas.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
            <AlertTriangle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-700 font-semibold">
              Sin incidencias {filtro !== "todas" ? "en este estado" : ""}
            </p>
            <p className="text-slate-400 text-sm mt-1">
              Cuando se reporte una aparecera aqui.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtradas.map((i) => (
              <TarjetaIncidencia
                key={i.numero}
                incidencia={i}
                usuarios={usuarios}
                onCambiarEstatus={handleCambiarEstatus}
                puedeCambiar={puedeCambiar}
              />
            ))}
          </div>
        )}
      </div>

      <ModalCrearIncidencia
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        tareasActivas={tareas}
      />
    </>
  );
}
