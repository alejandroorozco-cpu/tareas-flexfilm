import { useState } from "react";
import { X, Trash2, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import type { SolicitudTiempoExtra } from "@/lib/tiempoExtra";
import { eliminarSolicitud } from "@/lib/tiempoExtra";
import { useAuthStore } from "@/store/authStore";

interface Props {
  solicitud: SolicitudTiempoExtra | null;
  onClose: () => void;
  onDeleted: () => void;
}

export function ModalEliminarSolicitud({ solicitud, onClose, onDeleted }: Props) {
  const { usuario } = useAuthStore();
  const [eliminando, setEliminando] = useState(false);

  if (!solicitud) return null;

  async function eliminar() {
    if (!usuario) return;
    setEliminando(true);
    try {
      await eliminarSolicitud(solicitud!.folio, {
        uid: usuario.uid,
        nombre: usuario.nombre,
      });
      toast.success(`Solicitud ${solicitud!.folio} eliminada`);
      onDeleted();
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error("Error al eliminar: " + (e.message || "desconocido"));
    } finally {
      setEliminando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-red-50 text-red-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Eliminar solicitud</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-3">
          <p className="text-slate-700">
            ¿Eliminar la solicitud <strong className="font-mono text-brand">{solicitud.folio}</strong>?
          </p>
          <p className="text-sm text-slate-500">
            Empleado: <strong>{solicitud.nombreCompleto}</strong> · No. {solicitud.noEmpleado}
          </p>
          <p className="text-sm text-slate-500">
            La solicitud quedará como <strong>eliminada</strong> y no aparecerá en el historial.
            No se borra de la base de datos.
          </p>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
          <button
            onClick={onClose}
            disabled={eliminando}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            onClick={eliminar}
            disabled={eliminando}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold shadow-lg shadow-red-600/20 hover:bg-red-700 transition disabled:opacity-50"
          >
            {eliminando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            Sí, eliminar
          </button>
        </div>
      </div>
    </div>
  );
}