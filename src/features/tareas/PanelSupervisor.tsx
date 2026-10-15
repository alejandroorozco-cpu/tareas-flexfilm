import { useState } from "react";
import { useTareasActivas } from "@/hooks/useTareasActivas";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useMetricas } from "@/hooks/useMetricas";
import { Dashboard, ResumenRapido, type FiltroTareas } from "./Dashboard";
import { ListaTareas } from "./ListaTareas";
import { ModalCrearTarea } from "./ModalCrearTarea";
import { ModalReasignar } from "./ModalReasignar";
import { ModalEditarTarea } from "./ModalEditarTarea";
import { ModalAutoasignar } from "./ModalAutoasignar";
import { ModalCrearIncidencia } from "@/features/incidencias/ModalCrearIncidencia";
import { AlertaNoVolvieron } from "@/features/comida/AlertaNoVolvieron";
import { AlertaRezagadas } from "./AlertaRezagadas";
import { exportarTareasExcel } from "@/lib/exportarExcel";
import { ModalExportarExcel } from "./ModalExportarExcel";
import { TarjetaTarea } from "./TarjetaTarea";
import { Loader2, Plus, AlertTriangle, Zap, Download } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import type { Tarea, Usuario } from "@/types";

export function PanelSupervisor() {
  const { usuario } = useAuthStore();
  const { tareas, cargando: cargandoTareas, error } = useTareasActivas(
    usuario?.rol
  );
  const { usuarios, cargando: cargandoUsuarios } = useUsuarios();
  const [filtro, setFiltro] = useState<FiltroTareas>("todas");
  const [modalTarea, setModalTarea] = useState(false);
  const [modalIncidencia, setModalIncidencia] = useState(false);
  const [modalAutoasignar, setModalAutoasignar] = useState(false);
  const [modalExcel, setModalExcel] = useState(false);
  const [tareaReasignar, setTareaReasignar] = useState<Tarea | null>(null);
  const [tareaEditar, setTareaEditar] = useState<Tarea | null>(null);

  const metricas = useMetricas(tareas, usuarios);

  if (cargandoTareas || cargandoUsuarios || !usuario) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-red-700">
          Error al cargar tareas: {error}
        </div>
      </div>
    );
  }

  const esAdmin = usuario.rol === "admin";
  const esSupervisor = usuario.rol === "supervisor";

  // Mis tareas: solo las que estan asignadas a mi
  const misTareas = tareas.filter((t) => t.asignadoA === usuario.uid);

  // Ordenadas: mias primero
  const tareasOrdenadas = [...tareas].sort((a, b) => {
    const aMia = a.asignadoA === usuario.uid ? 0 : 1;
    const bMia = b.asignadoA === usuario.uid ? 0 : 1;
    if (aMia !== bMia) return aMia - bMia;
    return a.numero.localeCompare(b.numero);
  });

  const tareasPendientes = tareas.filter((t) => t.estatus !== "finalizada");

  function handleDescargarExcel() {
    setModalExcel(true);
  }

  return (
    <>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        <AlertaNoVolvieron />
        <AlertaRezagadas tareas={metricas.tareasRezagadas} usuarios={usuarios} />

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              Hola, {usuario.nombre.split(" ")[0]} 👋
            </h1>
            <p className="text-slate-500 mt-1">
              {esAdmin ? "Vista de administrador" : "Vista de supervisor"} ·{" "}
              {new Date().toLocaleDateString("es-MX", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
  <button
              onClick={() => setModalExcel(true)}
              disabled={tareas.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-green-300 hover:bg-green-50 hover:text-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              title="Descargar Excel con todas las tareas"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Excel</span>
            </button>
            
            <button
              onClick={() => setModalIncidencia(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 transition"
            >
              <AlertTriangle className="w-4 h-4" />
              <span className="hidden sm:inline">Incidencia</span>
            </button>

            {/* Supervisor puede autoasignarse */}
            {(esSupervisor || esAdmin) && (
              <button
                onClick={() => setModalAutoasignar(true)}
                disabled={usuario.estatus === "comida"}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
              >
                <Zap className="w-4 h-4" />
                <span className="hidden sm:inline">Autoasignarme</span>
              </button>
            )}

            {/* Admin y supervisor pueden crear tareas (supervisor solo de tipo supervisor) */}
            {(esAdmin || esSupervisor) && (
              <button
                onClick={() => setModalTarea(true)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Nueva tarea</span>
              </button>
            )}
          </div>
        </div>

        {/* Dashboard + Resumen */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr,auto] gap-4">
          <Dashboard
            tareas={tareas}
            usuarios={usuarios}
            filtroActivo={filtro}
            onFiltroChange={setFiltro}
          />
          <div className="hidden lg:block">
            <ResumenRapido tareas={tareas} />
          </div>
        </div>

        {/* MIS TAREAS */}
        {misTareas.length > 0 && (
          <section className="bg-gradient-to-br from-brand/10 to-brand/5 border-2 border-brand/20 rounded-2xl p-5">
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
          </section>
        )}

        {/* TODAS LAS TAREAS */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              {filtro === "todas"
                ? esAdmin
                  ? "Todas las tareas"
                  : "Tareas de supervisores"
                : `Tareas · ${
                    {
                      pendiente: "Pendientes",
                      en_ejecucion: "En ejecucion",
                      pausada: "Pausadas",
                      finalizada: "Finalizadas",
                    }[filtro]
                  }`}
            </h2>
            <span className="text-sm text-slate-500">
              {tareas.length} activas
            </span>
          </div>
          <ListaTareasConAcciones
            tareas={tareasOrdenadas}
            usuarios={usuarios}
            filtro={filtro}
            uidActual={usuario.uid}
            rolActual={usuario.rol}
            esAdmin={esAdmin}
            onEditar={(t) => setTareaEditar(t)}
            onReasignar={(t) => setTareaReasignar(t)}
          />
        </section>
      </div>

      {/* Modales */}
      <ModalCrearTarea
        abierto={modalTarea}
        onCerrar={() => setModalTarea(false)}
        usuarios={usuarios}
        tareasActivas={tareasPendientes}
      />
      <ModalAutoasignar
        abierto={modalAutoasignar}
        onCerrar={() => setModalAutoasignar(false)}
      />
      <ModalCrearIncidencia
        abierto={modalIncidencia}
        onCerrar={() => setModalIncidencia(false)}
        tareasActivas={tareas}
      />
      <ModalReasignar
        tarea={tareaReasignar}
        usuarios={usuarios}
        uidActual={usuario.uid}
        onCerrar={() => setTareaReasignar(null)}
      />
      <ModalEditarTarea
        tarea={tareaEditar}
        usuarios={usuarios}
        uidActual={usuario.uid}
        onCerrar={() => setTareaEditar(null)}
      />
      <ModalExportarExcel
        abierto={modalExcel}
        onCerrar={() => setModalExcel(false)}
        usuarios={usuarios}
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
  esAdmin: boolean;
  onEditar: (t: Tarea) => void;
  onReasignar: (t: Tarea) => void;
}

function ListaTareasConAcciones({
  tareas,
  usuarios,
  filtro,
  uidActual,
  rolActual,
  esAdmin,
  onEditar,
  onReasignar,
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
      {filtradas.map((t) => {
        const esMiaPor = t.asignadoPor === uidActual;
        return (
          <TarjetaTarea
            key={t.numero}
            tarea={t}
            operador={usuarios[t.asignadoA]}
            asignador={usuarios[t.asignadoPor]}
            uidActual={uidActual}
            rolActual={rolActual}
            mostrarAcciones
            puedeEditar={esAdmin || esMiaPor}
            onEditar={onEditar}
            puedeReasignar={esAdmin || esMiaPor}
            onReasignar={() => onReasignar(t)}
          />
        );
      })}
    </div>
  );
}




