import { useState } from "react";
import { X, Save, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type {
  SolicitudTiempoExtra,
  BloqueTiempoExtra,
  TipoDia,
  Motivo,
} from "@/lib/tiempoExtra";
import { actualizarSolicitud } from "@/lib/tiempoExtra";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

interface Props {
  solicitud: SolicitudTiempoExtra | null;
  onClose: () => void;
  onSaved: () => void;
}

const BLOQUE_VACIO: BloqueTiempoExtra = {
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

export function ModalEditarSolicitud({ solicitud, onClose, onSaved }: Props) {
  const { usuario } = useAuthStore();
  const [guardando, setGuardando] = useState(false);

  const [bloques, setBloques] = useState<BloqueTiempoExtra[]>(
    () => solicitud?.bloques ?? [BLOQUE_VACIO]
  );

  if (!solicitud) return null;


  function actualizarBloque(idx: number, campo: keyof BloqueTiempoExtra, valor: any) {
    setBloques((prev) => {
      const copia = [...prev];
      copia[idx] = { ...copia[idx], [campo]: valor };
      return copia;
    });
  }

  function agregarBloque() {
    setBloques((prev) => [...prev, { ...BLOQUE_VACIO }]);
  }

  function quitarBloque(idx: number) {
    if (bloques.length === 1) {
      toast.error("Debe haber al menos un bloque");
      return;
    }
    setBloques((prev) => prev.filter((_, i) => i !== idx));
  }

  async function guardar() {
    if (!usuario) return;
    if (bloques.length === 0) {
      toast.error("Debe haber al menos un bloque");
      return;
    }

    setGuardando(true);
    try {
      await actualizarSolicitud(
        solicitud!.folio,
        { bloques },
        { uid: usuario.uid, nombre: usuario.nombre }
      );
      toast.success("Bloques actualizados");
      onSaved();
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error("Error al guardar: " + (e.message || "desconocido"));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Editar · {solicitud.folio}
            </h2>
            <p className="text-xs text-slate-500">
              Ediciones previas: {solicitud.ediciones ?? 0}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Datos empleado — solo lectura */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Datos del empleado
              </h3>
              <span className="text-xs text-slate-400 italic">Solo lectura</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div className="col-span-2">
                <span className="text-xs font-semibold text-slate-500">Nombre completo:</span>
                <p className="text-slate-900 font-medium">{solicitud.nombreCompleto}</p>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">No. Empleado:</span>
                <p className="text-slate-900">{solicitud.noEmpleado}</p>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">Departamento:</span>
                <p className="text-slate-900">{solicitud.departamento}</p>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">Turno:</span>
                <p className="text-slate-900">{solicitud.turno}</p>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">Puesto:</span>
                <p className="text-slate-900">{solicitud.puesto}</p>
              </div>
              <div className="col-span-2">
                <span className="text-xs font-semibold text-slate-500">Categoría:</span>
                <p className="text-slate-900">{solicitud.categoria}</p>
              </div>
            </div>
          </div>

          {/* Bloques */}
          {bloques.map((b, idx) => (
            <div key={idx} className="border border-slate-200 rounded-xl p-4 relative">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Bloque #{idx + 1}
                </h3>
                {bloques.length > 1 && (
                  <button
                    onClick={() => quitarBloque(idx)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Campo label="Fecha aplicación" type="date" value={b.fechaAplicacion} onChange={(v) => actualizarBloque(idx, "fechaAplicacion", v)} />
                <div />
                <Campo label="Hora inicio" type="time" value={b.horaInicio} onChange={(v) => actualizarBloque(idx, "horaInicio", v)} />
                <Campo label="Hora fin" type="time" value={b.horaFin} onChange={(v) => actualizarBloque(idx, "horaFin", v)} />
                <Campo label="Total horas" value={b.totalHoras} onChange={(v) => actualizarBloque(idx, "totalHoras", v)} />
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Tipo día</label>
                  <select
                    value={b.tipoDia}
                    onChange={(e) => actualizarBloque(idx, "tipoDia", e.target.value as TipoDia)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                  >
                    <option value="Habil">Día Habil</option>
                    <option value="Sabado">Sábado</option>
                    <option value="Domingo">Domingo</option>
                    <option value="Festivo">Día Festivo</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Motivo</label>
                  <div className="grid grid-cols-3 gap-2">
                    {["Emergencia", "Cierre", "Auditoria"].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => actualizarBloque(idx, "motivo", m as Motivo)}
                        className={cn(
                          "px-3 py-2 rounded-lg border-2 text-xs font-semibold transition",
                          b.motivo === m
                            ? "border-brand bg-brand/5 text-brand"
                            : "border-slate-200 text-slate-600 hover:border-slate-300"
                        )}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Descripción detallada</label>
                  <textarea
                    rows={2}
                    value={b.descripcion}
                    onChange={(e) => actualizarBloque(idx, "descripcion", e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">¿Pudo haberse planeado?</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => actualizarBloque(idx, "pudoPlanearse", false)}
                      className={cn(
                        "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                        !b.pudoPlanearse
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => actualizarBloque(idx, "pudoPlanearse", true)}
                      className={cn(
                        "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                        b.pudoPlanearse
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      Sí
                    </button>
                  </div>
                </div>
                {b.pudoPlanearse && (
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Explicación</label>
                    <input
                      type="text"
                      value={b.explicacion}
                      onChange={(e) => actualizarBloque(idx, "explicacion", e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                    />
                  </div>
                )}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={agregarBloque}
            className="w-full py-3 rounded-xl border-2 border-dashed border-slate-300 text-slate-500 font-semibold hover:border-brand hover:text-brand hover:bg-brand/5 transition flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Agregar otro bloque
          </button>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition"
          >
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={guardando}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
          >
            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar cambios
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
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
      <label className="block text-xs font-semibold text-slate-600 mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
      />
    </div>
  );
}