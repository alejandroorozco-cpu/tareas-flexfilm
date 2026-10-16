import { useState } from "react";
import { X, Save, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { editarEquipo } from "@/lib/equiposOverrides";
import type { Equipo, TablaEquipo } from "@/lib/equipos";
import { useAuthStore } from "@/store/authStore";

interface Props {
  equipo: Equipo;
  tabla: TablaEquipo;
  onClose: () => void;
  onGuardado: () => void;
}

export function ModalEditarEquipo({ equipo, tabla, onClose, onGuardado }: Props) {
  const { usuario } = useAuthStore();
  const [guardando, setGuardando] = useState(false);

  const [form, setForm] = useState({
    nombre: equipo.nombre || "",
    numeroSerie: equipo.numeroSerie || "",
    tipo: equipo.tipo || "",
    alcanceMedicion: equipo.alcanceMedicion || "",
    exactitudRequerida: equipo.exactitudRequerida || "",
    efectosLocales: equipo.efectosLocales || "",
    efectosFinales: equipo.efectosFinales || "",
    frecuencia: equipo.frecuencia || "",
    justificacion: equipo.justificacion || "",
    ejecutante: equipo.ejecutante || "",
    fechaVerificacion: equipo.fechaVerificacion || "",
    fechaProximaVerificacion: equipo.fechaProximaVerificacion || "",
    referencia: equipo.referencia || "",
  });

  function set(campo: keyof typeof form, valor: string) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  async function guardar() {
    if (!usuario) return;

    if (!form.nombre.trim()) {
      toast.error("Falta el nombre");
      return;
    }

    setGuardando(true);
    try {
      await editarEquipo(
        tabla,
        equipo.tag,
        form as Partial<Equipo>,
        { uid: usuario.uid, nombre: usuario.nombre }
      );
      toast.success("Equipo actualizado");
      onGuardado();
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
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Editar equipo</h2>
            <p className="text-xs text-slate-500 font-mono">{equipo.tag}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Campo label="Nombre del equipo" value={form.nombre} onChange={(v) => set("nombre", v)} span2 />
            <Campo label="No. Serie" value={form.numeroSerie} onChange={(v) => set("numeroSerie", v)} />
            <Campo label="Tipo" value={form.tipo} onChange={(v) => set("tipo", v)} />
            <Campo label="Alcance de medición" value={form.alcanceMedicion} onChange={(v) => set("alcanceMedicion", v)} span2 />
            <Campo label="Exactitud requerida" value={form.exactitudRequerida} onChange={(v) => set("exactitudRequerida", v)} span2 />
            <Campo label="Efectos locales" value={form.efectosLocales} onChange={(v) => set("efectosLocales", v)} span2 />
            <Campo label="Efectos finales" value={form.efectosFinales} onChange={(v) => set("efectosFinales", v)} span2 />
            <Campo label="Frecuencia" value={form.frecuencia} onChange={(v) => set("frecuencia", v)} />
            <Campo label="Ejecutante" value={form.ejecutante} onChange={(v) => set("ejecutante", v)} />
            <Campo label="Justificación de la frecuencia" value={form.justificacion} onChange={(v) => set("justificacion", v)} span2 />
            <Campo label="Fecha de verificación" value={form.fechaVerificacion} onChange={(v) => set("fechaVerificacion", v)} />
            <Campo label="Fecha próxima verificación" value={form.fechaProximaVerificacion} onChange={(v) => set("fechaProximaVerificacion", v)} />
            <Campo label="Referencia" value={form.referencia} onChange={(v) => set("referencia", v)} span2 />
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
            Los cambios se guardan como override. El Excel oficial (FO-SGI-016) no se modifica.
          </div>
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
function Campo({
  label,
  value,
  onChange,
  span2,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  span2?: boolean;
}) {
  return (
    <div className={span2 ? "md:col-span-2" : ""}>
      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
      />
    </div>
  );
}