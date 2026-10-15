import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Download, Calendar, FileSpreadsheet } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { exportarTareasExcel } from "@/lib/exportarExcel";
import { cn } from "@/lib/utils";
import type { Tarea, Usuario, TipoTarea, EstatusTarea } from "@/types";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  usuarios: Record<string, Usuario>;
}

type FiltroTipo = "todas" | TipoTarea;
type FiltroEstatus = "todas" | EstatusTarea;

export function ModalExportarExcel({ abierto, onCerrar, usuarios }: Props) {
  const hoy = new Date().toISOString().split("T")[0];
  const hace7dias = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];

  const [fechaDesde, setFechaDesde] = useState(hace7dias);
  const [fechaHasta, setFechaHasta] = useState(hoy);
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>("todas");
  const [filtroEstatus, setFiltroEstatus] = useState<FiltroEstatus>("todas");
  const [incluirActivas, setIncluirActivas] = useState(true);
  const [incluirHistorico, setIncluirHistorico] = useState(true);
  const [descargando, setDescargando] = useState(false);

  async function handleDescargar() {
    if (!incluirActivas && !incluirHistorico) {
      toast.error("Selecciona al menos una fuente de datos");
      return;
    }

    // Validar fechas
    const desde = new Date(fechaDesde + "T00:00:00").getTime();
    const hasta = new Date(fechaHasta + "T23:59:59").getTime();

    if (desde > hasta) {
      toast.error("La fecha 'desde' no puede ser mayor que 'hasta'");
      return;
    }

    setDescargando(true);
    try {
      const todas: Tarea[] = [];

      // Cargar tareas activas
      if (incluirActivas) {
        const snapActivas = await getDocs(collection(db, "tareas_activas"));
        snapActivas.docs.forEach((d) => {
          const t = d.data() as Tarea;
          if (!t.tipo) t.tipo = "montacargas";
          todas.push(t);
        });
      }

      // Cargar historico
      if (incluirHistorico) {
        const snapHistorico = await getDocs(collection(db, "tareas_historico"));
        snapHistorico.docs.forEach((d) => {
          const t = d.data() as Tarea;
          if (!t.tipo) t.tipo = "montacargas";
          todas.push(t);
        });
      }

      // Filtrar por rango de fechas + tipo + estatus
      const filtradas = todas.filter((t) => {
        // Fecha: usar creadaEn
        if (t.creadaEn < desde || t.creadaEn > hasta) return false;

        // Tipo
        if (filtroTipo !== "todas" && t.tipo !== filtroTipo) return false;

        // Estatus
        if (filtroEstatus !== "todas" && t.estatus !== filtroEstatus)
          return false;

        return true;
      });

      if (filtradas.length === 0) {
        toast.error("No hay tareas en ese rango de fechas");
        return;
      }

      const titulo = "Tareas_" + fechaDesde + "_a_" + fechaHasta;
      exportarTareasExcel({
        tareas: filtradas,
        usuarios,
        tipo: "historico",
        titulo,
      });

      toast.success("Excel descargado (" + filtradas.length + " tareas)");
      onCerrar();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al exportar");
    } finally {
      setDescargando(false);
    }
  }

  function presetRango(dias: number) {
    const hasta = new Date();
    const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
    setFechaDesde(desde.toISOString().split("T")[0]);
    setFechaHasta(hasta.toISOString().split("T")[0]);
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Descargar Excel"
      subtitulo="Selecciona el rango y filtros"
      ancho="md"
    >
      <div className="p-6 space-y-5">
        {/* Presets rapidos */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Rangos rapidos
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => presetRango(0)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => presetRango(7)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
            >
              Ultimos 7 dias
            </button>
            <button
              type="button"
              onClick={() => presetRango(30)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
            >
              Ultimos 30 dias
            </button>
            <button
              type="button"
              onClick={() => presetRango(90)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
            >
              Ultimos 90 dias
            </button>
          </div>
        </div>

        {/* Rango de fechas */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Desde
            </label>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Hasta
            </label>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
            />
          </div>
        </div>

        {/* Filtro por tipo */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Tipo de tarea
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { value: "todas", label: "Todas" },
              { value: "montacargas", label: "Montacargas" },
              { value: "supervisor", label: "Supervisores" },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFiltroTipo(opt.value as FiltroTipo)}
                className={cn(
                  "px-3 py-2 rounded-lg border-2 text-xs font-semibold transition",
                  filtroTipo === opt.value
                    ? "border-brand bg-brand/5 text-brand"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filtro por estatus */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Estatus
          </label>
          <select
            value={filtroEstatus}
            onChange={(e) =>
              setFiltroEstatus(e.target.value as FiltroEstatus)
            }
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
          >
            <option value="todas">Todas</option>
            <option value="pendiente">Pendientes</option>
            <option value="en_ejecucion">En ejecucion</option>
            <option value="pausada">Pausadas</option>
            <option value="finalizada">Finalizadas</option>
            <option value="cancelada">Canceladas</option>
          </select>
        </div>

        {/* Fuentes de datos */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Incluir
          </label>
          <div className="space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={incluirActivas}
                onChange={(e) => setIncluirActivas(e.target.checked)}
                className="w-4 h-4 rounded accent-brand"
              />
              <span className="text-sm text-slate-700">
                Tareas activas (pendientes, en ejecucion, pausadas)
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={incluirHistorico}
                onChange={(e) => setIncluirHistorico(e.target.checked)}
                className="w-4 h-4 rounded accent-brand"
              />
              <span className="text-sm text-slate-700">
                Tareas del historial (finalizadas, canceladas)
              </span>
            </label>
          </div>
        </div>

        {/* Info */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-700 flex items-start gap-2">
          <FileSpreadsheet className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            El Excel incluye <b>20 columnas</b>: numero, titulo, descripcion,
            tipo, estatus, montacargas, operador, asignador, fechas, duracion,
            fotos y mas.
          </div>
        </div>

        {/* Botones */}
        <div className="flex gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCerrar}
            disabled={descargando}
            className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleDescargar}
            disabled={descargando}
            className="flex-1 py-2.5 rounded-lg bg-green-600 text-white font-semibold shadow-lg shadow-green-600/20 hover:bg-green-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {descargando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Descargar Excel
          </button>
        </div>
      </div>
    </Modal>
  );
}
