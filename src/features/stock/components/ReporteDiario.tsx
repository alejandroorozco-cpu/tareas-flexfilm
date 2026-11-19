import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import {
  LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";
import { AlertTriangle, CheckCircle2, TrendingUp, Users, Target } from "lucide-react";
import { ModalDetallePersona } from "./ModalDetallePersona";


const COLORES_PASILLO = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#f97316"];

const META_DIARIA_EQUIPO = 280;


export function ReporteDiario() {
  const [loading, setLoading] = useState(true);
  const [personaSeleccionada, setPersonaSeleccionada] = useState<string | null>(null);
  const [kpis, setKpis] = useState({
    totalArticulos: 0,
    contadosTotal: 0,
    contadosHoy: 0,
    conDiferencia: 0,
    enCuarentena: 0,
    hallazgos: 0,
    porcentajeAvance: 0,
    avanceHoyPct: 0,
  });
  
  const [porPersonaHoy, setPorPersonaHoy] = useState<Record<string, number>>({});
  const [porPersonaTotal, setPorPersonaTotal] = useState<Record<string, number>>({});
  const [porPasillo, setPorPasillo] = useState<Record<string, { contados: number; total: number }>>({});
  const [historialDias, setHistorialDias] = useState<{ fecha: string; contados: number; acumulado: number }[]>([]);

  const cargarDatos = async () => {
    try {
      setLoading(true);
      
      // 1. KPIs Globales
      const { data: kpiData, error: kpiErr } = await supabase
        .from("v_dashboard_kpis")
        .select("*")
        .single();
      if (kpiErr) throw kpiErr;

      const totalArticulos = kpiData.total_articulos || 0;
      const contadosTotal = kpiData.contados_total || 0;
      const contadosHoy = kpiData.contados_hoy || 0;
      
      const pctAvance = totalArticulos > 0 ? Math.round((contadosTotal / totalArticulos) * 100) : 0;
      const pctHoy = Math.round((contadosHoy / META_DIARIA_EQUIPO) * 100);

      setKpis({
        totalArticulos,
        contadosTotal,
        contadosHoy,
        conDiferencia: kpiData.con_diferencia || 0,
        enCuarentena: kpiData.en_cuarentena || 0,
        hallazgos: kpiData.hallazgos || 0,
        porcentajeAvance: pctAvance,
        avanceHoyPct: pctHoy,
      });

      // 2. Por Persona
      const { data: personasData } = await supabase.from("v_dashboard_personas").select("*");
      const hoyPorPersona: Record<string, number> = {};
      const totalPorPersona: Record<string, number> = {};
      
      personasData?.forEach(p => {
        const email = p.usuario_email?.split("@")[0] || "Sin asignar";
        hoyPorPersona[email] = p.hoy;
        totalPorPersona[email] = p.total;
      });
      setPorPersonaHoy(hoyPorPersona);
      setPorPersonaTotal(totalPorPersona);

      // 3. Por Pasillo
      const { data: pasillosData } = await supabase.from("v_dashboard_pasillos").select("*");
      const pasilloMap: Record<string, { contados: number; total: number }> = {};
      
      pasillosData?.forEach(p => {
        pasilloMap[p.pasillo] = { contados: p.contados, total: p.total };
      });
      setPorPasillo(pasilloMap);

      // 4. Historial de días
      const { data: historialData } = await supabase.from("v_dashboard_historial").select("*");
      let acumulado = 0;
      const historialArr = (historialData || []).map((h: any) => {
        acumulado += h.contados;
        return {
          fecha: new Date(h.fecha + "T12:00:00").toLocaleDateString("es-MX", { day: "2-digit", month: "short" }),
          contados: h.contados,
          acumulado,
        };
      });
      setHistorialDias(historialArr);

    } catch (e) {
      console.error(e);
      toast.error("Error al cargar datos: " + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    cargarDatos();
  }, []);

  const datosPasillos = useMemo(() => {
    return Object.entries(porPasillo)
      .filter(([_, v]) => v.total > 0)
      .sort((a, b) => b[1].total - a[1].total)
      .map(([pasillo, v]) => ({
        pasillo,
        pct: Math.round((v.contados / v.total) * 100),
      }));
  }, [porPasillo]);

  const getSemaforoHoy = () => {
    if (kpis.avanceHoyPct >= 95) return { color: "bg-green-100 text-green-800 border-green-300", icon: CheckCircle2, texto: "Meta diaria cumplida" };
    if (kpis.avanceHoyPct >= 80) return { color: "bg-yellow-100 text-yellow-800 border-yellow-300", icon: AlertTriangle, texto: "Un poco atrasado, usa el colchón" };
    return { color: "bg-red-100 text-red-800 border-red-300", icon: AlertTriangle, texto: "Atrasado, requiere revisión" };
  };

  if (loading) {
    return <div className="p-10 text-center text-slate-400">Cargando Dashboard...</div>;
  }

  const semaforo = getSemaforoHoy();

  return (
    <div className="space-y-6">
      
      <ModalDetallePersona personaQuery={personaSeleccionada} onClose={() => setPersonaSeleccionada(null)} />

      {/* HEADER */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-start justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Dashboard de Inventario</h2>
          <p className="text-sm text-slate-500">Avance en tiempo real del conteo</p>
        </div>
        <button onClick={cargarDatos} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700">
          🔄 Actualizar
        </button>
      </div>

      {/* SEMÁFORO DIARIO */}
      <div className={`border-l-4 rounded-lg p-4 flex items-center gap-4 ${semaforo.color}`}>
        <semaforo.icon className="w-8 h-8" />
        <div>
          <div className="text-xs font-bold uppercase opacity-75">Ritmo de hoy</div>
          <div className="text-lg font-bold">{semaforo.texto}</div>
          <div className="text-sm font-medium">{kpis.contadosHoy} de {META_DIARIA_EQUIPO} artículos ({kpis.avanceHoyPct}%)</div>
        </div>
      </div>

      {/* KPIs GLOBALES */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-white border-l-4 border-blue-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Total a contar</div>
          <div className="text-2xl font-bold text-slate-800">{kpis.totalArticulos.toLocaleString()}</div>
        </div>
        <div className="bg-white border-l-4 border-green-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Contados Totales</div>
          <div className="text-2xl font-bold text-green-600">{kpis.contadosTotal.toLocaleString()}</div>
        </div>
        <div className="bg-white border-l-4 border-indigo-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">% Avance Global</div>
          <div className="text-2xl font-bold text-indigo-600">{kpis.porcentajeAvance}%</div>
        </div>
        <div className="bg-white border-l-4 border-orange-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Faltan</div>
          <div className="text-2xl font-bold text-orange-600">{(kpis.totalArticulos - kpis.contadosTotal).toLocaleString()}</div>
        </div>
        <div className="bg-white border-l-4 border-red-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Con Diferencia</div>
          <div className="text-2xl font-bold text-red-600">{kpis.conDiferencia}</div>
        </div>
        <div className="bg-white border-l-4 border-cyan-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Hallazgos</div>
          <div className="text-2xl font-bold text-cyan-600">{kpis.hallazgos}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* AVANCE POR PERSONA */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-5 h-5 text-slate-400" />
            <h3 className="font-bold text-slate-800">Avance por Persona</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-bold text-slate-500 border-b">
                  <th className="pb-2">Contador</th>
                  <th className="pb-2 text-center">Hoy</th>
                  <th className="pb-2 text-right">Acumulado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Object.keys(porPersonaTotal).sort((a,b) => porPersonaTotal[b] - porPersonaTotal[a]).map(persona => (
                  <tr key={persona} className="hover:bg-slate-50">
                    <td className="py-2 font-semibold capitalize"><button type="button" onClick={() => setPersonaSeleccionada(persona)} title="Ver movimientos, transferencias y hallazgos" className="text-blue-700 hover:text-blue-900 hover:underline cursor-pointer capitalize text-left">{persona}</button></td>
                    <td className="py-2 text-center text-slate-600 font-medium">{porPersonaHoy[persona] || 0}</td>
                    <td className="py-2 text-right text-slate-800 font-bold">{porPersonaTotal[persona] || 0}</td>
                  </tr>
                ))}
                {Object.keys(porPersonaTotal).length === 0 && (
                  <tr><td colSpan={3} className="py-4 text-center text-slate-400">Sin conteos aún</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* AVANCE POR PASILLO */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Target className="w-5 h-5 text-slate-400" />
            <h3 className="font-bold text-slate-800">Avance por Pasillo / Zona</h3>
          </div>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2">
            {datosPasillos.map((p, i) => (
              <div key={i}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700">{p.pasillo}</span>
                  <span className="font-bold text-slate-700">{p.pct}%</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all" style={{ width: `${p.pct}%`, backgroundColor: COLORES_PASILLO[i % COLORES_PASILLO.length] }} />
                </div>
              </div>
            ))}
            {datosPasillos.length === 0 && <p className="text-sm text-slate-400 text-center py-4">Sin datos</p>}
          </div>
        </div>

      </div>

      {/* GRÁFICA DE AVANCE */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-slate-400" />
          <h3 className="font-bold text-slate-800">Ritmo de Conteo (Últimos 30 días)</h3>
        </div>
        <div style={{ height: 280 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={historialDias} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="fecha" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="contados" stroke="#3b82f6" strokeWidth={2} name="Contados/día" dot={{ r: 3 }} />
              <Line type="monotone" dataKey="acumulado" stroke="#10b981" strokeWidth={2} name="Acumulado" dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

    </div>
  );
}