import type { EstatusIncidencia, GravedadIncidencia } from "@/types";
import { cn } from "@/lib/utils";
import { AlertCircle, AlertTriangle, AlertOctagon } from "lucide-react";

const estilosEstatus: Record<EstatusIncidencia, string> = {
  abierta: "bg-red-100 text-red-700 border-red-200",
  en_revision: "bg-amber-100 text-amber-700 border-amber-200",
  resuelta: "bg-green-100 text-green-700 border-green-200",
};

const labelsEstatus: Record<EstatusIncidencia, string> = {
  abierta: "Abierta",
  en_revision: "En revision",
  resuelta: "Resuelta",
};

export function ChipEstatusIncidencia({ estatus }: { estatus: EstatusIncidencia }) {
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
        estilosEstatus[estatus]
      )}
    >
      {labelsEstatus[estatus]}
    </span>
  );
}

const iconosGravedad: Record<GravedadIncidencia, typeof AlertCircle> = {
  baja: AlertCircle,
  media: AlertTriangle,
  alta: AlertOctagon,
};

const estilosGravedad: Record<GravedadIncidencia, string> = {
  baja: "text-green-600",
  media: "text-amber-600",
  alta: "text-red-600",
};

export function IconoGravedad({ gravedad }: { gravedad: GravedadIncidencia }) {
  const Icon = iconosGravedad[gravedad];
  return <Icon className={cn("w-4 h-4", estilosGravedad[gravedad])} />;
}
