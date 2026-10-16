import { useNavigate } from "react-router-dom";
import { Wrench, Hash, Calendar, User, Layers, AlertCircle } from "lucide-react";
import type { Equipo } from "@/lib/equipos";
import { useAuthStore } from "@/store/authStore";
import { urlOptimizada } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";

interface Props {
  equipo: Equipo & { _override?: { foto?: string } };
}

export function TarjetaEquipo({ equipo }: Props) {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();
  const baseUrl = usuario?.rol === "operador" ? "/operador" : "/supervisor";

  const vencida = esFechaVencida(equipo.fechaProximaVerificacion);

  return (
    <button
      onClick={() =>
        navigate(
          `/equipos/${equipo.tabla}/${encodeURIComponent(equipo.tag)}`
        )
      }
      className="bg-white rounded-2xl border border-slate-200 overflow-hidden text-left hover:border-brand hover:shadow-lg hover:shadow-brand/5 transition group flex flex-col h-full"
    >
      {/* Header */}
      <div className="p-4 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-3">
          {equipo._override?.foto ? (
            <img
              src={urlOptimizada(equipo._override.foto, 100, 100)}
              alt={equipo.nombre}
              className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
            />
          ) : (
            <div className="p-2 rounded-lg bg-brand/10 flex-shrink-0">
              <Wrench className="w-5 h-5 text-brand" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-slate-900 text-sm line-clamp-2 leading-tight">
              {equipo.nombre}
            </h3>
            <p className="text-xs text-slate-400 font-mono mt-1 truncate">
              {equipo.tag}
            </p>
          </div>
        </div>
      </div>

      {/* Datos */}
      <div className="p-4 space-y-2 flex-1">
        {equipo.numeroSerie && equipo.numeroSerie !== "S/N" && (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Hash className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{equipo.numeroSerie}</span>
          </div>
        )}

        {equipo.tipo && (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Layers className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{equipo.tipo}</span>
          </div>
        )}

        {equipo.frecuencia && (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Calendar className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{equipo.frecuencia}</span>
          </div>
        )}

        {equipo.ejecutante && (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <User className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{equipo.ejecutante}</span>
          </div>
        )}
      </div>

      {/* Próxima verificación */}
      <div
        className={cn(
          "px-4 py-3 border-t flex items-center justify-between gap-2",
          vencida
            ? "bg-red-50 border-red-100"
            : "bg-slate-50 border-slate-100"
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {vencida && (
            <AlertCircle className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />
          )}
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Próxima
            </p>
            <p
              className={cn(
                "text-xs font-bold truncate",
                vencida ? "text-red-700" : "text-slate-700"
              )}
              title={equipo.fechaProximaVerificacion}
            >
              {equipo.fechaProximaVerificacion || "—"}
            </p>
          </div>
        </div>
        {vencida && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white flex-shrink-0">
            VENCIDA
          </span>
        )}
      </div>
    </button>
  );
}

// ------------------------------------------------------------
function esFechaVencida(fecha: string): boolean {
  if (!fecha) return false;

  const match = fecha.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (match) {
    const dia = parseInt(match[1], 10);
    const mes = parseInt(match[2], 10) - 1;
    const anio = parseInt(match[3], 10);
    return new Date(anio, mes, dia) < new Date();
  }

  const texto = fecha.toUpperCase();
  if (
    texto.includes("DAÑAD") ||
    texto.includes("EXTRAVIAD") ||
    texto.includes("SUSTITUYE")
  ) {
    return true;
  }

  const meses = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  ];
  const mesMatch = fecha.toLowerCase().match(/^(\w+)\s+de\s+(\d{4})$/);
  if (mesMatch) {
    const mesIdx = meses.indexOf(mesMatch[1]);
    const anio = parseInt(mesMatch[2], 10);
    if (mesIdx >= 0) {
      return new Date(anio, mesIdx + 1, 0) < new Date();
    }
  }

  return false;
}