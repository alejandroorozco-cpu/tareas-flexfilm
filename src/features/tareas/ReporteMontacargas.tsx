import { useMemo } from "react";
import { formatDuracion } from "@/lib/tiempo";
import { cn } from "@/lib/utils";
import {
  Truck,
  Clock,
  AlertTriangle,
  TrendingUp,
  Activity,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useState } from "react";
import type { Tarea, Usuario } from "@/types";

interface Props {
  tareas: Tarea[];
  usuarios: Record<string, Usuario>;
}

interface FilaMonta {
  montacargas: string;
  operadores: Set<string>;
  total: number;
  tiempoTotalMs: number;
  tiempoPromedioMs: number;
  largas: Tarea[]; // tareas > 1h
}

const UMBRAL_LARGA_MS = 60 * 60 * 1000; // 1 hora

export function ReporteMontacargas({ tareas, usuarios }: Props) {
  const [expandido, setExpandido] = useState<string | null>(null);

  const filas = useMemo<FilaMonta[]>(() => {
    const mapa = new Map<string, FilaMonta>();

    tareas.forEach((t) => {
      const key = t.montacargas || "Sin asignar";
      if (!mapa.has(key)) {
        mapa.set(key, {
          montacargas: key,
          operadores: new Set(),
          total: 0,
          tiempoTotalMs: 0,
          tiempoPromedioMs: 0,
          largas: [],
        });
      }
      const f = mapa.get(key)!;
      f.total++;
      f.tiempoTotalMs += t.tiempoAcumuladoMs;
      if (t.asignadoA) f.operadores.add(t.asignadoA);
      if (t.tiempoAcumuladoMs >= UMBRAL_LARGA_MS) {
        f.largas.push(t);
      }
    });

    return Array.from(mapa.values())
      .map((f) => ({
        ...f,
        tiempoPromedioMs: f.total > 0 ? f.tiempoTotalMs / f.total : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [tareas]);

  const totalTareas = tareas.length;
  const totalLargas = filas.reduce((acc, f) => acc + f.largas.length, 0);
  const montaMasActivo =
    filas.length > 0 ? filas[0].montacargas : null;

  if (filas.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <Truck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <p className="text-slate-700 font-semibold">
          No hay actividades registradas
        </p>
        <p className="text-slate-400 text-sm mt-1">
          Cuando los montacargas hagan tareas aparecerán aquí.
        </p>
      </div>
    );
  }

  const maxTotal = Math.max(...filas.map((f) => f.total));

  return (
    <div className="space-y-4">
      {/* KPIs del reporte */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Montacargas activos
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {filas.length}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Total actividades
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {totalTareas}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Mas activo
          </div>
          <div className="text-base font-bold text-brand font-mono">
            {montaMasActivo ?? "—"}
          </div>
        </div>
        <div
          className={cn(
            "rounded-xl border p-3",
            totalLargas > 0
              ? "bg-red-50 border-red-200"
              : "bg-white border-slate-200"
          )}
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-red-700">
            Tareas &gt; 1 hora
          </div>
          <div
            className={cn(
              "text-2xl font-bold tabular-nums",
              totalLargas > 0 ? "text-red-600" : "text-slate-900"
            )}
          >
            {totalLargas}
          </div>
        </div>
      </div>

      {/* Tabla por montacargas */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
          <Activity className="w-4 h-4 text-slate-400" />
          <h3 className="font-bold text-slate-700 text-sm">
            Actividades por montacargas
          </h3>
        </div>

        {/* Header tabla (desktop) */}
        <div className="hidden lg:grid grid-cols-[160px,80px,140px,140px,120px,60px] gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          <div>Montacargas</div>
          <div className="text-center">Tareas</div>
          <div className="text-right">Tiempo total</div>
          <div className="text-right">Promedio</div>
          <div className="text-center">Largas &gt; 1h</div>
          <div className="text-center">Ver</div>
        </div>

        <div className="divide-y divide-slate-100">
          {filas.map((f) => {
            const operadoresArr = Array.from(f.operadores)
              .map((uid) => usuarios[uid]?.nombre ?? "—")
              .slice(0, 3);
            const restantes = f.operadores.size - 3;
            const abierto = expandido === f.montacargas;

            return (
              <div key={f.montacargas}>
                <div
                  className={cn(
                    "grid grid-cols-1 lg:grid-cols-[160px,80px,140px,140px,120px,60px] gap-3 px-4 py-3 items-center transition",
                    abierto ? "bg-brand/5" : "hover:bg-slate-50"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-brand/10 flex items-center justify-center shrink-0">
                      <Truck className="w-4 h-4 text-brand" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-sm text-slate-900">
                        {f.montacargas}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {operadoresArr.join(", ")}
                        {restantes > 0 ? ` +${restantes}` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="text-center">
                    <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {f.total}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatDuracion(f.tiempoTotalMs)}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-mono text-sm text-slate-600 tabular-nums">
                      {formatDuracion(f.tiempoPromedioMs)}
                    </div>
                  </div>

                  <div className="text-center">
                    {f.largas.length > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-bold">
                        <AlertTriangle className="w-3 h-3" />
                        {f.largas.length}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">0</span>
                    )}
                  </div>

                  <div className="text-center">
                    <button
                      onClick={() =>
                        setExpandido(abierto ? null : f.montacargas)
                      }
                      className={cn(
                        "p-1.5 rounded-lg transition",
                        abierto
                          ? "bg-brand/10 text-brand"
                          : "text-slate-400 hover:text-brand hover:bg-brand/10"
                      )}
                      title={abierto ? "Cerrar" : "Ver tareas largas"}
                    >
                      {abierto ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Detalle de tareas largas */}
                {abierto && (
                  <div className="bg-slate-50 border-t border-slate-200 px-4 py-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-red-700 mb-2 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Tareas que duraron mas de 1 hora ({f.largas.length})
                    </div>
                    {f.largas.length === 0 ? (
                      <p className="text-sm text-slate-500 italic">
                        Ninguna tarea excedio 1 hora en este montacargas.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {f.largas.map((t) => (
                          <div
                            key={t.numero}
                            className="flex items-center justify-between gap-3 bg-white rounded-lg p-2 border border-red-100"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-xs font-bold text-red-700 shrink-0">
                                {t.numero}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm text-slate-900 truncate">
                                  {t.titulo}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {usuarios[t.asignadoA]?.nombre ?? "—"}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 text-red-700 shrink-0">
                              <Clock className="w-3 h-3" />
                              <span className="font-mono text-xs font-bold">
                                {formatDuracion(t.tiempoAcumuladoMs)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Grafico de barras */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-slate-400" />
          <h3 className="font-bold text-slate-900 text-sm">
            Comparativa de actividades
          </h3>
        </div>
        <div className="space-y-3">
          {filas.map((f) => {
            const pct = (f.total / maxTotal) * 100;
            return (
              <div key={f.montacargas}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-mono font-semibold text-slate-700">
                    {f.montacargas}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-mono text-[10px]">
                      {formatDuracion(f.tiempoTotalMs)}
                    </span>
                    <span className="font-bold text-slate-700 tabular-nums w-6 text-right">
                      {f.total}
                    </span>
                  </div>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-brand transition-all"
                    style={{ width: pct + "%" }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
