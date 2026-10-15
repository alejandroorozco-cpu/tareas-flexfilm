import { formatDuracion, formatFechaHora, formatHora } from "@/lib/tiempo";
import { cn } from "@/lib/utils";
import { textoLegibleSobre } from "@/lib/colores";
import type { Tarea, Usuario } from "@/types";
import { ChipEstatus } from "@/features/tareas/ChipEstatus";
import { Clock, User as UserIcon, CheckCircle2, XCircle } from "lucide-react";

interface Props {
  tarea: Tarea;
  usuarios: Record<string, Usuario>;
  onRegresar?: (numero: string) => void;
  puedeRegresar?: boolean;
}

export function TarjetaHistorial({
  tarea,
  usuarios,
  onRegresar,
  puedeRegresar,
}: Props) {
  const color = tarea.colorTarjeta || "#64748b";
  const colorTexto = textoLegibleSobre(color);
  const operador = usuarios[tarea.asignadoA];
  const asignador = usuarios[tarea.asignadoPor];
  const finalizador = tarea.finalizadaPor
    ? usuarios[tarea.finalizadaPor]
    : null;

  const finalizada = tarea.estatus === "finalizada";
  const cancelada = tarea.estatus === "cancelada";

  return (
    <div
      className="bg-white rounded-2xl border border-slate-200 shadow-card hover:shadow-card-hover transition-all overflow-hidden"
      style={{ borderLeft: `4px solid ${color}` }}
    >
      {/* Header */}
      <div
        className="px-4 py-2.5 flex items-center justify-between"
        style={{ backgroundColor: color, color: colorTexto }}
      >
        <span className="font-mono font-bold text-sm">{tarea.numero}</span>
        <div className="flex items-center gap-2">
          {finalizada && <CheckCircle2 className="w-4 h-4" />}
          {cancelada && <XCircle className="w-4 h-4" />}
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">
            {tarea.montacargas}
          </span>
        </div>
      </div>

      {/* Cuerpo */}
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-sm text-slate-900 leading-snug line-clamp-2">
            {tarea.titulo}
          </h3>
          <ChipEstatus estatus={tarea.estatus} />
        </div>

        {tarea.descripcion && (
          <p className="text-xs text-slate-500 line-clamp-2">
            {tarea.descripcion}
          </p>
        )}

        {/* Duración grande */}
        <div className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-50">
          <Clock className="w-4 h-4 text-slate-500" />
          <span className="font-mono text-lg font-bold text-slate-800 tabular-nums">
            {formatDuracion(tarea.tiempoAcumuladoMs)}
          </span>
        </div>

        {/* Metadata */}
        <div className="space-y-1.5 text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            <UserIcon className="w-3 h-3 shrink-0" />
            <span className="font-medium text-slate-700">
              {operador?.nombre ?? "—"}
            </span>
            <span className="text-slate-400">·</span>
            <span>{tarea.montacargas}</span>
          </div>

          {!tarea.autoasignada && asignador && (
            <div className="text-slate-400">
              Asignó: <span className="text-slate-600">{asignador.nombre}</span>
            </div>
          )}
          {tarea.autoasignada && (
            <div className="text-brand font-semibold">Autoasignada</div>
          )}

          {finalizador && finalizada && (
            <div className="text-slate-400">
              Finalizó:{" "}
              <span className="text-green-700 font-medium">
                {finalizador.nombre}
              </span>
            </div>
          )}

          {cancelada && (
            <div className="text-red-600 font-semibold">Cancelada</div>
          )}

          <div className="flex justify-between text-slate-400 pt-1">
            <span>Inicio: {formatHora(tarea.iniciadaEn)}</span>
            <span>Fin: {formatHora(tarea.finalizadaEn)}</span>
          </div>
          <div className="text-slate-400 text-[11px]">
            {formatFechaHora(tarea.creadaEn)}
          </div>
        </div>

        {/* Boton regresar a activas (solo supervisor/admin) */}
        {puedeRegresar && onRegresar && (
          <button
            onClick={() => onRegresar(tarea.numero)}
            className={cn(
              "w-full py-2 rounded-lg text-xs font-semibold transition",
              "border border-slate-300 text-slate-600 hover:border-brand hover:text-brand hover:bg-brand/5"
            )}
          >
            Regresar a tareas activas
          </button>
        )}
      </div>
    </div>
  );
}
