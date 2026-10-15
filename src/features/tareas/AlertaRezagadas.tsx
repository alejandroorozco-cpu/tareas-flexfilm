import { useState } from "react";
import { formatDuracion } from "@/lib/tiempo";
import type { Tarea, Usuario } from "@/types";
import { AlertTriangle, Clock, ChevronDown, ChevronUp } from "lucide-react";

interface Props {
  tareas: Tarea[];
  usuarios: Record<string, Usuario>;
}

export function AlertaRezagadas({ tareas, usuarios }: Props) {
  const [expandido, setExpandido] = useState(false);

  if (tareas.length === 0) return null;

  const ahora = Date.now();
  const visibles = expandido ? tareas : tareas.slice(0, 3);
  const restantes = tareas.length - 3;

  return (
    <div className="bg-orange-50 border-2 border-orange-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5 text-orange-600" />
        </div>
        <div className="flex-1">
          <div className="font-bold text-orange-800">
            {tareas.length === 1
              ? "1 tarea rezagada"
              : tareas.length + " tareas rezagadas"}
          </div>
          <div className="text-sm text-orange-700 mt-0.5">
            Llevan demasiado tiempo sin avanzar. Revisa si necesitan atencion.
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {visibles.map((t) => {
          const operador = usuarios[t.asignadoA];
          const referencia = t.ultimoInicioMs ?? t.creadaEn;
          const tiempo = ahora - referencia;
          return (
            <div
              key={t.numero}
              className="flex items-center justify-between gap-3 bg-white rounded-xl p-3 border border-orange-100"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono font-bold text-sm text-orange-700 shrink-0">
                  {t.numero}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {t.titulo}
                  </div>
                  <div className="text-xs text-slate-500">
                    {operador?.nombre ?? "—"} · {t.estatus}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-orange-700 shrink-0">
                <Clock className="w-3.5 h-3.5" />
                <span className="font-mono text-sm font-bold tabular-nums">
                  {formatDuracion(tiempo)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {tareas.length > 3 && (
        <button
          onClick={() => setExpandido(!expandido)}
          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold text-orange-700 hover:bg-orange-100 transition"
        >
          {expandido ? (
            <>
              <ChevronUp className="w-4 h-4" />
              Ver menos
            </>
          ) : (
            <>
              <ChevronDown className="w-4 h-4" />
              Ver {restantes} mas
            </>
          )}
        </button>
      )}
    </div>
  );
}
