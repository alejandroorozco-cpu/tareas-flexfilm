import { useMemo, useState } from "react";
import { useTareasActivas } from "@/hooks/useTareasActivas";
import { useUsuarios } from "@/hooks/useUsuarios";
import { TarjetaTarea } from "./TarjetaTarea";
import { ModalCancelarTarea } from "./ModalCancelarTarea";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import { Loader2, Search, Filter, XCircle, ClipboardList } from "lucide-react";
import type { EstatusTarea, Tarea } from "@/types";

const estados: { key: EstatusTarea | "todas"; label: string }[] = [
  { key: "todas", label: "Todas" },
  { key: "pendiente", label: "Pendientes" },
  { key: "en_ejecucion", label: "En ejecucion" },
  { key: "pausada", label: "Pausadas" },
];

export function PaginaTareas() {
  const { tareas, cargando: cargandoTareas } = useTareasActivas();
  const { usuarios, cargando: cargandoUsuarios } = useUsuarios();
  const { usuario } = useAuthStore();

  const [busqueda, setBusqueda] = useState("");
  const [filtroEstatus, setFiltroEstatus] = useState<EstatusTarea | "todas">(
    "todas"
  );
  const [filtroOperador, setFiltroOperador] = useState<string>("todos");
  const [tareaCancelar, setTareaCancelar] = useState<Tarea | null>(null);

  const esSupervisor =
    usuario?.rol === "admin" || usuario?.rol === "supervisor";

  const operadores = Object.values(usuarios).filter(
    (u) => u.rol === "operador"
  );

  const filtradas = useMemo(() => {
    return tareas.filter((t) => {
      if (filtroEstatus !== "todas" && t.estatus !== filtroEstatus) return false;
      if (filtroOperador !== "todos" && t.asignadoA !== filtroOperador)
        return false;

      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const operadorNombre = usuarios[t.asignadoA]?.nombre.toLowerCase() ?? "";
        return (
          t.numero.toLowerCase().includes(q) ||
          t.titulo.toLowerCase().includes(q) ||
          t.descripcion.toLowerCase().includes(q) ||
          t.montacargas.toLowerCase().includes(q) ||
          operadorNombre.includes(q)
        );
      }
      return true;
    });
  }, [tareas, filtroEstatus, filtroOperador, busqueda, usuarios]);

  if (cargandoTareas || cargandoUsuarios || !usuario) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <ClipboardList className="w-8 h-8 text-slate-400" />
            Tareas
          </h1>
          <p className="text-slate-500 mt-1">
            {filtradas.length} de {tareas.length} tareas activas
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por numero, titulo, operador, montacargas..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand/40"
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <div className="flex-1 min-w-[200px]">
              <div className="flex items-center gap-1.5 mb-2">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Estatus
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {estados.map((e) => (
                  <button
                    key={e.key}
                    onClick={() => setFiltroEstatus(e.key)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-semibold transition border",
                      filtroEstatus === e.key
                        ? "bg-brand text-white border-brand"
                        : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                    )}
                  >
                    {e.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-w-[200px]">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Operador
              </div>
              <select
                value={filtroOperador}
                onChange={(e) => setFiltroOperador(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand/40"
              >
                <option value="todos">Todos los operadores</option>
                {operadores.map((op) => (
                  <option key={op.uid} value={op.uid}>
                    {op.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {filtradas.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
            <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-700 font-semibold">Sin resultados</p>
            <p className="text-slate-400 text-sm mt-1">
              Prueba otros filtros o limpia la busqueda.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtradas.map((t) => (
              <div key={t.numero} className="relative group">
                <TarjetaTarea
                  tarea={t}
                  operador={usuarios[t.asignadoA]}
                  asignador={usuarios[t.asignadoPor]}
                />
                {esSupervisor && t.estatus !== "finalizada" && (
                  <button
                    onClick={() => setTareaCancelar(t)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/20 hover:bg-red-500/90 text-white opacity-0 group-hover:opacity-100 transition"
                    title="Cancelar tarea"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <ModalCancelarTarea
        tarea={tareaCancelar}
        uidActual={usuario.uid}
        onCerrar={() => setTareaCancelar(null)}
      />
    </>
  );
}
