import { useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase";
import { ModalDetallePersona } from "./ModalDetallePersona";

// Poner en false si el afinado debe ser SOLO con el botón manual.
const AUTO_AFINAR = true;

interface PersonaEstado {
  nombre: string;
  piso: number;
  pendientes: number;
  contados_hoy: number;
  contados_total: number;
  tiene_uid: boolean;
}

interface EstadoMotor {
  fecha: string;
  por_persona: PersonaEstado[];
  pool_items: number;
  pool_ubicaciones: number;
  ubicaciones_totales: number;
  items_totales: number;
  ritmo_items_dia: number;
  proyeccion_cierre: string | null;
  meta_interna: string;
  fin_plan: string;
  en_meta_interna: boolean;
  en_plan: boolean;
  sin_uid: string[];
  sin_email: string[];
  plan_sin_persona: string[];
  ubicaciones_partidas: string[];
  sin_locator: number;
  ultima_corrida: {
    id: number;
    iniciado_at: string;
    accion: string;
    estado: string;
    tareas_creadas: number;
    ubicaciones_asignadas: number;
    rebalanceros: { de: string; a: string; locator: string; items: number }[];
  } | null;
}

function hoyISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fechaCorta(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function MotorStock() {
  const [estado, setEstado] = useState<EstadoMotor | null>(null);
  const [contadosHoyGlobal, setContadosHoyGlobal] = useState<number | null>(null);
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [personaSeleccionada, setPersonaSeleccionada] = useState<string | null>(null);
  const autoHecho = useRef(false);

  async function cargarContadosRealesHoy() {
    try {
      const { data: kpiData } = await supabase
        .from("v_dashboard_kpis")
        .select("contados_hoy")
        .maybeSingle();

      if (kpiData && typeof kpiData.contados_hoy === "number") {
        setContadosHoyGlobal(kpiData.contados_hoy);
        return;
      }

      const inicioDia = `${hoyISO()}T00:00:00`;
      const { count } = await supabase
        .from("historial_conteos")
        .select("*", { count: "exact", head: true })
        .gte("created_at", inicioDia);

      if (typeof count === "number") setContadosHoyGlobal(count);
    } catch {
      // fallback al cálculo del motor
    }
  }

  async function cargarEstado() {
    void cargarContadosRealesHoy();
    const { data, error } = await supabase.functions.invoke("motor-stock", {
      body: { accion: "revisar" },
    });
    if (error) {
      setMensaje(`Error al revisar: ${error.message}`);
      return;
    }
    if (data && data.ok === false) {
      setMensaje(`Error: ${data.error ?? "sin detalle"}`);
      return;
    }
    if (data?.estado) setEstado(data.estado as EstadoMotor);
  }

  async function afinar() {
    setCargando(true);
    setMensaje("");
    const { data, error } = await supabase.functions.invoke("motor-stock", {
      body: { accion: "afinar" },
    });
    setCargando(false);
    if (error) {
      setMensaje(`Error: ${error.message}`);
      return;
    }
    if (data && data.ok === false) {
      setMensaje(`Error: ${data.error ?? "sin detalle"}`);
      return;
    }
    const r = data?.resumen;
    const robos = (r?.rebalanceros ?? []) as { de: string; a: string; locator: string; items: number }[];
    setMensaje(
      r
        ? `Afinado: ${r.tareas_creadas ?? 0} tareas nuevas en ${r.ubicaciones_asignadas ?? 0} ubicaciones.` +
          (robos.length > 0
            ? ` Reparto: ${robos.map((x) => `${x.locator} de ${x.de} a ${x.a}`).join("; ")}.`
            : "") +
          ((r.tareas_sin_uid?.length ?? 0) > 0 ? ` Sin UID (no se les pudo crear): ${(r.tareas_sin_uid as string[]).join(", ")}.` : "")
        : "Afinado.",
    );
    void cargarEstado();
  }

  useEffect(() => {
    void cargarEstado();

    const channel = supabase
      .channel("motor-stock-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "historial_conteos" }, () => {
        void cargarEstado();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "tareas_inventario" }, () => {
        void cargarEstado();
      })
      .subscribe();

    if (AUTO_AFINAR && !autoHecho.current) {
      autoHecho.current = true;
      const ahora = new Date();
      if (ahora.getHours() >= 6) {
        supabase
          .from("motor_stock_runs")
          .select("id")
          .gte("iniciado_at", `${hoyISO()}T00:00:00`)
          .limit(1)
          .then(({ data }) => {
            if (!data || data.length === 0) void afinar();
          });
      }
    }

    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pendientesTotales = (estado?.por_persona ?? []).reduce((n, p) => n + p.pendientes, 0);
  const contadosEquipoHoy = (estado?.por_persona ?? []).reduce((n, p) => n + p.contados_hoy, 0);
  const contadosHoy = contadosHoyGlobal !== null ? Math.max(contadosHoyGlobal, contadosEquipoHoy) : contadosEquipoHoy;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-base font-bold text-slate-800">⚙️ Motor de tareas (algoritmo, sin IA)</h2>
        <div className="flex gap-2">
          <button
            onClick={cargarEstado}
            disabled={cargando}
            className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-bold text-sm disabled:opacity-50"
          >
            Revisar estado
          </button>
          <button
            onClick={afinar}
            disabled={cargando}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold text-sm disabled:opacity-50"
          >
            {cargando ? "Afinando…" : "✦ Afinar tareas"}
          </button>
        </div>
      </div>

      {mensaje && (
        <div className="mt-2 text-xs bg-blue-50 text-blue-800 rounded-lg px-3 py-2">{mensaje}</div>
      )}

      <ModalDetallePersona personaQuery={personaSeleccionada} onClose={() => setPersonaSeleccionada(null)} />

      {estado && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
            <div className="bg-slate-50 rounded-lg p-2">
              <div className="text-[10px] text-slate-500 font-bold">PENDIENTES (ÍTEMS)</div>
              <div className="text-sm font-bold">{pendientesTotales}</div>
              <div className="text-xs">
                contados hoy: <b>{contadosHoy}</b>
                {contadosHoy > contadosEquipoHoy && (
                  <span className="text-slate-500"> ({contadosEquipoHoy} tareas + {contadosHoy - contadosEquipoHoy} global)</span>
                )}
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2">
              <div className="text-[10px] text-slate-500 font-bold">POR CONTAR (SIN ASIGNAR)</div>
              <div className="text-sm font-bold">{estado.pool_items} ítems</div>
              <div className="text-xs">{estado.pool_ubicaciones} ubicaciones libres</div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2">
              <div className="text-[10px] text-slate-500 font-bold">RITMO ACTUAL</div>
              <div className="text-sm font-bold">{estado.ritmo_items_dia} ítems/día</div>
              <div className="text-xs">últimos 7 días</div>
            </div>
            <div className={`rounded-lg p-2 ${estado.en_meta_interna ? "bg-emerald-50" : estado.en_plan ? "bg-amber-50" : "bg-red-50"}`}>
              <div className="text-[10px] text-slate-500 font-bold">PROYECCIÓN DE CIERRE</div>
              <div className="text-sm font-bold">{fechaCorta(estado.proyeccion_cierre)}</div>
              <div className="text-xs">
                {estado.proyeccion_cierre
                  ? estado.en_meta_interna
                    ? "en meta interna"
                    : estado.en_plan
                      ? "fuera de la meta interna, dentro del plan"
                      : "fuera del plan"
                  : "sin ritmo aún (falta contar)"}
              </div>
            </div>
          </div>

          <h3 className="text-sm font-bold text-slate-700 mt-4 mb-2">Por persona</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="py-1 pr-2">Persona</th>
                  <th className="py-1 pr-2">Piso/día</th>
                  <th className="py-1 pr-2">Pendientes</th>
                  <th className="py-1 pr-2">Contados hoy</th>
                  <th className="py-1 pr-2">Contados total</th>
                  <th className="py-1">Estado</th>
                </tr>
              </thead>
              <tbody>
                {estado.por_persona.map((p) => (
                  <tr key={p.nombre} className="border-b last:border-0">
                    <td className="py-1 pr-2 font-bold"><button type="button" onClick={() => setPersonaSeleccionada(p.nombre)} title="Ver movimientos, transferencias y hallazgos" className="text-blue-700 hover:text-blue-900 hover:underline cursor-pointer text-left">{p.nombre}</button></td>
                    <td className="py-1 pr-2">{p.piso}</td>
                    <td className="py-1 pr-2">{p.pendientes}</td>
                    <td className="py-1 pr-2">{p.contados_hoy}</td>
                    <td className="py-1 pr-2">{p.contados_total}</td>
                    <td className="py-1">
                      {!p.tiene_uid ? (
                        <span className="text-red-600 font-bold">sin UID</span>
                      ) : p.pendientes >= p.piso ? (
                        <span className="text-emerald-700">al día</span>
                      ) : p.pendientes === 0 ? (
                        <span className="text-amber-700 font-bold">sin trabajo (se le repone solo)</span>
                      ) : (
                        <span className="text-amber-700">por debajo del piso</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(estado.sin_uid.length > 0 || estado.sin_email.length > 0 || estado.ubicaciones_partidas.length > 0 || estado.sin_locator > 0 || estado.plan_sin_persona.length > 0) && (
            <div className="mt-3 text-xs bg-amber-50 text-amber-800 rounded-lg px-3 py-2 space-y-1">
              {estado.sin_uid.length > 0 && (
                <div>⚠️ Sin UID en motor_stock_personas (no se les puede crear tareas): {estado.sin_uid.join(", ")}.</div>
              )}
              {estado.sin_email.length > 0 && (
                <div>⚠️ Sin email (las tareas salen sin usuario_email): {estado.sin_email.join(", ")}.</div>
              )}
              {estado.plan_sin_persona.length > 0 && (
                <div>⚠️ Responsables del plan sin persona en el motor: {estado.plan_sin_persona.join(", ")}.</div>
              )}
              {estado.ubicaciones_partidas.length > 0 && (
                <div>⚠️ Ubicaciones partidas por el asignador viejo (más de un dueño): {estado.ubicaciones_partidas.slice(0, 10).join(", ")}{estado.ubicaciones_partidas.length > 10 ? ` y ${estado.ubicaciones_partidas.length - 10} más` : ""}. El motor las completa con su dueño mayoritario; si quieres, se reasignan a mano.</div>
              )}
              {estado.sin_locator > 0 && (
                <div>⚠️ {estado.sin_locator} ítems sin ubicación en stock_almacen: no se pueden asignar hasta ubicarlos.</div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
