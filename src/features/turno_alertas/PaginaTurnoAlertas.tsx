import { useEffect, useState } from "react";
import { AlertTriangle, BookmarkCheck, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

interface AlertaOperativa {
  id: string;
  nivel: "warning" | "info";
  modulo: string;
  titulo: string;
  detalle: string;
}

function fechaHoyLocal(): string {
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, "0");
  const d = String(ahora.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function PaginaTurnoAlertas() {
  const { usuario } = useAuthStore();
  const [alertas, setAlertas] = useState<AlertaOperativa[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardandoCorte, setGuardandoCorte] = useState(false);

  const cargarAlertas = async () => {
    setCargando(true);
    try {
      const hoy = fechaHoyLocal();
      const [resVac, resInc, resGin, resRol] = await Promise.all([
        supabase
          .from("vacaciones_solicitudes")
          .select("id, empleado_nombre, tipo, fecha_inicio, fecha_fin, estatus")
          .neq("estatus", "CANCELADA")
          .lte("fecha_inicio", hoy)
          .gte("fecha_fin", hoy),
        supabase
          .from("incidencias")
          .select("numero, titulo, estatus")
          .in("estatus", ["abierta", "en_revision"]),
        supabase
          .from("gin_pendientes")
          .select("pen, estatus")
          .eq("estatus", "Pendiente"),
        supabase
          .from("rol_turnos")
          .select("empleado, turno, fecha")
          .eq("fecha", hoy),
      ]);

      const nuevas: AlertaOperativa[] = [];

      if (!resVac.error && Array.isArray(resVac.data)) {
        for (const v of resVac.data as Array<{
          id?: string | number;
          empleado_nombre?: string;
          tipo?: string;
          fecha_inicio?: string;
          fecha_fin?: string;
        }>) {
          nuevas.push({
            id: `vac-${v.id ?? v.empleado_nombre ?? Math.random()}`,
            nivel: "warning",
            modulo: "Vacaciones",
            titulo: `${v.empleado_nombre || "Empleado"} (${v.tipo || "Ausencia"}) activo hoy`,
            detalle: `Periodo vigente: ${v.fecha_inicio || "-"} al ${v.fecha_fin || "-"}.`,
          });
        }
      }

      if (!resInc.error && Array.isArray(resInc.data) && resInc.data.length > 0) {
        nuevas.push({
          id: `inc-${hoy}`,
          nivel: "warning",
          modulo: "Incidencias",
          titulo: `${resInc.data.length} incidencia(s) abierta(s) o en revisión`,
          detalle: resInc.data
            .slice(0, 5)
            .map((i: { numero?: string; titulo?: string; estatus?: string }) =>
              `${i.numero || "INC"}: ${i.titulo || ""} (${i.estatus || ""})`
            )
            .join(" | "),
        });
      }

      if (!resGin.error && Array.isArray(resGin.data) && resGin.data.length > 0) {
        const folios = Array.from(
          new Set(
            (resGin.data as Array<{ pen?: string }>)
              .map((g) => g.pen)
              .filter((p): p is string => Boolean(p))
          )
        );
        if (folios.length > 0) {
          nuevas.push({
            id: `gin-${hoy}`,
            nivel: "info",
            modulo: "GIN",
            titulo: `${folios.length} folio(s) PEN en estatus Pendiente`,
            detalle: folios.slice(0, 10).join(", "),
          });
        }
      }

      if (!resRol.error && Array.isArray(resRol.data) && resRol.data.length > 0) {
        const resumenRol = resRol.data
          .slice(0, 8)
          .map((r: { empleado?: string; turno?: string }) =>
            `${r.empleado || "Sin nombre"} (${r.turno || "-"})`
          )
          .join(", ");
        nuevas.push({
          id: `rol-${hoy}`,
          nivel: "info",
          modulo: "Rol de Turnos",
          titulo: `${resRol.data.length} asignación(es) programada(s) para hoy`,
          detalle: resumenRol,
        });
      }

      setAlertas(nuevas);
    } catch (err) {
      toast.error(`Error al consultar alertas: ${(err as Error).message}`);
    } finally {
      setCargando(false);
    }
  };

  const registrarRevisionTurno = async () => {
    if (!usuario) return;
    setGuardandoCorte(true);
    try {
      const hoy = fechaHoyLocal();
      const resumen =
        alertas.length === 0
          ? "Sin alertas activas en la fecha consultada."
          : alertas.map((a) => `[${a.modulo}] ${a.titulo}`).join(" || ");

      const { error } = await supabase.from("turno_alertas_registros").insert({
        user_id: String(usuario.uid),
        creado_por: usuario.nombre || usuario.email || "Usuario",
        fecha_consulta: hoy,
        resumen_alertas: resumen,
      });

      if (error) {
        throw new Error(error.message);
      }

      toast.success("Revisión de alertas guardada en Supabase");
    } catch (err) {
      toast.error(`No se pudo guardar la revisión: ${(err as Error).message}`);
    } finally {
      setGuardandoCorte(false);
    }
  };

  useEffect(() => {
    if (!usuario) return;
    void cargarAlertas();
  }, [usuario]);

  if (!usuario) return null;

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="w-7 h-7 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Centro de Alertas de Turno</h1>
            <p className="text-xs text-slate-500">
              Cruce en vivo de vacaciones, incidencias, pendientes GIN y rol de turnos para {usuario.nombre}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void registrarRevisionTurno()}
            disabled={cargando || guardandoCorte}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
          >
            <BookmarkCheck className="w-4 h-4" />
            {guardandoCorte ? "Guardando..." : "Registrar revisión"}
          </button>
          <button
            type="button"
            onClick={() => void cargarAlertas()}
            disabled={cargando}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4", cargando && "animate-spin")} />
            Actualizar
          </button>
        </div>
      </div>

      {cargando ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-400">
          Consultando estado operativo...
        </div>
      ) : alertas.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600 flex flex-col items-center gap-2">
          <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          <span>Sin alertas activas para la fecha de hoy.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {alertas.map((a) => (
            <div
              key={a.id}
              className={cn(
                "rounded-xl border p-4 flex items-start gap-3",
                a.nivel === "warning"
                  ? "bg-amber-50 border-amber-200 text-amber-950"
                  : "bg-blue-50 border-blue-200 text-blue-950"
              )}
            >
              <AlertTriangle
                className={cn(
                  "w-5 h-5 shrink-0 mt-0.5",
                  a.nivel === "warning" ? "text-amber-600" : "text-blue-600"
                )}
              />
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                  {a.modulo}
                </div>
                <div className="text-sm font-bold">{a.titulo}</div>
                <div className="text-xs opacity-90">{a.detalle}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}