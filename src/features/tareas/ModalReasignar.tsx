import { useState } from "react";
import { toast } from "sonner";
import { Loader2, UserCog } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Tarea, Usuario } from "@/types";
import { cn } from "@/lib/utils";
import { textoLegibleSobre } from "@/lib/colores";

interface Props {
  tarea: Tarea | null;
  usuarios: Record<string, Usuario>;
  uidActual: string;
  onCerrar: () => void;
}

export function ModalReasignar({ tarea, usuarios, uidActual, onCerrar }: Props) {
  const [enviando, setEnviando] = useState(false);
  const [seleccionado, setSeleccionado] = useState<string>("");

  if (!tarea) return null;

  // Capturar en constantes locales para que TS no se queje
  const numeroTarea = tarea.numero;
  const asignadoPorTarea = tarea.asignadoPor;
  const asignadoATarea = tarea.asignadoA;

  const puedeReasignar = asignadoPorTarea === uidActual;

  const operadores = Object.values(usuarios).filter(
    (u) =>
      u.rol === "operador" &&
      u.estatus === "activo" &&
      u.uid !== asignadoATarea &&
      u.montacargasAsignado
  );

  async function handleReasignar() {
    if (!seleccionado) {
      toast.error("Selecciona un operador");
      return;
    }
    const nuevo = usuarios[seleccionado];
    if (!nuevo) return;

    setEnviando(true);
    try {
      await updateDoc(doc(db, "tareas_activas", numeroTarea), {
        asignadoA: nuevo.uid,
        montacargas: nuevo.montacargasAsignado,
        colorTarjeta: nuevo.colorTarjeta,
      });
      toast.success("Tarea reasignada a " + nuevo.nombre);
      onCerrar();
    } catch (e) {
      console.error(e);
      toast.error("Error al reasignar");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      abierto={!!tarea}
      onCerrar={onCerrar}
      titulo={"Reasignar " + numeroTarea}
      subtitulo={tarea.titulo}
      ancho="md"
    >
      <div className="p-6 space-y-4">
        {!puedeReasignar ? (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
            Solo el supervisor que asigno esta tarea puede reasignarla.
          </div>
        ) : (
          <>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Nuevo operador
              </label>
              {operadores.length === 0 ? (
                <div className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  No hay otros operadores disponibles con montacargas asignado.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {operadores.map((op) => (
                    <button
                      type="button"
                      key={op.uid}
                      onClick={() => setSeleccionado(op.uid)}
                      className={cn(
                        "w-full flex items-center gap-3 p-2.5 rounded-lg border-2 transition-all text-left",
                        seleccionado === op.uid
                          ? "border-brand bg-brand/5"
                          : "border-slate-200 hover:border-slate-300"
                      )}
                    >
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0"
                        style={{
                          backgroundColor: op.colorTarjeta,
                          color: textoLegibleSobre(op.colorTarjeta),
                        }}
                      >
                        {op.nombre
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-slate-900 truncate">
                          {op.nombre}
                        </div>
                        <div className="text-xs text-slate-500">
                          {op.montacargasAsignado}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onCerrar}
                disabled={enviando}
                className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleReasignar}
                disabled={enviando || !seleccionado}
                className="flex-1 py-2.5 rounded-lg bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {enviando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserCog className="w-4 h-4" />
                )}
                Reasignar
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}