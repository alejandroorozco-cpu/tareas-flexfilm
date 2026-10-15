import { useUsuarios } from "@/hooks/useUsuarios";
import { terminarComida } from "@/lib/firestore";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2 } from "lucide-react";

export function AlertaNoVolvieron() {
  const { usuarios } = useUsuarios();
  const noVolvieron = Object.values(usuarios).filter(
    (u) => u.estatus === "no_volvio"
  );

  if (noVolvieron.length === 0) return null;

  async function handleConfirmar(uid: string, nombre: string) {
    try {
      await terminarComida(uid);
      toast.success(nombre + " marcado como de vuelta");
    } catch (e) {
      console.error(e);
      toast.error("Error");
    }
  }

  return (
    <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
        <div className="flex-1">
          <div className="font-bold text-red-800">
            {noVolvieron.length === 1
              ? "Un operador no ha vuelto de comer"
              : noVolvieron.length + " operadores no han vuelto de comer"}
          </div>
          <div className="text-sm text-red-700 mt-0.5">
            Confirma si siguen en su hora de comida o ya regresaron.
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {noVolvieron.map((u) => (
          <div
            key={u.uid}
            className="flex items-center justify-between gap-3 bg-white rounded-xl p-3 border border-red-100"
          >
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: u.colorTarjeta }}
              >
                {u.nombre
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </div>
              <span className="font-semibold text-sm text-slate-900">
                {u.nombre}
              </span>
            </div>
            <button
              onClick={() => handleConfirmar(u.uid, u.nombre)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700 transition"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Ya volvio
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
