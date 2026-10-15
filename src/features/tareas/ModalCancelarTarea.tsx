import { useState } from "react";
import { toast } from "sonner";
import { Loader2, XCircle, AlertTriangle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { doc, updateDoc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Tarea } from "@/types";

interface Props {
  tarea: Tarea | null;
  uidActual: string;
  onCerrar: () => void;
}

export function ModalCancelarTarea({ tarea, uidActual, onCerrar }: Props) {
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (!tarea) return null;

  async function handleCancelar() {
    if (motivo.trim().length < 5) {
      toast.error("El motivo debe tener minimo 5 caracteres");
      return;
    }

    setEnviando(true);
    try {
      const refActiva = doc(db, "tareas_activas", tarea!.numero);
      const refHistorico = doc(db, "tareas_historico", tarea!.numero);

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refActiva);
        if (!snap.exists()) throw new Error("Tarea no encontrada");
        const t = snap.data() as Tarea;

        const ahora = Date.now();
        let tiempoFinal = t.tiempoAcumuladoMs;
        if (t.estatus === "en_ejecucion" && t.ultimoInicioMs) {
          tiempoFinal += ahora - t.ultimoInicioMs;
        }

        const cancelada: Tarea = {
          ...t,
          estatus: "cancelada",
          canceladaPor: uidActual,
          motivoCancelacion: motivo.trim(),
          finalizadaEn: ahora,
          tiempoAcumuladoMs: tiempoFinal,
          ultimoInicioMs: null,
        };

        tx.set(refHistorico, cancelada);
        tx.delete(refActiva);
      });

      toast.success("Tarea " + tarea!.numero + " cancelada");
      setMotivo("");
      onCerrar();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al cancelar");
    } finally {
      setEnviando(false);
    }
  }

  function handleCerrar() {
    if (enviando) return;
    setMotivo("");
    onCerrar();
  }

  return (
    <Modal
      abierto={!!tarea}
      onCerrar={handleCerrar}
      titulo={"Cancelar " + tarea.numero}
      subtitulo={tarea.titulo}
      ancho="md"
    >
      <div className="p-6 space-y-4">
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs text-red-800">
            Esta accion <b>mueve la tarea al historial como cancelada</b>. No se
            puede deshacer desde aqui.
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Motivo de cancelacion <span className="text-red-500">*</span>
          </label>
          <textarea
            rows={4}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Tarea duplicada, cambio de prioridad, error de asignacion..."
            autoFocus
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-400 resize-none"
          />
          <div className="text-xs text-slate-400 mt-1">
            {motivo.length} caracteres (minimo 5)
          </div>
        </div>

        <div className="flex gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleCerrar}
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
          >
            Volver
          </button>
          <button
            type="button"
            onClick={handleCancelar}
            disabled={enviando || motivo.trim().length < 5}
            className="flex-1 py-2.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <XCircle className="w-4 h-4" />
            )}
            Cancelar tarea
          </button>
        </div>
      </div>
    </Modal>
  );
}
