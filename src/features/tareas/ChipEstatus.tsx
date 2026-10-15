import type { EstatusTarea } from "@/types";
import { cn } from "@/lib/utils";

const ESTILOS: Record<EstatusTarea, { label: string; classes: string }> = {
  pendiente: { label: "Pendiente", classes: "bg-slate-100 text-slate-700 border-slate-200" },
  en_ejecucion: { label: "En ejecución", classes: "bg-blue-100 text-blue-700 border-blue-200" },
  pausada: { label: "Pausada", classes: "bg-amber-100 text-amber-700 border-amber-200" },
  finalizada: { label: "Finalizada", classes: "bg-green-100 text-green-700 border-green-200" },
  cancelada: { label: "Cancelada", classes: "bg-red-100 text-red-700 border-red-200" },
};

export function ChipEstatus({ estatus }: { estatus: EstatusTarea }) {
  const e = ESTILOS[estatus];
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
        e.classes
      )}
    >
      {e.label}
    </span>
  );
}
