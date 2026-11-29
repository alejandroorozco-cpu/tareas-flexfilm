import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { useConfig } from "@/hooks/useConfig";
import { ModalGestionarAlias } from "@/features/compras/ModalGestionarAlias";
import { useCatalogos } from "@/hooks/useCatalogos";
import { actualizarConfig, agregarZona, eliminarZona } from "@/lib/config";
import { agregarValorCatalogo, eliminarValorCatalogo } from "@/lib/catalogos";
import {
  reiniciarContadorTareas,
  reiniciarContadorIncidencias,
} from "@/lib/editarTarea";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import {
  Loader2,
  Package,
  Settings,
  Coffee,
  Clock,
  Building2,
  Plus,
  X,
  Save,
  Info,
  AlertTriangle,
  RotateCcw,
  Sun,
  Moon,
  Monitor,
} from "lucide-react";

export function PaginaConfiguracion() {
  const { config, cargando } = useConfig();
  const { usuario } = useAuthStore();
  const esAdmin = usuario?.rol === "admin";
  const { theme, setTheme } = useTheme();

  const [minutosComida, setMinutosComida] = useState(30);
  const [umbralAlerta, setUmbralAlerta] = useState(40);
  const [nombreEmpresa, setNombreEmpresa] = useState("");
  const [nuevaZona, setNuevaZona] = useState("");
  const [nuevaLinea, setNuevaLinea] = useState("");
  const { catalogos } = useCatalogos();
  const [guardando, setGuardando] = useState(false);
  const [modalAliasAbierto, setModalAliasAbierto] = useState(false);

  useEffect(() => {
    if (config) {
      setMinutosComida(config.minutosComida ?? 30);
      setUmbralAlerta(config.umbralAlertaComidaMin ?? 40);
      setNombreEmpresa(config.nombreEmpresa ?? "Flex Film");
    }
  }, [config]);

  if (cargando || !config) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  async function guardar() {
    setGuardando(true);
    try {
      await actualizarConfig({
        minutosComida,
        umbralAlertaComidaMin: umbralAlerta,
        nombreEmpresa,
      });
      toast.success("Configuracion guardada");
    } catch (e) {
      console.error(e);
      toast.error("Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  async function handleAgregarZona() {
    if (!nuevaZona.trim()) return;
    await agregarZona(nuevaZona);
    setNuevaZona("");
    toast.success("Zona agregada");
  }

  async function handleEliminarZona(zona: string) {
    await eliminarZona(zona);
    toast.success("Zona eliminada");
  }

  async function handleAgregarLinea() {
    if (!nuevaLinea.trim()) return;
    await agregarValorCatalogo("lineas", nuevaLinea);
    setNuevaLinea("");
    toast.success("Linea agregada");
  }

  async function handleEliminarLinea(linea: string) {
    if (!confirm("Eliminar la linea \"" + linea + "\" del catalogo?")) return;
    await eliminarValorCatalogo("lineas", linea);
    toast.success("Linea eliminada");
  }

  async function handleResetTareas() {
    if (!confirm("Reiniciar contador de TAR a 0? La proxima tarea sera TAR-001.")) return;
    try {
      await reiniciarContadorTareas();
      toast.success("Contador de tareas reiniciado");
    } catch (e) {
      console.error(e);
      toast.error("Error al reiniciar");
    }
  }

  async function handleResetIncidencias() {
    if (!confirm("Reiniciar contador de INC a 0? La proxima incidencia sera INC-001.")) return;
    try {
      await reiniciarContadorIncidencias();
      toast.success("Contador de incidencias reiniciado");
    } catch (e) {
      console.error(e);
      toast.error("Error al reiniciar");
    }
  }

  const opcionesTema = [
    { id: "light", label: "Claro", icon: Sun },
    { id: "dark", label: "Oscuro", icon: Moon },
    { id: "system", label: "Sistema", icon: Monitor },
  ] as const;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-4xl mx-auto text-slate-900 dark:text-slate-100">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <Settings className="w-8 h-8 text-slate-400 dark:text-slate-500" />
          Configuracion
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Ajustes generales del sistema</p>
      </div>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 transition-colors duration-200">
        <div className="flex items-center gap-2">
          <Sun className="w-5 h-5 text-brand" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Apariencia</h2>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Elige entre tema claro, oscuro o seguir la configuracion del sistema.
        </p>
        <div className="grid grid-cols-3 gap-3">
          {opcionesTema.map((op) => {
            const Icono = op.icon;
            const activo = (theme ?? "system") === op.id;
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => setTheme(op.id)}
                className={cn(
                  "flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-semibold transition-all duration-200 ease-smooth",
                  activo
                    ? "bg-brand/10 border-brand text-brand dark:text-sky-300 dark:border-sky-400/50"
                    : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                )}
              >
                <Icono className="w-4 h-4" />
                <span>{op.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 transition-colors duration-200">
        <div className="flex items-center gap-2">
          <Coffee className="w-5 h-5 text-amber-500" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Modo comida</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-400" />
              Duracion (minutos)
            </label>
            <input
              type="number"
              min={10}
              max={120}
              value={minutosComida}
              onChange={(e) => setMinutosComida(Number(e.target.value))}
              disabled={!esAdmin}
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 disabled:bg-slate-50 dark:disabled:bg-slate-800/40"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-slate-400" />
              Umbral de alerta (minutos)
            </label>
            <input
              type="number"
              min={minutosComida}
              max={180}
              value={umbralAlerta}
              onChange={(e) => setUmbralAlerta(Number(e.target.value))}
              disabled={!esAdmin}
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 disabled:bg-slate-50 dark:disabled:bg-slate-800/40"
            />
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 transition-colors duration-200">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-brand" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Empresa</h2>
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Nombre de la empresa
          </label>
          <input
            type="text"
            value={nombreEmpresa}
            onChange={(e) => setNombreEmpresa(e.target.value)}
            disabled={!esAdmin}
            className="w-full px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 disabled:bg-slate-50 dark:disabled:bg-slate-800/40"
          />
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 transition-colors duration-200">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-green-600" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Zonas de trabajo</h2>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Lista de zonas o pasillos para clasificar tareas.
        </p>

        <div className="flex flex-wrap gap-2">
          {(config.zonasTrabajo ?? []).map((z) => (
            <span
              key={z}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium"
            >
              {z}
              {esAdmin && (
                <button
                  type="button"
                  onClick={() => handleEliminarZona(z)}
                  className="text-slate-400 hover:text-red-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
          ))}
        </div>

        {esAdmin && (
          <div className="flex gap-2">
            <input
              type="text"
              value={nuevaZona}
              onChange={(e) => setNuevaZona(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAgregarZona()}
              placeholder="Ej. Pasillo 3"
              className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
            />
            <button
              type="button"
              onClick={handleAgregarZona}
              className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Agregar
            </button>
          </div>
        )}
      </section>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-2 transition-colors duration-200">
        <div className="flex items-center gap-2">
          <Info className="w-5 h-5 text-slate-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Informacion del sistema
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Version</span>
            <span className="font-mono font-semibold">
              {config.version ?? "1.0.0"}
            </span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Ultimo TAR</span>
            <span className="font-mono font-semibold">
              TAR-{String(config.ultimoNumeroTarea).padStart(3, "0")}
            </span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Ultimo INC</span>
            <span className="font-mono font-semibold">
              INC-{String(config.ultimoNumeroIncidencia).padStart(3, "0")}
            </span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Proyecto Firebase</span>
            <span className="font-mono font-semibold text-xs">
              monta-mejorado-flex
            </span>
          </div>
        </div>
      </section>

      {esAdmin && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-red-200 dark:border-red-900/60 p-5 space-y-4 transition-colors duration-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <h2 className="text-lg font-bold text-red-700 dark:text-red-400">Zona de peligro</h2>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Estas acciones reinician el contador a 0. La proxima tarea o
            incidencia tendra numero 001.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleResetTareas}
              className="flex items-center justify-center gap-2 py-2.5 rounded-lg border-2 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 transition"
            >
              <RotateCcw className="w-4 h-4" />
              Reiniciar contador de TAR
            </button>
            <button
              type="button"
              onClick={handleResetIncidencias}
              className="flex items-center justify-center gap-2 py-2.5 rounded-lg border-2 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 transition"
            >
              <RotateCcw className="w-4 h-4" />
              Reiniciar contador de INC
            </button>
          </div>
        </section>
      )}

      {esAdmin && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm transition-colors duration-200">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">Compradores (ERP)</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">Relaciona el nombre del ERP con el correo del usuario</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalAliasAbierto(true)}
            className="w-full py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition"
          >
            Gestionar Mapeo de Compradores
          </button>
        </div>
      )}

      <ModalGestionarAlias
        abierto={modalAliasAbierto}
        onCerrar={() => setModalAliasAbierto(false)}
      />

      {esAdmin && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={guardar}
            disabled={guardando}
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-xl bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
            )}
          >
            {guardando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Guardar cambios
          </button>
        </div>
      )}
    </div>
  );
}