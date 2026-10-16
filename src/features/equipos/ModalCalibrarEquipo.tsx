import { useState } from "react";
import { X, Save, Loader2, MapPin, Plus, Trash2, FileText, Calendar } from "lucide-react";
import { toast } from "sonner";
import {
  registrarCalibracion,
  calcularProximaFecha,
  editarEquipo,
} from "@/lib/equiposOverrides";
import type { Equipo, TablaEquipo } from "@/lib/equipos";
import { SubirFoto } from "@/components/SubirFoto";
import { urlOptimizada } from "@/lib/cloudinary";
import { useAuthStore } from "@/store/authStore";

interface Props {
  equipo: Equipo & { _override?: any };
  tabla: TablaEquipo;
  onClose: () => void;
  onGuardado: () => void;
}

const HOY = new Date().toISOString().split("T")[0];

export function ModalCalibrarEquipo({ equipo, tabla, onClose, onGuardado }: Props) {
  const { usuario } = useAuthStore();
  const [guardando, setGuardando] = useState(false);

  const [form, setForm] = useState({
    fecha: HOY,
    tecnico: usuario?.nombre ?? "",
    resultado: "aprobado" as "aprobado" | "condicional" | "rechazado",
    notas: "",
  });

  const [foto, setFoto] = useState<string | null>(null);
  const [certificados, setCertificados] = useState<string[]>([]);

  const proximaFecha = calcularProximaFecha(form.fecha, equipo.frecuencia || "Anual");

  function set(campo: keyof typeof form, valor: any) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  async function guardar() {
    if (!usuario) return;

    if (!form.fecha) {
      toast.error("Falta la fecha");
      return;
    }
    if (!form.tecnico.trim()) {
      toast.error("Falta el técnico");
      return;
    }

    setGuardando(true);
    try {
      // 1. Registrar la calibración en el historial
      await registrarCalibracion(
        tabla,
        equipo.tag,
        {
          fecha: form.fecha,
          tecnico: form.tecnico.trim(),
          resultado: form.resultado,
          notas: form.notas.trim() || undefined,
          foto: foto || undefined,
          certificados: certificados.length > 0 ? certificados : undefined,
        },
        { uid: usuario.uid, nombre: usuario.nombre }
      );

      // 2. Actualizar fechaProximaVerificacion
      await editarEquipo(
        tabla,
        equipo.tag,
        {
          fechaVerificacion: form.fecha,
          fechaProximaVerificacion: proximaFecha,
        } as any,
        { uid: usuario.uid, nombre: usuario.nombre }
      );

      toast.success("Calibración registrada");
      onGuardado();
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error("Error: " + (e.message || "desconocido"));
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
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-green-100">
              <Calendar className="w-5 h-5 text-green-700" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Registrar calibración
              </h2>
              <p className="text-xs text-slate-500 font-mono truncate max-w-md">
                {equipo.tag}
              </p>
            </div>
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
          {/* Fechas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Campo
              label="Fecha de calibración *"
              type="date"
              value={form.fecha}
              onChange={(v) => set("fecha", v)}
            />
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Próxima calibración (auto)
              </label>
              <div className="px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-mono">
                {proximaFecha || "—"}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Frecuencia: {equipo.frecuencia || "Anual"}
              </p>
            </div>
          </div>

          {/* Técnico + Resultado */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Campo
              label="Técnico *"
              value={form.tecnico}
              onChange={(v) => set("tecnico", v)}
            />
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Resultado
              </label>
              <select
                value={form.resultado}
                onChange={(e) => set("resultado", e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              >
                <option value="aprobado">Aprobado</option>
                <option value="condicional">Condicional</option>
                <option value="rechazado">Rechazado</option>
              </select>
            </div>
          </div>

          {/* Notas */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Notas / Observaciones
            </label>
            <textarea
              rows={3}
              value={form.notas}
              onChange={(e) => set("notas", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none"
              placeholder="Observaciones adicionales..."
            />
          </div>

          {/* Foto */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
            <SubirFoto
              valor={foto}
              onChange={(url) => setFoto(url)}
              carpeta="equipos/calibraciones"
              label="Foto de la calibración"
            />
          </div>

          {/* Certificados */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Certificados ({certificados.length})
            </h3>

            {certificados.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {certificados.map((url, idx) => (
                  <div key={idx} className="relative group">
                    <img
                      src={urlOptimizada(url, 400, 400)}
                      alt={`Certificado ${idx + 1}`}
                      className="w-full h-24 object-cover rounded-lg border border-slate-200 cursor-pointer"
                      onClick={() => window.open(url, "_blank")}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCertificados(certificados.filter((_, i) => i !== idx))
                      }
                      className="absolute top-1 right-1 p-1 rounded-lg bg-red-500 text-white opacity-0 group-hover:opacity-100 transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <SubirFoto
              valor={null}
              onChange={(url) => {
                if (url) {
                  setCertificados((prev) => [...prev, url]);
                  toast.success("Certificado agregado");
                }
              }}
              carpeta="equipos/calibraciones/certificados"
              label="Subir certificado"
            />
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
            Al guardar, se agregará al historial de calibraciones y se actualizará la próxima fecha automáticamente.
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
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold shadow-lg shadow-green-600/20 hover:bg-green-700 transition disabled:opacity-50"
          >
            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Registrar calibración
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
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
      />
    </div>
  );
}