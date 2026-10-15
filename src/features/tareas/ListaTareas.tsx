import { useMemo } from "react";
import type { Tarea, Usuario } from "@/types";
import { TarjetaTarea } from "./TarjetaTarea";
import type { FiltroTareas } from "./Dashboard";
import { PackageOpen, Sparkles } from "lucide-react";

interface Props {
  tareas: Tarea[];
  usuarios: Record<string, Usuario>;
  filtro: FiltroTareas;
}

export function ListaTareas({ tareas, usuarios, filtro }: Props) {
  const filtradas = useMemo(() => {
    if (filtro === "todas") return tareas;
    return tareas.filter((t) => t.estatus === filtro);
  }, [tareas, filtro]);

  if (filtradas.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-4">
          <PackageOpen className="w-8 h-8 text-slate-300" />
        </div>
        <p className="text-slate-700 font-semibold text-lg">
          No hay tareas para mostrar
        </p>
        <p className="text-slate-400 text-sm mt-1 max-w-xs mx-auto">
          {filtro === "todas"
            ? "Cuando crees la primera tarea aparecerá aquí automáticamente."
            : "Prueba seleccionando otro filtro en el panel superior."}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-fade-in">
      {filtradas.map((t) => (
        <TarjetaTarea
          key={t.numero}
          tarea={t}
          operador={usuarios[t.asignadoA]}
          asignador={usuarios[t.asignadoPor]}
        />
      ))}
    </div>
  );
}
