// ============================================================================
// ARCHIVO: src/features/stock/components/MotorStock.tsx
// Panel del motor de stock. ADITIVO: archivo nuevo, no toca ningún componente.
// Cableado (2 líneas en PaginaStock.tsx):
//   import { MotorStock } from "./components/MotorStock";
//   ...y dentro del render, donde quieras: <MotorStock />
// El panel corre la Edge Function "motor-stock" con la sesión del usuario.
// La key de DeepSeek vive como secreto en Supabase, nunca en este archivo.
// ============================================================================
import { useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase";

interface RunMotor {
  id: number;
  iniciado_at: string;
  estado: string;
  pendientes: number;
  por_cache: number;
  por_reglas: number;
  por_deepseek: number;
  a_revision: number;
  tokens_entrada: number;
  tokens_salida: number;
  costo_estimado_usd: number;
  anomalias: Record<string, unknown>;
  propuestas_creadas: number;
  asignados?: number;
  asignados_por_persona?: Record<string, number>;
  asignados_sin_zona?: number;
  tareas_creadas?: number;
  tareas_por_persona?: Record<string, number>;
  tareas_sin_uid?: string[];
  error?: string | null;
}

interface Propuesta {
  id: number;
  zona: string;
  persona_sugerida: string;
  cantidad_items: number;
  motivo: string | null;
  estado: string;
  created_at: string;
}

function hoyISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function MotorStock() {
  const [run, setRun] = useState<RunMotor | null>(null);
  const [propuestas, setPropuestas] = useState<Propuesta[]>([]);
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const autoHecho = useRef(false);

  async function cargarDatos() {
    const { data: runs } = await supabase.from("motor_stock_runs")
      .select("*").order("id", { ascending: false }).limit(1);
    if (runs && runs.length > 0) setRun(runs[0] as RunMotor);
    const { data: props } = await supabase.from("motor_stock_propuestas")
      .select("id, zona, persona_sugerida, cantidad_items, motivo, estado, created_at")
      .eq("estado", "PROPUESTA").order("created_at", { ascending: false });
    setPropuestas((props ?? []) as Propuesta[]);
  }

  async function ejecutar() {
    setCargando(true);
    setMensaje("");
    const { data, error } = await supabase.functions.invoke("motor-stock", {
      body: { accion: "revisar" },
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
    setMensaje(
      r
        ? `Listo: ${r.pendientes} pendientes — caché ${r.por_cache}, reglas ${r.por_reglas}, DeepSeek ${r.por_deepseek}, a revisión ${r.a_revision}. Costo estimado: $${r.costo_estimado_usd ?? 0} USD.`
        : "Corrida terminada.",
    );
    cargarDatos();
  }

  async function confirmarPropuesta(id: number) {
    setCargando(true);
    const { data, error } = await supabase.functions.invoke("motor-stock", {
      body: { accion: "confirmar", propuesta_ids: [id] },
    });
    setCargando(false);
    if (error) {
      setMensaje(`Error: ${error.message}`);
      return;
    }
    if (data?.sinUid && data.sinUid.length > 0) {
      setMensaje(`A ${data.sinUid.join(", ")} le falta el UID en motor_stock_personas: agrégalo y vuelve a intentar.`);
    } else {
      setMensaje(`Tareas creadas para la propuesta #${id}.`);
    }
    cargarDatos();
  }

  // Auto-corrida: 1 vez al día, cuando alguien abre Stock después de las 6:00.
  // Así Luis no mueve nada: el motor corre solo en la mañana.
  useEffect(() => {
    cargarDatos();
    if (autoHecho.current) return;
    autoHecho.current = true;
    const ahora = new Date();
    if (ahora.getHours() < 6) return;
    supabase.from("motor_stock_runs").select("id").gte("iniciado_at", `${hoyISO()}T00:00:00`).limit(1)
      .then(({ data }) => {
        if (!data || data.length === 0) ejecutar();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const anomalias = (run?.anomalias ?? {}) as Record<string, number>;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-base font-bold text-slate-800">🤖 Motor de stock</h2>
        <button
          onClick={ejecutar}
          disabled={cargando}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white font-bold text-sm disabled:opacity-50"
        >
          {cargando ? "Revisando…" : "▶ Ejecutar revisión"}
        </button>
      </div>
      <p className="text-xs text-slate-500 mt-1">
        Clasifica lo nuevo (caché → reglas → DeepSeek), revisa diferencias y propone conteos.
        Nada se asigna solo: las propuestas se confirman aquí abajo.
      </p>

      {mensaje && (
        <div className="mt-2 text-xs bg-blue-50 text-blue-800 rounded-lg px-3 py-2">{mensaje}</div>
      )}

      {run && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
          <div className="bg-slate-50 rounded-lg p-2">
            <div className="text-[10px] text-slate-500 font-bold">ÚLTIMA CORRIDA</div>
            <div className="text-sm font-bold">{new Date(run.iniciado_at).toLocaleString("es-MX")}</div>
            <div className="text-xs">{run.estado}</div>
          </div>
          <div className="bg-slate-50 rounded-lg p-2">
            <div className="text-[10px] text-slate-500 font-bold">CLASIFICADOS</div>
            <div className="text-sm font-bold">
              {run.por_cache + run.por_reglas + run.por_deepseek} de {run.pendientes}
            </div>
            <div className="text-xs">caché {run.por_cache} · reglas {run.por_reglas} · DeepSeek {run.por_deepseek}</div>
          </div>
          <div className="bg-slate-50 rounded-lg p-2">
            <div className="text-[10px] text-slate-500 font-bold">RESPONSABLES ASIGNADOS</div>
            <div className="text-sm font-bold">{run.asignados ?? 0} artículos</div>
            <div className="text-xs">
              {run.asignados_por_persona
                ? Object.entries(run.asignados_por_persona).map(([n, c]) => `${n}: ${c}`).join(" · ")
                : "—"}
              {(run.asignados_sin_zona ?? 0) > 0 && ` · sin zona en el plan: ${run.asignados_sin_zona}`}
            </div>
          </div>
          <div className="bg-slate-50 rounded-lg p-2">
            <div className="text-[10px] text-slate-500 font-bold">TAREAS CREADAS</div>
            <div className="text-sm font-bold">{run.tareas_creadas ?? 0} tareas de conteo</div>
            <div className="text-xs">
              {run.tareas_por_persona
                ? Object.entries(run.tareas_por_persona).map(([n, c]) => `${n}: ${c}`).join(" · ")
                : "—"}
              {(run.tareas_sin_uid?.length ?? 0) > 0 && ` · sin UID (no se les pudo crear): ${(run.tareas_sin_uid ?? []).join(", ")}`}
            </div>
          </div>
          <div className="bg-slate-50 rounded-lg p-2">
            <div className="text-[10px] text-slate-500 font-bold">COSTO DEEPSEEK</div>
            <div className="text-sm font-bold">${Number(run.costo_estimado_usd ?? 0).toFixed(4)} USD</div>
            <div className="text-xs">{run.tokens_entrada + run.tokens_salida} tokens</div>
          </div>
          <div className="bg-slate-50 rounded-lg p-2">
            <div className="text-[10px] text-slate-500 font-bold">A REVISIÓN</div>
            <div className="text-sm font-bold">{run.a_revision}</div>
            <div className="text-xs">
              sin responsable {anomalias.sin_responsable ?? "—"} · dif. negativa {anomalias.diferencia_negativa ?? "—"}
            </div>
          </div>
        </div>
      )}

      {run && run.error && (
        <div className="mt-2 text-xs bg-red-50 text-red-700 rounded-lg px-3 py-2">Error: {run.error}</div>
      )}

      <h3 className="text-sm font-bold text-slate-700 mt-4 mb-2">
        Propuestas de conteo ({propuestas.length})
      </h3>
      {propuestas.length === 0 ? (
        <p className="text-xs text-slate-400">Sin propuestas pendientes.</p>
      ) : (
        <div className="space-y-2">
          {propuestas.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              <div className="text-xs">
                <span className="font-bold">{p.zona}</span> → {p.persona_sugerida} · {p.cantidad_items} artículos
                {p.motivo && <div className="text-slate-500">{p.motivo}</div>}
              </div>
              <button
                onClick={() => confirmarPropuesta(p.id)}
                disabled={cargando}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-green-600 text-white font-bold text-xs disabled:opacity-50"
              >
                Crear tareas
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
