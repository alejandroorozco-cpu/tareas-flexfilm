import { useEffect, useState } from "react";
import { Coffee, AlertCircle } from "lucide-react";
import { useUsuarios } from "@/hooks/useUsuarios";
import { minutosRestantes } from "@/lib/tiempo";
import { cn } from "@/lib/utils";

/**
 * Chip en el header que muestra cuantos operadores estan en comida
 * y alerta si alguno paso el umbral de 40 min sin volver.
 */
export function ChipComidaGlobal() {
  const { usuarios } = useUsuarios();
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const enComida = Object.values(usuarios).filter(
    (u) => u.estatus === "comida"
  );
  const noVolvieron = Object.values(usuarios).filter(
    (u) => u.estatus === "no_volvio"
  );

  if (enComida.length === 0 && noVolvieron.length === 0) return null;

  if (noVolvieron.length > 0) {
    return (
      <div className="relative group">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-100 text-red-700 text-sm font-semibold animate-pulse-soft">
          <AlertCircle className="w-4 h-4" />
          <span>{noVolvieron.length} sin volver</span>
        </div>
        <div className="absolute right-0 top-full mt-1 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-3 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition z-50">
          <div className="text-xs font-bold text-slate-700 mb-2">
            Operadores sin volver:
          </div>
          {noVolvieron.map((u) => (
            <div key={u.uid} className="text-sm text-slate-600 py-1">
              {u.nombre}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative group">
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-700 text-sm font-semibold">
        <Coffee className="w-4 h-4" />
        <span>{enComida.length} en comida</span>
      </div>
      <div className="absolute right-0 top-full mt-1 w-72 bg-white border border-slate-200 rounded-xl shadow-lg p-3 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition z-50">
        <div className="text-xs font-bold text-slate-700 mb-2">
          En comida ahora:
        </div>
        {enComida.map((u) => {
          const min = minutosRestantes(u.comidaFin);
          const pasado = min <= 0;
          return (
            <div
              key={u.uid}
              className="flex items-center justify-between text-sm py-1"
            >
              <span className="text-slate-600">{u.nombre}</span>
              <span
                className={cn(
                  "font-mono font-semibold text-xs",
                  pasado ? "text-red-600" : "text-amber-700"
                )}
              >
                {pasado ? "pasado" : min + "m"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
