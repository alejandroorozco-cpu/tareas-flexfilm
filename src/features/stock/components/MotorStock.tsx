import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";

export function MotorStock() {
  const [run, setRun] = useState<any>(null);
  const [propuestas, setPropuestas] = useState<any[]>([]);
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState("");

  async function cargarDatos() {
    const { data: runs } = await supabase.from("motor_stock_runs").select("*").order("id", { ascending: false }).limit(1);
    if (runs && runs.length > 0) setRun(runs[0]);
    const { data: props } = await supabase.from("motor_stock_propuestas").select("*").eq("estado", "PROPUESTA");
    setPropuestas(props ?? []);
  }

  async function ejecutar() {
    setCargando(true);
    setMensaje("");
    
    const { data, error } = await supabase.functions.invoke("motor-stock", {
      body: { accion: "revisar" },
    });

    setCargando(false);
    if (error) return setMensaje(`Error: ${error.message}`);
    if (data?.ok === false) return setMensaje(`Error: ${data.error}`);
    
    setMensaje(`Listo: ${data?.resumen?.pendientes} pendientes. Costo: $${data?.resumen?.costo_estimado_usd ?? 0}`);
    cargarDatos();
  }

  async function confirmar(id: number) {
    setCargando(true);
    const { data, error } = await supabase.functions.invoke("motor-stock", { 
      body: { accion: "confirmar", propuesta_ids: [id] }
    });

    setCargando(false);
    if (error) return setMensaje(`Error: ${error.message}`);
    if (data?.sinUid?.length > 0) setMensaje(`Falta UID a ${data.sinUid.join(", ")}`);
    else setMensaje(`Tareas creadas para propuesta #${id}.`);
    cargarDatos();
  }

  useEffect(() => { cargarDatos(); }, []);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4">
      <div className="flex justify-between items-center">
        <h2 className="font-bold text-slate-800">🤖 Motor de stock</h2>
        <button onClick={ejecutar} disabled={cargando} className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm disabled:opacity-50">
          {cargando ? "Revisando…" : "▶ Ejecutar revisión"}
        </button>
      </div>
      {mensaje && <div className="mt-2 text-xs bg-blue-50 text-blue-800 p-2 rounded">{mensaje}</div>}
      
      {run && (
        <div className="grid grid-cols-2 gap-2 mt-3 text-sm">
          <div className="bg-slate-50 p-2 rounded"><b>Estado:</b> {run.estado}</div>
          <div className="bg-slate-50 p-2 rounded"><b>Clasificados:</b> {run.por_cache + run.por_reglas + run.por_deepseek} / {run.pendientes}</div>
        </div>
      )}

      <h3 className="font-bold text-sm mt-4 mb-2">Propuestas ({propuestas.length})</h3>
      {propuestas.map(p => (
        <div key={p.id} className="flex justify-between items-center bg-amber-50 p-2 rounded mb-1 text-xs">
          <span>{p.zona} → {p.persona_sugerida}</span>
          <button onClick={() => confirmar(p.id)} className="bg-green-600 text-white px-2 py-1 rounded font-bold">Crear</button>
        </div>
      ))}
    </div>
  );
}