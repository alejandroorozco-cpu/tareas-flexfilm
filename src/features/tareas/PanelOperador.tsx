import { useState } from "react";
import { useTareasActivas } from "@/hooks/useTareasActivas";
import { useUsuarios } from "@/hooks/useUsuarios";
import { Dashboard, type FiltroTareas } from "./Dashboard";
import { ModalAutoasignar } from "./ModalAutoasignar";
import { ModalCrearIncidencia } from "@/features/incidencias/ModalCrearIncidencia";
import { BotonComida } from "@/features/comida/BotonComida";
import { actualizarMontacargas } from "@/features/usuarios/usuariosService";
import { TarjetaTarea } from "./TarjetaTarea";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import {
  Loader2,
  Plus,
  AlertTriangle,
  Truck,
  Pencil,
  Coffee,
} from "lucide-react";
import type { Tarea, Usuario } from "@/types";

export function PanelOperador() {
  const { tareas, cargando: cargandoTareas } = useTareasActivas("operador");
  const { usuarios, cargando: cargandoUsuarios } = useUsuarios();
  const { usuario } = useAuthStore();
  const [filtro, setFiltro] = useState<FiltroTareas>("todas");
  const [modalAuto, setModalAuto] = useState(false);
  const [modalIncidencia, setModalIncidencia] = useState(false);
  const [editandoMonta, setEditandoMonta] = useState(false);
  const [nuevoMonta, setNuevoMonta] = useState(
    usuario?.montacargasAsignado || ""
  );

  if (cargandoTareas || cargandoUsuarios || !usuario) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  const enComida = usuario.estatus === "comida";

  async function guardarMonta() {
    if (!usuario) return;
    try {
      await actualizarMontacargas(usuario.uid, nuevoMonta.trim() || null);
      toast.success("Montacargas actualizado");
      setEditandoMonta(false);
    } catch (e) {
      console.error(e);
      toast.error("Error al guardar");
    }
  }

  const tareasOrdenadas = [...tareas].sort((a, b) => {
    const aMia = a.asignadoA === usuario.uid ? 0 : 1;
    const bMia = b.asignadoA === usuario.uid ? 0 : 1;
    if (aMia !== bMia) return aMia - bMia;
    return a.numero.localeCompare(b.numero);
  });

  const misTareas = tareas.filter((t) => t.asignadoA === usuario.uid);

  return (
    <>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        {enComida && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
            <Coffee className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-semibold text-amber-800">
                Estas en modo comida
              </div>
              <div className="text-sm text-amber-700 mt-0.5">
                Tus tareas activas fueron pausadas automaticamente.
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              Hola, {usuario.nombre.split(" ")[0]} 👋
            </h1>
            <p className="text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
              <span>
                {new Date().toLocaleDateString("es-MX", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </span>
              <span className="text-slate-300">·</span>
              <span className="flex items-center gap-1.5">
                <Truck className="w-4 h-4" />
                {editandoMonta ? (
                  <span className="flex items-center gap-1">
                    <input
                      type="text"
                      value={nuevoMonta}
                      onChange={(e) => setNuevoMonta(e.target.value)}
                      placeholder="MONT-01"
                      autoFocus
                      className="w-24 px-2 py-0.5 text-sm border border-slate-300 rounded font-mono"
                    />
                    <button
                      onClick={guardarMonta}
                      className="text-xs font-semibold text-brand"
                    >
                      Guardar
                    </button>
                    <button
                      onClick={() => setEditandoMonta(false)}
                      className="text-xs text-slate-400"
                    >
                      X
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => setEditandoMonta(true)}
                    className="font-mono font-semibold text-slate-700 hover:text-brand flex items-center gap-1"
                  >
                    {usuario.montacargasAsignado || "Sin montacargas"}
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <BotonComida />
            <button
              onClick={() => setModalIncidencia(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 transition"
            >
              <AlertTriangle className="w-4 h-4" />
              <span className="hidden sm:inline">Incidencia</span>
            </button>
            <button
              onClick={() => setModalAuto(true)}
              disabled={enComida || !usuario.montacargasAsignado}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 transition",
                enComida || !usuario.montacargasAsignado
                  ? "opacity-50 cursor-not-allowed"
                  : "hover:bg-brand-dark"
              )}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Autoasignarme</span>
            </button>
          </div>
        </div>

        <Dashboard
          tareas={tareas}
          usuarios={usuarios}
          filtroActivo={filtro}
          onFiltroChange={setFiltro}
        />

        {/* MIS TAREAS con acciones completas */}
        {misTareas.length > 0 && (
          <div className="bg-gradient-to-br from-brand/10 to-brand/5 border-2 border-brand/20 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-bold text-slate-900 text-lg">
                  Mis tareas activas
                </h2>
                <p className="text-sm text-slate-500">
                  Trabaja directo desde aqui
                </p>
              </div>
              <span className="text-2xl font-bold text-brand tabular-nums">
                {misTareas.length}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {misTareas.map((t) => (
                <TarjetaTarea
                  key={t.numero}
                  tarea={t}
                  operador={usuarios[t.asignadoA]}
                  asignador={usuarios[t.asignadoPor]}
                  uidActual={usuario.uid}
                  rolActual={usuario.rol}
                  mostrarAcciones
                />
              ))}
            </div>
          </div>
        )}

        {/* TODAS las tareas (solo lectura + acciones si no son mias y no soy yo) */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              Todas las tareas activas
            </h2>
            <span className="text-sm text-slate-500">
              {tareas.length} activas
            </span>
          </div>
          <ListaConAcciones
            tareas={tareasOrdenadas}
            usuarios={usuarios}
            filtro={filtro}
            uidActual={usuario.uid}
            rolActual={usuario.rol}
          />
        </div>
      </div>

      <ModalAutoasignar
        abierto={modalAuto}
        onCerrar={() => setModalAuto(false)}
      />
      <ModalCrearIncidencia
        abierto={modalIncidencia}
        onCerrar={() => setModalIncidencia(false)}
        tareasActivas={tareas}
      />
    </>
  );
}

interface ListaProps {
  tareas: Tarea[];
  usuarios: Record<string, Usuario>;
  filtro: FiltroTareas;
  uidActual: string;
  rolActual: string;
}

function ListaConAcciones({
  tareas,
  usuarios,
  filtro,
  uidActual,
  rolActual,
}: ListaProps) {
  const filtradas =
    filtro === "todas" ? tareas : tareas.filter((t) => t.estatus === filtro);

  if (filtradas.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
        <p className="text-slate-500 font-medium">No hay tareas para mostrar</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {filtradas.map((t) => (
        <TarjetaTarea
          key={t.numero}
          tarea={t}
          operador={usuarios[t.asignadoA]}
          asignador={usuarios[t.asignadoPor]}
          uidActual={uidActual}
          rolActual={rolActual}
          mostrarAcciones
        />
      ))}
    </div>
  );
}


