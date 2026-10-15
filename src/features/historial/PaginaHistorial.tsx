import { useEffect, useMemo, useRef, useState } from "react";
import {
  useHistorialPaginado,
  aplicarFiltros,
  type FiltrosHistorial as Filtros,
} from "@/hooks/useHistorialPaginado";
import { useUsuarios } from "@/hooks/useUsuarios";
import { FilaHistorial } from "./FilaHistorial";
import { FiltrosHistorial } from "./FiltrosHistorial";
import { regresarTareaAHistorial } from "@/lib/firestore";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { Loader2, History, RefreshCw } from "lucide-react";

export function PaginaHistorial() {
  const { items, hayMas, cargando, inicializado, cargarMas, reset } =
    useHistorialPaginado();
  const { usuarios } = useUsuarios();
  const { usuario } = useAuthStore();
  const montado = useRef(false);

  const [filtros, setFiltros] = useState<Filtros>({
    fechaDesde: null,
    fechaHasta: null,
    operador: "todos",
    asignador: "todos",
    estatus: "todas",
    busqueda: "",
  });

  useEffect(() => {
    if (montado.current) return;
    montado.current = true;
    cargarMas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtrados = useMemo(
    () => aplicarFiltros(items, filtros),
    [items, filtros]
  );

  const puedeRegresar = usuario?.rol === "admin" || usuario?.rol === "supervisor";

  async function handleRegresar(numero: string) {
    if (
      !confirm(
        "Regresar " + numero + " a tareas activas? El tiempo previo se conserva."
      )
    )
      return;
    try {
      await regresarTareaAHistorial(numero);
      toast.success(numero + " regresada a activas");
      reset();
      montado.current = false;
    } catch (e) {
      console.error(e);
      toast.error("Error al regresar la tarea");
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <History className="w-8 h-8 text-slate-400" />
            Historial
          </h1>
          <p className="text-slate-500 mt-1">
            {filtrados.length} de {items.length} tareas cargadas
          </p>
        </div>
        <button
          onClick={() => {
            reset();
            montado.current = false;
            setTimeout(() => {
              montado.current = true;
              cargarMas();
            }, 0);
          }}
          disabled={cargando}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition disabled:opacity-50"
        >
          <RefreshCw className={cargando ? "w-4 h-4 animate-spin" : "w-4 h-4"} />
          Refrescar
        </button>
      </div>

      {/* Filtros */}
      <FiltrosHistorial
        filtros={filtros}
        onChange={setFiltros}
        usuarios={usuarios}
      />

      {/* Estado inicial */}
      {!inicializado && cargando && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-brand" />
        </div>
      )}

      {/* Empty state */}
      {inicializado && filtrados.length === 0 && (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
          <History className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-700 font-semibold">
            {items.length === 0
              ? "Sin historial todavia"
              : "Sin resultados con estos filtros"}
          </p>
          <p className="text-slate-400 text-sm mt-1">
            {items.length === 0
              ? "Cuando se finalicen tareas apareceran aqui."
              : "Prueba limpiar los filtros."}
          </p>
        </div>
      )}

      {/* Lista */}
      {filtrados.length > 0 && (
        <>
          <div className="space-y-2">
            {filtrados.map((t) => (
              <FilaHistorial
                key={t.numero}
                tarea={t}
                usuarios={usuarios}
                puedeRegresar={puedeRegresar}
                onRegresar={handleRegresar}
              />
            ))}
          </div>

          {hayMas ? (
            <div className="flex justify-center pt-4">
              <button
                onClick={cargarMas}
                disabled={cargando}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold hover:border-brand hover:text-brand transition disabled:opacity-50"
              >
                {cargando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Cargar 10 mas
              </button>
            </div>
          ) : (
            <p className="text-center text-sm text-slate-400 pt-4">
              — Fin del historial —
            </p>
          )}
        </>
      )}
    </div>
  );
}
