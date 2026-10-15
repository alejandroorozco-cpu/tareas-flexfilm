import { useState } from "react";
import { toast } from "sonner";
import { Play, Pause, CheckCircle2, Loader2, Lock } from "lucide-react";
import {
  iniciarTarea,
  pausarTarea,
  continuarTarea,
  finalizarTarea,
} from "@/lib/firestore";
import { cn } from "@/lib/utils";
import type { Tarea } from "@/types";
import { ModalFotoEvidencia } from "@/components/ModalFotoEvidencia";
import { ModalFotoEvidenciaFin } from "@/components/ModalFotoEvidenciaFin";

interface Props {
  tarea: Tarea;
  uidActual: string;
  rolActual: string;
}

export function AccionesTarea({ tarea, uidActual, rolActual }: Props) {
  const [procesando, setProcesando] = useState<string | null>(null);
  const [modal, setModal] = useState<"iniciar" | "finalizar" | null>(null);

  // ============================================================
  // Reglas de ejecucion:
  //  - Admin: puede ejecutar CUALQUIER tarea
  //  - Supervisor: SOLO tareas tipo "supervisor"
  //  - Operador: SOLO tareas tipo "montacargas"
  // ============================================================
  const puedeEjecutar =
    rolActual === "admin" ||
    (rolActual === "supervisor" && tarea.tipo === "supervisor") ||
    (rolActual === "operador" && tarea.tipo === "montacargas");

  if (!puedeEjecutar) {
    return (
      <div className="text-center text-xs text-slate-400 py-2 flex items-center justify-center gap-1.5">
        <Lock className="w-3 h-3" />
        No puedes ejecutar esta tarea
      </div>
    );
  }

  async function handlePausar() {
    setProcesando("pausar");
    try {
      await pausarTarea(tarea.numero);
      toast.success("Tarea pausada");
    } catch (e) {
      console.error(e);
      toast.error("Error");
    } finally {
      setProcesando(null);
    }
  }

  async function handleContinuar() {
    setProcesando("continuar");
    try {
      await continuarTarea(tarea.numero, {
        fotoUrl: null,
        motivoSinFoto: null,
      });
      toast.success("Tarea reanudada");
    } catch (e) {
      console.error(e);
      toast.error("Error");
    } finally {
      setProcesando(null);
    }
  }

  async function confirmarInicio(
    fotoUrl: string | null,
    motivo: string | null
  ) {
    await iniciarTarea(tarea.numero, {
      fotoUrl,
      motivoSinFoto: motivo,
    });
    toast.success("Tarea iniciada");
  }

  async function confirmarFin(
    fotos: string[],
    motivo: string | null
  ) {
    await finalizarTarea(tarea.numero, uidActual, fotos, motivo);
    toast.success("Tarea finalizada");
  }

  const btnBase =
    "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50";

  if (tarea.estatus === "pendiente") {
    return (
      <>
        <button
          onClick={() => setModal("iniciar")}
          className={cn(
            btnBase,
            "bg-brand text-white shadow-sm shadow-brand/20 hover:bg-brand-dark"
          )}
        >
          <Play className="w-4 h-4" />
          Iniciar
        </button>
        <ModalFotoEvidencia
          abierto={modal === "iniciar"}
          onCerrar={() => setModal(null)}
          titulo="Foto al iniciar"
          subtitulo={tarea.numero + " · " + tarea.titulo}
          onConfirmar={confirmarInicio}
        />
      </>
    );
  }

  if (tarea.estatus === "en_ejecucion") {
    return (
      <>
        <div className="flex gap-2">
          <button
            onClick={handlePausar}
            disabled={!!procesando}
            className={cn(
              btnBase,
              "bg-amber-500 text-white hover:bg-amber-600"
            )}
          >
            {procesando === "pausar" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Pause className="w-4 h-4" />
            )}
            Pausar
          </button>
          <button
            onClick={() => setModal("finalizar")}
            className={cn(
              btnBase,
              "bg-green-600 text-white hover:bg-green-700"
            )}
          >
            <CheckCircle2 className="w-4 h-4" />
            Finalizar
          </button>
        </div>
        <ModalFotoEvidenciaFin
          abierto={modal === "finalizar"}
          onCerrar={() => setModal(null)}
          titulo="Fotos al finalizar"
          subtitulo={tarea.numero + " · " + tarea.titulo}
          onConfirmar={confirmarFin}
        />
      </>
    );
  }

  if (tarea.estatus === "pausada") {
    return (
      <>
        <div className="flex gap-2">
          <button
            onClick={handleContinuar}
            disabled={!!procesando}
            className={cn(btnBase, "bg-brand text-white hover:bg-brand-dark")}
          >
            {procesando === "continuar" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            Continuar
          </button>
          <button
            onClick={() => setModal("finalizar")}
            className={cn(
              btnBase,
              "bg-green-600 text-white hover:bg-green-700"
            )}
          >
            <CheckCircle2 className="w-4 h-4" />
            Finalizar
          </button>
        </div>
        <ModalFotoEvidenciaFin
          abierto={modal === "finalizar"}
          onCerrar={() => setModal(null)}
          titulo="Fotos al finalizar"
          subtitulo={tarea.numero + " · " + tarea.titulo}
          onConfirmar={confirmarFin}
        />
      </>
    );
  }

  return null;
}
