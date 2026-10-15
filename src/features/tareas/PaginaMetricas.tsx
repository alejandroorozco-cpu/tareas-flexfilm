import { useTareasActivas } from "@/hooks/useTareasActivas";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useHistorialPaginado } from "@/hooks/useHistorialPaginado";
import { useMetricas } from "@/hooks/useMetricas";
import { AlertaRezagadas } from "./AlertaRezagadas";
import { ReporteMontacargas } from "./ReporteMontacargas";
import { formatDuracion } from "@/lib/tiempo";
import { cn } from "@/lib/utils";
import {
  Loader2,
  TrendingUp,
  Clock,
  CheckCircle2,
  User as UserIcon,
  Award,
  BarChart3,
  AlertTriangle,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export function PaginaMetricas() {
  const { tareas, cargando: cargandoTareas } = useTareasActivas();
  const { usuarios, cargando: cargandoUsuarios } = useUsuarios();
  const { items: historial, cargarMas } = useHistorialPaginado();
  const [rangoDias, setRangoDias] = useState<1 | 7 | 30>(1);

  useEffect(() => {
    cargarMas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const historialRango = useMemo(() => {
    const limite =
      Date.now() - rangoDias * 24 * 60 * 60 * 1000;
    return historial.filter(
      (t) => t.finalizadaEn && t.finalizadaEn >= limite
    );
  }, [historial, rangoDias]);

  const tareasParaMetricas = useMemo(
    () => [...tareas, ...historialRango],
    [tareas, historialRango]
  );

  const metricas = useMetricas(tareasParaMetricas, usuarios);

  if (cargandoTareas || cargandoUsuarios) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  const maxTareas = Math.max(
    1,
    ...metricas.porOperador.map((o) => o.tareas)
  );
  const maxAuto = Math.max(
    1,
    ...metricas.topAutoasignadas.map((o) => o.autoasignadas)
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
          <BarChart3 className="w-8 h-8 text-slate-400" />
          Metricas
        </h1>
        <p className="text-slate-500 mt-1">
          Rendimiento del dia ·{" "}
          {new Date().toLocaleDateString("es-MX", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
      </div>

      <AlertaRezagadas tareas={metricas.tareasRezagadas} usuarios={usuarios} />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Tareas hoy"
          valor={String(metricas.tareasHoy)}
          icon={TrendingUp}
          color="text-blue-700"
          bg="bg-blue-100"
        />
        <KpiCard
          label="Finalizadas"
          valor={String(metricas.finalizadasHoy)}
          icon={CheckCircle2}
          color="text-green-700"
          bg="bg-green-100"
        />
        <KpiCard
          label="Tiempo total"
          valor={formatDuracion(metricas.tiempoTotalMs)}
          icon={Clock}
          color="text-purple-700"
          bg="bg-purple-100"
          esMonospace
        />
        <KpiCard
          label="Tiempo promedio"
          valor={formatDuracion(metricas.tiempoPromedioMs)}
          icon={Clock}
          color="text-amber-700"
          bg="bg-amber-100"
          esMonospace
        />
      </div>

      {/* Operador top */}
      {metricas.operadorTop && (
        <div className="bg-gradient-to-br from-amber-50 to-white border border-amber-200 rounded-2xl p-5 flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
            <Award className="w-7 h-7 text-amber-600" />
          </div>
          <div className="flex-1">
            <div className="text-xs uppercase tracking-wide font-bold text-amber-700">
              Operador mas activo hoy
            </div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">
              {metricas.operadorTop.nombre}
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-amber-700 tabular-nums">
              {metricas.operadorTop.tareas}
            </div>
            <div className="text-xs text-slate-500">tareas</div>
          </div>
        </div>
      )}

      {/* Ranking autoasignadas */}
      {metricas.topAutoasignadas.length > 0 && (
        <div className="bg-gradient-to-br from-violet-50 to-white border border-violet-200 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-10 h-10 rounded-xl bg-violet-100 flex items-center justify-center">
              <Zap className="w-5 h-5 text-violet-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Ranking de autoasignadas
              </h2>
              <p className="text-xs text-slate-500">
                Operadores que mas se buscan trabajo solos
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {metricas.topAutoasignadas.map((op, idx) => {
              const pct = (op.autoasignadas / maxAuto) * 100;
              const pos = idx + 1;
              return (
                <div key={op.uid}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <div className="flex items-center gap-2">
                      <div
                        className={cn(
                          "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0",
                          pos === 1 && "bg-amber-400 text-white",
                          pos === 2 && "bg-slate-300 text-white",
                          pos === 3 && "bg-orange-400 text-white",
                          pos > 3 && "bg-slate-100 text-slate-600"
                        )}
                      >
                        {pos}
                      </div>
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                        style={{ backgroundColor: op.color }}
                      >
                        {op.nombre
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>
                      <span className="font-semibold text-slate-700">
                        {op.nombre}
                      </span>
                    </div>
                    <span className="font-bold text-violet-700">
                      {op.autoasignadas}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-violet-500 transition-all"
                      style={{ width: pct + "%" }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Grafico actividad por operador */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 className="w-5 h-5 text-slate-400" />
          <h2 className="text-lg font-bold text-slate-900">
            Actividad por operador (hoy)
          </h2>
        </div>

        {metricas.porOperador.length === 0 ? (
          <p className="text-sm text-slate-400 italic">
            Sin actividad registrada hoy.
          </p>
        ) : (
          <div className="space-y-3">
            {metricas.porOperador.map((op) => {
              const pct = (op.tareas / maxTareas) * 100;
              const pctAuto =
                op.tareas > 0 ? (op.autoasignadas / op.tareas) * 100 : 0;
              return (
                <div key={op.uid}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                        style={{ backgroundColor: op.color }}
                      >
                        {op.nombre
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>
                      <span className="font-semibold text-slate-700">
                        {op.nombre}
                      </span>
                      {op.autoasignadas > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700">
                          {Math.round(pctAuto)}% auto
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-slate-500 font-mono">
                        {formatDuracion(op.tiempoMs)}
                      </span>
                      <span className="font-bold text-slate-700 w-8 text-right">
                        {op.tareas}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden flex">
                    <div
                      className="h-full transition-all"
                      style={{
                        width: pct + "%",
                        backgroundColor: op.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Distribucion de estatus */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <DistribucionCard
          label="En ejecucion"
          valor={metricas.enEjecucion}
          total={metricas.tareasHoy}
          color="bg-blue-500"
          icon={Clock}
        />
        <DistribucionCard
          label="Pausadas"
          valor={metricas.pausadas}
          total={metricas.tareasHoy}
          color="bg-amber-500"
          icon={AlertTriangle}
        />
        <DistribucionCard
          label="Pendientes"
          valor={metricas.pendientes}
          total={metricas.tareasHoy}
          color="bg-slate-500"
          icon={UserIcon}
        />
      </div>
    
        {/* Reporte por montacargas */}
        <ReporteMontacargas tareas={tareasParaMetricas} usuarios={usuarios} />
      </div>
    );
}

interface KpiCardProps {
  label: string;
  valor: string;
  icon: typeof TrendingUp;
  color: string;
  bg: string;
  esMonospace?: boolean;
}

function KpiCard({ label, valor, icon: Icon, color, bg, esMonospace }: KpiCardProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card">
      <div className="flex items-start justify-between mb-2">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
          {label}
        </span>
        <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", bg)}>
          <Icon className={cn("w-4 h-4", color)} />
        </div>
      </div>
      <div
        className={cn(
          "text-2xl font-bold tabular-nums",
          color,
          esMonospace && "font-mono text-xl"
        )}
      >
        {valor}
      </div>
    </div>
  );
}

interface DistribucionCardProps {
  label: string;
  valor: number;
  total: number;
  color: string;
  icon: typeof Clock;
}

function DistribucionCard({
  label,
  valor,
  total,
  color,
  icon: Icon,
}: DistribucionCardProps) {
  const pct = total > 0 ? (valor / total) * 100 : 0;
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Icon className="w-4 h-4 text-slate-400" />
        <span className="text-sm font-semibold text-slate-700">{label}</span>
      </div>
      <div className="flex items-end justify-between mb-2">
        <span className="text-3xl font-bold text-slate-900 tabular-nums">
          {valor}
        </span>
        <span className="text-sm text-slate-500 font-semibold">
          {pct.toFixed(0)}%
        </span>
      </div>
      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all", color)}
          style={{ width: pct + "%" }}
        />
      </div>
    </div>
  );
}




