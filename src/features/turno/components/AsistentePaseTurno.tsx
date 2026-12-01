import { useEffect, useState } from "react";
import { AlertTriangle, CalendarOff, ClipboardList, PlusCircle, RefreshCw, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

interface AsistentePaseTurnoProps {
  responsableSaliente: string;
  responsableEntrante: string;
  onAplicarGinsPendientes?: (texto: string) => void;
  onAplicarIncidencias: (texto: string) => void;
}

interface ResumenConexiones {
  vacacionesActivas: string[];
  turnosHoy: string[];
  foliosGinPendientes: string[];
  incidenciasActivas: string[];
}

function fechaHoyLocal(): string {
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, "0");
  const d = String(ahora.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AsistentePaseTurno({
  responsableSaliente,
  responsableEntrante,
  onAplicarGinsPendientes,
  onAplicarIncidencias,
}: AsistentePaseTurnoProps) {
  const [cargando, setCargando] = useState(true);
  const [resumen, setResumen] = useState<ResumenConexiones>({
    vacacionesActivas: [],
    turnosHoy: [],
    foliosGinPendientes: [],
    incidenciasActivas: [],
  });

  const cargarConexiones = async () => {
    setCargando(true);
    try {
      const hoy = fechaHoyLocal();
      const [resVac, resRol, resGin, resInc] = await Promise.all([
        supabase
          .from("vacaciones_solicitudes")
          .select("empleado_nombre, tipo, fecha_inicio, fecha_fin, estatus")
          .neq("estatus", "CANCELADA")
          .lte("fecha_inicio", hoy)
          .gte("fecha_fin", hoy),
        supabase
          .from("rol_turnos")
          .select("empleado, turno, fecha")
          .eq("fecha", hoy),
        supabase
          .from("gin_pendientes")
          .select("pen, estatus")
          .eq("estatus", "Pendiente"),
        supabase
          .from("incidencias")
          .select("numero, titulo, estatus")
          .in("estatus", ["abierta", "en_revision"]),
      ]);

      const vacacionesActivas = !resVac.error && Array.isArray(resVac.data)
        ? (resVac.data as Array<{ empleado_nombre?: string; tipo?: string; fecha_fin?: string }>).map(
            (v) => `${(v.empleado_nombre || "").toUpperCase()} (${v.tipo || "AUSENCIA"} hasta ${v.fecha_fin || "-"})`
          )
        : [];

      const turnosHoy = !resRol.error && Array.isArray(resRol.data)
        ? (resRol.data as Array<{ empleado?: string; turno?: string }>).map(
            (r) => `${(r.empleado || "").toUpperCase()} [${r.turno || "-"}]`
          )
        : [];

      const foliosGinPendientes = !resGin.error && Array.isArray(resGin.data)
        ? Array.from(
            new Set(
              (resGin.data as Array<{ pen?: string }>)
                .map((g) => (g.pen || "").trim().toUpperCase())
                .filter(Boolean)
            )
          )
        : [];

      const incidenciasActivas = !resInc.error && Array.isArray(resInc.data)
        ? (resInc.data as Array<{ numero?: string; titulo?: string }>).map(
            (i) => `${i.numero || "INC"}: ${i.titulo || "SIN TITULO"}`
          )
        : [];

      setResumen({
        vacacionesActivas,
        turnosHoy,
        foliosGinPendientes,
        incidenciasActivas,
      });
    } catch {
      // No bloquear el formulario de pase de turno si falla una consulta auxiliar
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarConexiones();
  }, []);

  const salienteNorm = responsableSaliente.trim().toUpperCase();
  const entranteNorm = responsableEntrante.trim().toUpperCase();

  const alertaResponsables = [salienteNorm, entranteNorm]
    .filter(Boolean)
    .flatMap((nombre) => {
      const msgs: string[] = [];
      const enVac = resumen.vacacionesActivas.find((v) => v.includes(nombre));
      if (enVac) msgs.push(`Vacaciones/ausencia hoy: ${enVac}`);
      const enRol = resumen.turnosHoy.find((r) => r.startsWith(`${nombre} `));
      if (!enRol && resumen.turnosHoy.length > 0) {
        msgs.push(`Sin asignación explícita en rol_turnos hoy para ${nombre}`);
      }
      return msgs;
    });

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
          <Sparkles className="w-4 h-4 text-blue-600" />
          <span>Asistente Conectado del Pase de Turno</span>
        </div>
        <button
          type="button"
          onClick={() => void cargarConexiones()}
          disabled={cargando}
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", cargando && "animate-spin")} />
          Sincronizar datos
        </button>
      </div>

      {cargando ? (
        <div className="text-xs text-slate-400 py-2">
          Verificando vacaciones, rol de turnos, GIN pendientes e incidencias...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
            <div className="font-bold text-slate-700 flex items-center gap-1.5">
              <CalendarOff className="w-4 h-4 text-amber-600" />
              <span>Cruce de Personal y Vacaciones</span>
            </div>
            {alertaResponsables.length > 0 ? (
              <ul className="space-y-1 text-amber-800 font-medium">
                {alertaResponsables.map((m, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500">
                {resumen.vacacionesActivas.length > 0
                  ? `Ausencias hoy: ${resumen.vacacionesActivas.slice(0, 3).join(" · ")}`
                  : "Sin conflictos detectados para los responsables seleccionados."}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="font-bold text-slate-700 flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-blue-600" />
              <span>Arrastre Rápido a Campos del Pase</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={resumen.foliosGinPendientes.length === 0}
                onClick={() => onAplicarGinsPendientes?.(resumen.foliosGinPendientes.join(", "))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-semibold text-slate-700 hover:bg-blue-50 hover:border-blue-300 disabled:opacity-40"
              >
                <PlusCircle className="w-3.5 h-3.5 text-blue-600" />
                <span>GINs Pendientes ({resumen.foliosGinPendientes.length})</span>
              </button>

              <button
                type="button"
                disabled={resumen.incidenciasActivas.length === 0}
                onClick={() => onAplicarIncidencias(resumen.incidenciasActivas.join(" | "))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-semibold text-slate-700 hover:bg-amber-50 hover:border-amber-300 disabled:opacity-40"
              >
                <PlusCircle className="w-3.5 h-3.5 text-amber-600" />
                <span>Incidencias ({resumen.incidenciasActivas.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}