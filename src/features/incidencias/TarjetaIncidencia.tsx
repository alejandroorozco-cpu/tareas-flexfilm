import { formatFechaHora } from "@/lib/tiempo";
import type { Incidencia, Usuario } from "@/types";
import { ChipEstatusIncidencia, IconoGravedad } from "./ChipIncidencia";
import { User as UserIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { urlOptimizada } from "@/lib/cloudinary";

interface Props {
  incidencia: Incidencia;
  usuarios: Record<string, Usuario>;
  onCambiarEstatus: (numero: string, nuevo: "abierta" | "en_revision" | "resuelta") => void;
  puedeCambiar: boolean;
}

export function TarjetaIncidencia({
  incidencia,
  usuarios,
  onCambiarEstatus,
  puedeCambiar,
}: Props) {
  const reportero = usuarios[incidencia.reportadaPor];
  const resolutor = incidencia.resueltaPor
    ? usuarios[incidencia.resueltaPor]
    : null;

  const bordeColor = {
    baja: "border-l-green-500",
    media: "border-l-amber-500",
    alta: "border-l-red-500",
  }[incidencia.gravedad];

  return (
    <div
      className={cn(
        "bg-white rounded-2xl border border-slate-200 border-l-4 shadow-card hover:shadow-card-hover transition-all overflow-hidden flex flex-col",
        bordeColor
      )}
    >
      {incidencia.fotoUrl && (
        <button
          type="button"
          onClick={() => window.open(incidencia.fotoUrl!, "_blank")}
          className="block w-full h-44 overflow-hidden bg-slate-100 hover:opacity-95 transition"
        >
          <img
            src={urlOptimizada(incidencia.fotoUrl, 600, 400)}
            alt={incidencia.titulo}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        </button>
      )}

      <div className="p-4 space-y-3 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <IconoGravedad gravedad={incidencia.gravedad} />
            <span className="font-mono font-bold text-sm text-slate-700">
              {incidencia.numero}
            </span>
          </div>
          <ChipEstatusIncidencia estatus={incidencia.estatus} />
        </div>

        <div>
          <h3 className="font-semibold text-sm text-slate-900 leading-snug">
            {incidencia.titulo}
          </h3>
          <p className="text-xs text-slate-500 mt-1 line-clamp-3">
            {incidencia.descripcion}
          </p>
        </div>

        {incidencia.tareaRelacionada && (
          <div className="text-xs bg-slate-50 px-2 py-1 rounded inline-block">
            Tarea:{" "}
            <span className="font-mono font-bold text-slate-700">
              {incidencia.tareaRelacionada}
            </span>
          </div>
        )}

        <div className="text-xs text-slate-500 space-y-1 pt-2 border-t border-slate-100 mt-auto">
          <div className="flex items-center gap-1.5">
            <UserIcon className="w-3 h-3 shrink-0" />
            <span className="font-medium text-slate-700">
              {reportero?.nombre ?? "—"}
            </span>
          </div>
          <div className="text-slate-400 text-[11px]">
            {formatFechaHora(incidencia.creadaEn)}
          </div>
          {resolutor && incidencia.estatus === "resuelta" && (
            <div className="text-green-700">
              Resolvio: <span className="font-medium">{resolutor.nombre}</span>
            </div>
          )}
        </div>

        {puedeCambiar && incidencia.estatus !== "resuelta" && (
          <div className="flex gap-2 pt-2 border-t border-slate-100">
            {incidencia.estatus === "abierta" && (
              <button
                onClick={() =>
                  onCambiarEstatus(incidencia.numero, "en_revision")
                }
                className="flex-1 py-2 rounded-lg text-xs font-semibold bg-amber-100 text-amber-700 hover:bg-amber-200 transition"
              >
                En revision
              </button>
            )}
            <button
              onClick={() => onCambiarEstatus(incidencia.numero, "resuelta")}
              className="flex-1 py-2 rounded-lg text-xs font-semibold bg-green-100 text-green-700 hover:bg-green-200 transition"
            >
              Resuelta
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
