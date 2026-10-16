import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  Printer,
  Loader2,
  Save,
  Eye,
  FileText,
  History,
} from "lucide-react";
import { generarHtmlTiempoExtra, imprimirTodosLosBloques } from "@/lib/generarPdfTiempoExtra";
import { crearSolicitud } from "@/lib/tiempoExtra";
import type { BloqueTiempoExtra, TipoDia, Motivo } from "@/lib/tiempoExtra";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

const BLOQUE_INICIAL: BloqueTiempoExtra = {
  fechaAplicacion: new Date().toISOString().split("T")[0],
  horaInicio: "07:00",
  horaFin: "15:00",
  totalHoras: "8.0",
  tipoDia: "Habil",
  motivo: "Emergencia",
  descripcion: "",
  pudoPlanearse: false,
  explicacion: "",
};

export function PaginaTiempoExtra() {
  const { usuario } = useAuthStore();
  const navigate = useNavigate();
  const historialUrl = usuario?.rol === "operador"
    ? "/operador/tiempo-extra/historial"
    : "/supervisor/tiempo-extra/historial";
  const [datos, setDatos] = useState({
    nombreCompleto: usuario?.nombre ?? "",
    noEmpleado: usuario?.noEmpleado ?? "",
    departamento: usuario?.departamento ?? "ALMACEN",
    turno: usuario?.turno ?? "CENTRAL",
    puesto: usuario?.puesto ?? "Montacargas",
    categoria: usuario?.categoria ?? "Sindicalizado",
  });
  const [bloques, setBloques] = useState<BloqueTiempoExtra[]>([BLOQUE_INICIAL]);
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string>("");
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [guardando, setGuardando] = useState(false);

  // Actualizar preview cada vez que cambia algo
  useEffect(() => {
    const timeoutId = setTimeout(async () => {
      setCargandoPreview(true);
      try {
        const html = await generarHtmlTiempoExtra({
          ...datos,
          categoria: datos.categoria as "Sindicalizado" | "No Sindicalizado",
          bloques,
        });
        setPreviewHtml(html);
        // Crear Blob URL (permite cargar recursos relativos)
        setPreviewBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          const blob = new Blob([html], { type: "text/html" });
          return URL.createObjectURL(blob);
        });
      } catch (e) {
        console.error("Error generando preview:", e);
      } finally {
        setCargandoPreview(false);
      }
    }, 400);
    return () => clearTimeout(timeoutId);
  }, [datos, bloques]);

  function actualizarDatos(campo: string, valor: string) {
    setDatos((prev) => ({ ...prev, [campo]: valor }));
  }

  function actualizarBloque(idx: number, campo: keyof BloqueTiempoExtra, valor: any) {
    setBloques((prev) => {
      const copia = [...prev];
      copia[idx] = { ...copia[idx], [campo]: valor };
      return copia;
    });
  }

  function agregarBloque() {
    setBloques((prev) => [...prev, { ...BLOQUE_INICIAL, fechaAplicacion: prev[0].fechaAplicacion }]);
  }

  function eliminarBloque(idx: number) {
    if (bloques.length === 1) {
      toast.error("Debe haber al menos un bloque");
      return;
    }
    setBloques((prev) => prev.filter((_, i) => i !== idx));
  }

  async function imprimir() {
    if (bloques.length === 0) {
      toast.error("Agrega al menos un bloque");
      return;
    }

    try {
      await imprimirTodosLosBloques({
        nombreCompleto: datos.nombreCompleto,
        noEmpleado: datos.noEmpleado,
        departamento: datos.departamento,
        turno: datos.turno,
        puesto: datos.puesto,
        categoria: datos.categoria as "Sindicalizado" | "No Sindicalizado",
        bloques,
      });
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al imprimir");
    }
  }

  async function guardar() {
    if (!usuario) return;
    if (!datos.nombreCompleto.trim()) {
      toast.error("Falta el nombre del empleado");
      return;
    }

    setGuardando(true);
    try {
      const folio = await crearSolicitud({
        ...datos,
        categoria: datos.categoria as "Sindicalizado" | "No Sindicalizado",
        bloques,
        creadaPor: usuario.uid,
        creadaPorNombre: usuario.nombre,
      });
      toast.success("Solicitud guardada con folio " + folio);
    } catch (e: any) {
      console.error(e);
      toast.error("Error al guardar: " + (e.message || "desconocido"));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <FileText className="w-8 h-8 text-slate-400" />
            Tiempo Extra
          </h1>
          <p className="text-slate-500 mt-1">
            Solicitud de preaprobación · FLEX AMERICAS
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate(historialUrl)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:bg-brand/5 hover:text-brand transition"
          >
            <History className="w-4 h-4" />
            Historial
          </button>
          <button
            onClick={guardar}
            disabled={guardando}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-green-300 hover:bg-green-50 hover:text-green-700 transition disabled:opacity-50"
          >
            {guardando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Guardar
          </button>

        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {/* ====================== FORMULARIO ====================== */}
        <div className="space-y-4">
          {/* Datos del empleado */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-4">
              Datos del empleado
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <Campo
                label="Nombre completo"
                value={datos.nombreCompleto}
                onChange={(v) => actualizarDatos("nombreCompleto", v)}
                span2
              />
              <Campo
                label="No. Empleado"
                value={datos.noEmpleado}
                onChange={(v) => actualizarDatos("noEmpleado", v)}
              />
              <Campo
                label="Departamento"
                value={datos.departamento}
                onChange={(v) => actualizarDatos("departamento", v)}
              />
              <Campo
                label="Turno"
                value={datos.turno}
                onChange={(v) => actualizarDatos("turno", v)}
              />
              <Campo
                label="Puesto"
                value={datos.puesto}
                onChange={(v) => actualizarDatos("puesto", v)}
              />
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Categoria
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {["Sindicalizado", "No Sindicalizado"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => actualizarDatos("categoria", cat)}
                      className={cn(
                        "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                        datos.categoria === cat
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bloques de tiempo extra */}
          {bloques.map((bloque, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl border border-slate-200 p-5 relative"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                  Bloque #{idx + 1}
                </h2>
                {bloques.length > 1 && (
                  <button
                    onClick={() => eliminarBloque(idx)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Campo
                  label="Fecha aplicacion"
                  type="date"
                  value={bloque.fechaAplicacion}
                  onChange={(v) => actualizarBloque(idx, "fechaAplicacion", v)}
                />
                <div />
                <Campo
                  label="Hora inicio"
                  type="time"
                  value={bloque.horaInicio}
                  onChange={(v) => actualizarBloque(idx, "horaInicio", v)}
                />
                <Campo
                  label="Hora fin"
                  type="time"
                  value={bloque.horaFin}
                  onChange={(v) => actualizarBloque(idx, "horaFin", v)}
                />
                <Campo
                  label="Total horas"
                  value={bloque.totalHoras}
                  onChange={(v) => actualizarBloque(idx, "totalHoras", v)}
                />
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Tipo de dia
                  </label>
                  <select
                    value={bloque.tipoDia}
                    onChange={(e) =>
                      actualizarBloque(idx, "tipoDia", e.target.value as TipoDia)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                  >
                    <option value="Habil">Dia Habil</option>
                    <option value="Sabado">Sabado</option>
                    <option value="Domingo">Domingo</option>
                    <option value="Festivo">Dia Festivo</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Motivo
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {["Emergencia", "Cierre", "Auditoria"].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => actualizarBloque(idx, "motivo", m as Motivo)}
                        className={cn(
                          "px-3 py-2 rounded-lg border-2 text-xs font-semibold transition",
                          bloque.motivo === m
                            ? "border-brand bg-brand/5 text-brand"
                            : "border-slate-200 text-slate-600 hover:border-slate-300"
                        )}
                      >
                        {m === "Emergencia"
                          ? "Emergencia operativa"
                          : m === "Cierre"
                          ? "Cierre de produccion"
                          : "Auditoria / Cliente"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Descripcion detallada
                  </label>
                  <textarea
                    value={bloque.descripcion}
                    onChange={(e) => {
                      actualizarBloque(idx, "descripcion", e.target.value);
                      // Auto-grow
                      e.target.style.height = "auto";
                      e.target.style.height = e.target.scrollHeight + "px";
                    }}
                    rows={2}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none overflow-hidden"
                    placeholder="Describe el trabajo a realizar..."
                    style={{ minHeight: "60px" }}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Pudo haberse planeado?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => actualizarBloque(idx, "pudoPlanearse", false)}
                      className={cn(
                        "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                        !bloque.pudoPlanearse
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      No (emergencia)
                    </button>
                    <button
                      type="button"
                      onClick={() => actualizarBloque(idx, "pudoPlanearse", true)}
                      className={cn(
                        "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                        bloque.pudoPlanearse
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      Si (explicar)
                    </button>
                  </div>
                </div>
                {bloque.pudoPlanearse && (
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Explicacion
                    </label>
                    <input
                      type="text"
                      value={bloque.explicacion}
                      onChange={(e) =>
                        actualizarBloque(idx, "explicacion", e.target.value)
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                      placeholder="Explica por que no se pudo planear"
                    />
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Boton agregar bloque */}
          <button
            type="button"
            onClick={agregarBloque}
            className="w-full py-3 rounded-2xl border-2 border-dashed border-slate-300 text-slate-500 font-semibold hover:border-brand hover:text-brand hover:bg-brand/5 transition flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Agregar otro bloque
          </button>
        </div>

        {/* ====================== PREVIEW ====================== */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 flex items-center gap-2">
              <Eye className="w-4 h-4" />
              Vista previa
            </h2>
            {cargandoPreview && (
              <Loader2 className="w-4 h-4 animate-spin text-brand" />
            )}
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
            {previewHtml ? (
              <iframe
                title="Preview"
                src={previewBlobUrl}
                className="w-full"
                style={{ height: "900px", border: 0 }}
              />
            ) : (
              <div className="p-8 text-center text-slate-400 text-sm">
                Cargando preview...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Subcomponente Campo
// ============================================================
interface CampoProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  span2?: boolean;
}

function Campo({ label, value, onChange, type = "text", span2 }: CampoProps) {
  return (
    <div className={span2 ? "col-span-2" : ""}>
      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
      />
    </div>
  );
}
