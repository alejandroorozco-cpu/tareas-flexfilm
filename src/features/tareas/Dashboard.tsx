import { cn } from "@/lib/utils";
import type { Tarea, Usuario } from "@/types";
import {
  ClipboardList,
  Play,
  Pause,
  CheckCircle2,
  Clock,
  TrendingUp,
} from "lucide-react";
import { useMetricas } from "@/hooks/useMetricas";

export type FiltroTareas =
  | "todas"
  | "pendiente"
  | "en_ejecucion"
  | "pausada"
  | "finalizada";

interface Props {
  tareas: Tarea[];
  usuarios?: Record<string, Usuario>;
  filtroActivo: FiltroTareas;
  onFiltroChange: (f: FiltroTareas) => void;
}

export function Dashboard({
  tareas,
  usuarios = {},
  filtroActivo,
  onFiltroChange,
}: Props) {
  const metricas = useMetricas(tareas, usuarios);

  const cards: {
    key: FiltroTareas;
    label: string;
    valor: number;
    icon: typeof ClipboardList;
    gradient: string;
    iconBg: string;
    textColor: string;
  }[] = [
    {
      key: "todas",
      label: "Hoy",
      valor: metricas.tareasHoy,
      icon: ClipboardList,
      gradient: "from-slate-50 to-white",
      iconBg: "bg-slate-100",
      textColor: "text-slate-700",
    },
    {
      key: "en_ejecucion",
      label: "En ejecucion",
      valor: metricas.enEjecucion,
      icon: Play,
      gradient: "from-blue-50 to-white",
      iconBg: "bg-blue-100",
      textColor: "text-blue-700",
    },
    {
      key: "pausada",
      label: "Pausadas",
      valor: metricas.pausadas,
      icon: Pause,
      gradient: "from-amber-50 to-white",
      iconBg: "bg-amber-100",
      textColor: "text-amber-700",
    },
    {
      key: "finalizada",
      label: "Finalizadas",
      valor: metricas.finalizadasHoy,
      icon: CheckCircle2,
      gradient: "from-green-50 to-white",
      iconBg: "bg-green-100",
      textColor: "text-green-700",
    },
    {
      key: "pendiente",
      label: "Pendientes",
      valor: metricas.pendientes,
      icon: Clock,
      gradient: "from-slate-50 to-white",
      iconBg: "bg-slate-100",
      textColor: "text-slate-700",
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {cards.map((c) => {
        const Icon = c.icon;
        const activo = filtroActivo === c.key;
        return (
          <button
            key={c.key}
            onClick={() => onFiltroChange(c.key)}
            className={cn(
              "group relative rounded-2xl p-4 border-2 text-left transition-all overflow-hidden",
              "bg-gradient-to-br",
              c.gradient,
              activo
                ? "border-brand shadow-md shadow-brand/10 -translate-y-0.5"
                : "border-slate-200 hover:border-slate-300 hover:shadow-card-hover hover:-translate-y-0.5"
            )}
          >
            <div className="flex items-start justify-between mb-3">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                {c.label}
              </span>
              <div
                className={cn(
                  "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110",
                  c.iconBg
                )}
              >
                <Icon className={cn("w-4 h-4", c.textColor)} />
              </div>
            </div>
            <div
              className={cn(
                "text-3xl font-extrabold tabular-nums leading-none",
                c.textColor
              )}
            >
              {c.valor}
            </div>
            {activo && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function ResumenRapido({ tareas }: { tareas: Tarea[] }) {
  const totalMs = tareas.reduce((acc, t) => acc + t.tiempoAcumuladoMs, 0);
  const horas = Math.floor(totalMs / 3600000);
  const min = Math.floor((totalMs % 3600000) / 60000);

  return (
    <div className="flex items-center gap-3 bg-gradient-to-br from-brand/5 to-white border border-brand/10 rounded-2xl p-4">
      <div className="w-10 h-10 rounded-xl bg-brand/10 flex items-center justify-center">
        <TrendingUp className="w-5 h-5 text-brand" />
      </div>
      <div>
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
          Tiempo total hoy
        </div>
        <div className="text-xl font-bold text-slate-900 tabular-nums">
          {horas}h {min}m
        </div>
      </div>
    </div>
  );
}
