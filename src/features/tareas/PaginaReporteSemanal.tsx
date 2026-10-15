import { useEffect, useMemo, useState } from "react";
import { obtenerTareasEnRango } from "@/lib/reportes";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useIncidencias } from "@/hooks/useIncidencias";
import { formatDuracion, formatFecha } from "@/lib/tiempo";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import {
  Loader2,
  Calendar,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  Truck,
  Award,
  Users,
  AlertTriangle,
  Activity,
  BarChart3,
  Sun,
  UserCog,
} from "lucide-react";
import type { Tarea, TipoTarea } from "@/types";

type RangoResumen = "hoy" | "semana" | "anterior";

export function PaginaReporteSemanal() {
  const { usuario } = useAuthStore();
  const { usuarios } = useUsuarios();
  const { items: incidencias } = useIncidencias();
  const [rango, setRango] = useState<RangoResumen>("hoy");
  const [tipoVista, setTipoVista] = useState<TipoTarea>(
    usuario?.rol === "operador" ? "montacargas" : "montacargas"
  );
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [cargando, setCargando] = useState(true);

  // Roles que pueden ver la pestana de supervisores
  const puedeVerSupervisores =
    usuario?.rol === "admin" || usuario?.rol === "supervisor";

  // Si el usuario es operador, forzar tipo montacargas
  useEffect(() => {
    if (!puedeVerSupervisores) setTipoVista("montacargas");
  }, [puedeVerSupervisores]);

  // Calcular rangos
  const { inicio, fin, label } = useMemo(() => {
    const ahora = new Date();

    if (rango === "hoy") {
      const inicioHoy = new Date(ahora);
      inicioHoy.setHours(0, 0, 0, 0);
      const finHoy = new Date(ahora);
      finHoy.setHours(23, 59, 59, 999);
      return {
        inicio: inicioHoy.getTime(),
        fin: finHoy.getTime(),
        label: formatFecha(inicioHoy.getTime()),
      };
    }

    const dia = ahora.getDay();
    const offsetLunes = dia === 0 ? 6 : dia - 1;

    const inicioEstaSemana = new Date(ahora);
    inicioEstaSemana.setDate(ahora.getDate() - offsetLunes);
    inicioEstaSemana.setHours(0, 0, 0, 0);

    const finEstaSemana = new Date(inicioEstaSemana);
    finEstaSemana.setDate(inicioEstaSemana.getDate() + 6);
    finEstaSemana.setHours(23, 59, 59, 999);

    if (rango === "semana") {
      return {
        inicio: inicioEstaSemana.getTime(),
        fin: finEstaSemana.getTime(),
        label:
          formatFecha(inicioEstaSemana.getTime()) +
          " — " +
          formatFecha(finEstaSemana.getTime()),
      };
    }

    const inicioAnterior = new Date(inicioEstaSemana);
    inicioAnterior.setDate(inicioEstaSemana.getDate() - 7);
    const finAnterior = new Date(inicioEstaSemana);
    finAnterior.setTime(inicioEstaSemana.getTime() - 1);
    return {
      inicio: inicioAnterior.getTime(),
      fin: finAnterior.getTime(),
      label:
        formatFecha(inicioAnterior.getTime()) +
        " — " +
        formatFecha(finAnterior.getTime()),
    };
  }, [rango]);

  useEffect(() => {
    setCargando(true);
    obtenerTareasEnRango(inicio, fin)
      .then((todas) => {
        // Normalizar tareas viejas (sin tipo)
        const normalizadas = todas.map((t) => ({
          ...t,
          tipo: t.tipo || "montacargas",
        })) as Tarea[];
        setTareas(normalizadas);
      })
      .catch((e) => console.error(e))
      .finally(() => setCargando(false));
  }, [inicio, fin]);

  // Filtrar por tipo
  const tareasDelTipo = useMemo(
    () => tareas.filter((t) => t.tipo === tipoVista),
    [tareas, tipoVista]
  );

  // Incidencias del rango
  const incidenciasRango = useMemo(() => {
    return incidencias.filter(
      (i) => i.creadaEn >= inicio && i.creadaEn <= fin
    );
  }, [incidencias, inicio, fin]);

  // Calcular metricas
  const metricas = useMemo(() => {
    const finalizadas = tareasDelTipo.filter((t) => t.estatus === "finalizada");
    const canceladas = tareasDelTipo.filter((t) => t.estatus === "cancelada");
    const total = tareasDelTipo.length;
    const tiempoTotal = tareasDelTipo.reduce(
      (acc, t) => acc + t.tiempoAcumuladoMs,
      0
    );
    const tiempoPromedio = total > 0 ? tiempoTotal / total : 0;

    // Por usuario
    const porUsuarioMap = new Map<
      string,
      { tareas: number; tiempoMs: number; autoasignadas: number }
    >();
    tareasDelTipo.forEach((t) => {
      const prev = porUsuarioMap.get(t.asignadoA) ?? {
        tareas: 0,
        tiempoMs: 0,
        autoasignadas: 0,
      };
      porUsuarioMap.set(t.asignadoA, {
        tareas: prev.tareas + 1,
        tiempoMs: prev.tiempoMs + t.tiempoAcumuladoMs,
        autoasignadas: prev.autoasignadas + (t.autoasignada ? 1 : 0),
      });
    });
    const porUsuario = Array.from(porUsuarioMap.entries())
      .map(([uid, data]) => ({
        uid,
        nombre: usuarios[uid]?.nombre ?? "—",
        color: usuarios[uid]?.colorTarjeta ?? "#94a3b8",
        ...data,
      }))
      .sort((a, b) => b.tareas - a.tareas);

    // Por "montacargas" (solo para vista montacargas)
    const porMontaMap = new Map<
      string,
      { tareas: number; tiempoMs: number; operadores: Set<string> }
    >();
    if (tipoVista === "montacargas") {
      tareasDelTipo.forEach((t) => {
        const key = t.montacargas || "Sin asignar";
        if (!porMontaMap.has(key)) {
          porMontaMap.set(key, {
            tareas: 0,
            tiempoMs: 0,
            operadores: new Set(),
          });
        }
        const m = porMontaMap.get(key)!;
        m.tareas++;
        m.tiempoMs += t.tiempoAcumuladoMs;
        if (t.asignadoA) m.operadores.add(t.asignadoA);
      });
    }
    const porMontacargas = Array.from(porMontaMap.entries())
      .map(([monta, data]) => ({
        montacargas: monta,
        tareas: data.tareas,
        tiempoMs: data.tiempoMs,
        operadores: data.operadores.size,
      }))
      .sort((a, b) => b.tareas - a.tareas);

    const tareasLargas = tareasDelTipo
      .filter((t) => t.tiempoAcumuladoMs >= 60 * 60 * 1000)
      .sort((a, b) => b.tiempoAcumuladoMs - a.tiempoAcumuladoMs)
      .slice(0, 10);

    return {
      total,
      finalizadas: finalizadas.length,
      canceladas: canceladas.length,
      tiempoTotal,
      tiempoPromedio,
      porUsuario,
      porMontacargas,
      tareasLargas,
    };
  }, [tareasDelTipo, usuarios, tipoVista]);

  const maxTareasUsuario = Math.max(
    1,
    ...metricas.porUsuario.map((o) => o.tareas)
  );
  const maxTareasMonta = Math.max(
    1,
    ...metricas.porMontacargas.map((m) => m.tareas)
  );

  const labelTipo = tipoVista === "montacargas" ? "Montacargas" : "Supervisores";
  const labelOperador = tipoVista === "montacargas" ? "Operador" : "Supervisor";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Calendar className="w-8 h-8 text-slate-400" />
            Resumen
          </h1>
          <p className="text-slate-500 mt-1">
            {label} · {metricas.total} actividades · {labelTipo}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {/* Filtro de rango */}
          <div className="flex bg-white rounded-xl border border-slate-200 p-1">
            <button
              onClick={() => setRango("hoy")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition",
                rango === "hoy"
                  ? "bg-brand text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50"
              )}
            >
              <Sun className="w-4 h-4" />
              Hoy
            </button>
            <button
              onClick={() => setRango("semana")}
              className={cn(
                "px-3 py-2 rounded-lg text-sm font-semibold transition",
                rango === "semana"
                  ? "bg-brand text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50"
              )}
            >
              Esta semana
            </button>
            <button
              onClick={() => setRango("anterior")}
              className={cn(
                "px-3 py-2 rounded-lg text-sm font-semibold transition",
                rango === "anterior"
                  ? "bg-brand text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50"
              )}
            >
              Semana pasada
            </button>
          </div>
        </div>
      </div>

      {/* Filtro por tipo */}
      {puedeVerSupervisores && (
        <div className="flex bg-white rounded-xl border border-slate-200 p-1 w-fit">
          <button
            onClick={() => setTipoVista("montacargas")}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition",
              tipoVista === "montacargas"
                ? "bg-brand text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            )}
          >
            <Truck className="w-4 h-4" />
            Montacargas
          </button>
          <button
            onClick={() => setTipoVista("supervisor")}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition",
              tipoVista === "supervisor"
                ? "bg-brand text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            )}
          >
            <UserCog className="w-4 h-4" />
            Supervisores
          </button>
        </div>
      )}

      {cargando ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-brand" />
        </div>
      ) : (
        <>
          {/* KPIs principales */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KPI
              label="Total actividades"
              valor={String(metricas.total)}
              icon={Activity}
              color="text-blue-700"
              bg="bg-blue-100"
            />
            <KPI
              label="Finalizadas"
              valor={String(metricas.finalizadas)}
              icon={CheckCircle2}
              color="text-green-700"
              bg="bg-green-100"
            />
            <KPI
              label="Canceladas"
              valor={String(metricas.canceladas)}
              icon={XCircle}
              color="text-red-700"
              bg="bg-red-100"
            />
            <KPI
              label="Tiempo total"
              valor={formatDuracion(metricas.tiempoTotal)}
              icon={Clock}
              color="text-purple-700"
              bg="bg-purple-100"
              mono
            />
          </div>

          {/* KPIs secundarios */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            <KPI
              label="Tiempo promedio"
              valor={formatDuracion(metricas.tiempoPromedio)}
              icon={TrendingUp}
              color="text-amber-700"
              bg="bg-amber-100"
              mono
            />
            <KPI
              label="Incidencias"
              valor={String(incidenciasRango.length)}
              icon={AlertTriangle}
              color="text-orange-700"
              bg="bg-orange-100"
            />
            <KPI
              label={
                tipoVista === "montacargas"
                  ? "Montacargas activos"
                  : "Supervisores activos"
              }
              valor={String(
                tipoVista === "montacargas"
                  ? metricas.porMontacargas.length
                  : metricas.porUsuario.length
              )}
              icon={tipoVista === "montacargas" ? Truck : UserCog}
              color="text-slate-700"
              bg="bg-slate-100"
            />
          </div>

          {/* Top usuario */}
          {metricas.porUsuario.length > 0 && (
            <div className="bg-gradient-to-br from-amber-50 to-white border border-amber-200 rounded-2xl p-5 flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                <Award className="w-7 h-7 text-amber-600" />
              </div>
              <div className="flex-1">
                <div className="text-xs uppercase tracking-wide font-bold text-amber-700">
                  {labelOperador} mas activo
                </div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">
                  {metricas.porUsuario[0].nombre}
                </div>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-amber-700 tabular-nums">
                  {metricas.porUsuario[0].tareas}
                </div>
                <div className="text-xs text-slate-500">tareas</div>
              </div>
            </div>
          )}

          {/* Actividad por usuario */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 mb-4">
              <Users className="w-5 h-5 text-slate-400" />
              <h2 className="font-bold text-slate-900">
                Actividad por {labelOperador.toLowerCase()}
              </h2>
            </div>
            {metricas.porUsuario.length === 0 ? (
              <p className="text-sm text-slate-400 italic">
                Sin actividad en este rango
              </p>
            ) : (
              <div className="space-y-3">
                {metricas.porUsuario.map((u) => {
                  const pct = (u.tareas / maxTareasUsuario) * 100;
                  const pctAuto =
                    u.tareas > 0 ? (u.autoasignadas / u.tareas) * 100 : 0;
                  return (
                    <div key={u.uid}>
                      <div className="flex items-center justify-between text-sm mb-1.5">
                        <div className="flex items-center gap-2">
                          <div
                            className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                            style={{ backgroundColor: u.color }}
                          >
                            {u.nombre
                              .split(" ")
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </div>
                          <span className="font-semibold text-slate-700">
                            {u.nombre}
                          </span>
                          {u.autoasignadas > 0 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700">
                              {Math.round(pctAuto)}% auto
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-slate-500 font-mono">
                            {formatDuracion(u.tiempoMs)}
                          </span>
                          <span className="font-bold text-slate-700 w-8 text-right">
                            {u.tareas}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: pct + "%",
                            backgroundColor: u.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Actividad por montacargas (solo si es vista montacargas) */}
          {tipoVista === "montacargas" && (
            <section className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center gap-2 mb-4">
                <Truck className="w-5 h-5 text-slate-400" />
                <h2 className="font-bold text-slate-900">
                  Actividad por montacargas
                </h2>
              </div>
              {metricas.porMontacargas.length === 0 ? (
                <p className="text-sm text-slate-400 italic">
                  Sin actividad en este rango
                </p>
              ) : (
                <div className="space-y-3">
                  {metricas.porMontacargas.map((m) => {
                    const pct = (m.tareas / maxTareasMonta) * 100;
                    return (
                      <div key={m.montacargas}>
                        <div className="flex items-center justify-between text-sm mb-1.5">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-brand/10 flex items-center justify-center shrink-0">
                              <Truck className="w-3.5 h-3.5 text-brand" />
                            </div>
                            <span className="font-mono font-semibold text-slate-700">
                              {m.montacargas}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {m.operadores} operador
                              {m.operadores !== 1 ? "es" : ""}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs">
                            <span className="text-slate-500 font-mono">
                              {formatDuracion(m.tiempoMs)}
                            </span>
                            <span className="font-bold text-slate-700 w-8 text-right">
                              {m.tareas}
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
              )}
            </section>
          )}

          {/* Top tareas largas */}
          {metricas.tareasLargas.length > 0 && (
            <section className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center gap-2 mb-4">
                <Clock className="w-5 h-5 text-red-500" />
                <h2 className="font-bold text-slate-900">
                  Top tareas largas (mayor a 1 hora)
                </h2>
              </div>
              <div className="space-y-2">
                {metricas.tareasLargas.map((t) => (
                  <div
                    key={t.numero}
                    className="flex items-center justify-between gap-3 bg-red-50 rounded-lg p-2.5 border border-red-100"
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
                          {usuarios[t.asignadoA]?.nombre ?? "—"} ·{" "}
                          {t.montacargas}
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
            </section>
          )}

          {/* Distribucion */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-5 h-5 text-slate-400" />
              <h2 className="font-bold text-slate-900">
                Distribucion de tareas
              </h2>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-blue-50 rounded-xl p-4 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wide text-blue-700 mb-1">
                  Total
                </div>
                <div className="text-3xl font-bold text-blue-700 tabular-nums">
                  {metricas.total}
                </div>
              </div>
              <div className="bg-green-50 rounded-xl p-4 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wide text-green-700 mb-1">
                  Finalizadas
                </div>
                <div className="text-3xl font-bold text-green-700 tabular-nums">
                  {metricas.finalizadas}
                </div>
              </div>
              <div className="bg-red-50 rounded-xl p-4 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wide text-red-700 mb-1">
                  Canceladas
                </div>
                <div className="text-3xl font-bold text-red-700 tabular-nums">
                  {metricas.canceladas}
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

interface KPIProps {
  label: string;
  valor: string;
  icon: typeof Activity;
  color: string;
  bg: string;
  mono?: boolean;
}

function KPI({ label, valor, icon: Icon, color, bg, mono }: KPIProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3">
      <div className="flex items-start justify-between mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
          {label}
        </span>
        <div
          className={cn(
            "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
            bg
          )}
        >
          <Icon className={cn("w-3.5 h-3.5", color)} />
        </div>
      </div>
      <div
        className={cn(
          "text-2xl font-bold tabular-nums",
          color,
          mono && "font-mono text-lg"
        )}
      >
        {valor}
      </div>
    </div>
  );
}
