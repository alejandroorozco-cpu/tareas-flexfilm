import { useState } from "react";
import { X, Save, Loader2, Plus, Trash2, FileText } from "lucide-react";
import { toast } from "sonner";
import { editarEquipo } from "@/lib/equiposOverrides";
import type { Equipo, TablaEquipo } from "@/lib/equipos";
import { SubirFoto } from "@/components/SubirFoto";
import { urlOptimizada } from "@/lib/cloudinary";
import { useAuthStore } from "@/store/authStore";

interface Props {
  equipo: (Equipo & { _override?: any }) | null;
  tabla: TablaEquipo;
  onClose: () => void;
  onGuardado: () => void;
}

export function ModalEditarEquipo({ equipo, tabla, onClose, onGuardado }: Props) {
  const { usuario } = useAuthStore();
  const [guardando, setGuardando] = useState(false);
  const [nuevoCertificado, setNuevoCertificado] = useState<string | null>(null);

  const [form, setForm] = useState({
    nombre: equipo?.nombre || "",
    numeroSerie: equipo?.numeroSerie || "",
    tipo: equipo?.tipo || "",
    alcanceMedicion: equipo?.alcanceMedicion || "",
    exactitudRequerida: equipo?.exactitudRequerida || "",
    efectosLocales: equipo?.efectosLocales || "",
    efectosFinales: equipo?.efectosFinales || "",
    frecuencia: equipo?.frecuencia || "",
    justificacion: equipo?.justificacion || "",
    ejecutante: equipo?.ejecutante || "",
    fechaVerificacion: equipo?.fechaVerificacion || "",
    fechaProximaVerificacion: equipo?.fechaProximaVerificacion || "",
    referencia: equipo?.referencia || "",
  });

  const [foto, setFoto] = useState<string | null>(equipo?._override?.foto || null);
  const [certificados, setCertificados] = useState<string[]>(
    equipo?._override?.certificados || []
  );

  if (!equipo) return null;

  function set(campo: keyof typeof form, valor: string) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  function agregarCertificado() {
    if (!nuevoCertificado) {
      toast.error("Sube primero una imagen");
      return;
    }
    setCertificados([...certificados, nuevoCertificado]);
    setNuevoCertificado(null);
  }

  function quitarCertificado(idx: number) {
    setCertificados(certificados.filter((_, i) => i !== idx));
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
        equipo!.tag,
        {
          ...form,
          ...({ foto, certificados } as any),
        } as any,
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
        <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Foto */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
            <SubirFoto
              valor={foto}
              onChange={(url) => setFoto(url)}
              carpeta="equipos"
              label="Foto del equipo"
            />
          </div>

          {/* Datos */}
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
                      onClick={() => quitarCertificado(idx)}
                      className="absolute top-1 right-1 p-1 rounded-lg bg-red-500 text-white opacity-0 group-hover:opacity-100 transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {nuevoCertificado ? (
              <div className="flex items-center gap-2">
                <img
                  src={nuevoCertificado}
                  alt="Nuevo certificado"
                  className="w-20 h-20 object-cover rounded-lg border border-slate-200"
                />
                <button
                  type="button"
                  onClick={agregarCertificado}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand-dark transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
                <button
                  type="button"
                  onClick={() => setNuevoCertificado(null)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <SubirFoto
                valor={null}
                onChange={(url) => url && setNuevoCertificado(url)}
                carpeta="equipos/certificados"
                label="Subir certificado"
              />
            )}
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