import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";
import { AlertTriangle, CheckCircle2, TrendingUp, Users, Target } from "lucide-react";

interface InventarioUsuario {
  id: number;
  item_code: string;
  locator: string;
  organization_code: string;
  cantidad_fisica: number;
  cantidad_erp_snapshot?: number | null;
  usuario_email: string;
  updated_at: string;
}

const COLORES_PIE = ["#3b82f6", "#f59e0b", "#ef4444", "#10b981"];
const COLORES_PASILLO = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#f97316"];

// Metas del plan
const META_TOTAL_ARTICULOS = 8272;
const META_DIARIA_EQUIPO = 216;

async function getAllFromTable(tableName: string, filterFn?: (query: any) => any): Promise<any[]> {
  const PAGE_SIZE = 1000;
  let allData: any[] = [];
  let from = 0;
  let hasMore = true;
  while (hasMore) {
    let query = supabase.from(tableName).select("*").range(from, from + PAGE_SIZE - 1);
    if (filterFn) query = filterFn(query);
    const { data, error } = await query;
    if (error) throw error;
    const chunk = data || [];
    allData = [...allData, ...chunk];
    hasMore = chunk.length === PAGE_SIZE;
    from += PAGE_SIZE;
  }
  return allData;
}

function getPasillo(locator: string | null | undefined): string {
  if (!locator) return "SIN ZONA";
  const loc = String(locator).trim().toUpperCase();
  const match = loc.match(/^(SP-[A-Z]{1,2})/);
  if (match) return match[1];
  const especiales = ["ROOM 9", "ROOM 10", "RMS L10", "GAVETAS", "INSPECCIÓN", "MCW", "BELTS", "DELIVERED", "PACKING", "TC"];
  for (const esp of especiales) {
    if (loc.includes(esp)) return esp;
  }
  return loc.split("-").slice(0, 2).join("-");
}

export function ReporteDiario() {
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState({
    totalArticulos: META_TOTAL_ARTICULOS,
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
      const hoy = new Date().toISOString().split("T")[0];
      
      const hace30dias = new Date();
      hace30dias.setDate(hace30dias.getDate() - 30);
      const fechaLimite = hace30dias.toISOString();

      const conteosData = await getAllFromTable("inventario_usuario", (q) =>
        q.gte("updated_at", fechaLimite)
      );

      const todosConteos = await getAllFromTable("inventario_usuario");
      const hallazgosData = await getAllFromTable("hallazgos_manuales");

      // 2. KPIs
      const contadosTotal = todosConteos.length;
      const contadosHoy = conteosData.filter(c => c.updated_at.startsWith(hoy)).length;
      const conDiferencia = todosConteos.filter(c => 
        c.cantidad_erp_snapshot && c.cantidad_fisica !== c.cantidad_erp_snapshot
      ).length;
      const enCuarentena = todosConteos.filter(c => {
        if (!c.cantidad_erp_snapshot) return false;
        return c.cantidad_fisica < c.cantidad_erp_snapshot;
      }).length;
      
      const pctAvance = Math.round((contadosTotal / META_TOTAL_ARTICULOS) * 100);
      const pctHoy = Math.round((contadosHoy / META_DIARIA_EQUIPO) * 100);

      setKpis({
        totalArticulos: META_TOTAL_ARTICULOS,
        contadosTotal,
        contadosHoy,
        conDiferencia,
        enCuarentena,
        hallazgos: hallazgosData.length,
        porcentajeAvance: pctAvance,
        avanceHoyPct: pctHoy,
      });

      // 3. Por Persona
      const hoyPorPersona: Record<string, number> = {};
      const totalPorPersona: Record<string, number> = {};
      
      conteosData.forEach(c => {
        const email = c.usuario_email?.split("@")[0] || "Sin asignar";
        hoyPorPersona[email] = (hoyPorPersona[email] || 0) + 1;
      });
      todosConteos.forEach(c => {
        const email = c.usuario_email?.split("@")[0] || "Sin asignar";
        totalPorPersona[email] = (totalPorPersona[email] || 0) + 1;
      });
      setPorPersonaHoy(hoyPorPersona);
      setPorPersonaTotal(totalPorPersona);

      // 4. Por Pasillo
      const stockData = await getAllFromTable("stock_almacen", (q) =>
        q.in("organization_code", ["MAW", "MOW", "MCW", "MSW", "MXW"])
      );
      
      const pasilloMap: Record<string, { contados: number; total: number }> = {};
      stockData.forEach((s: any) => {
        const p = getPasillo(s.locator);
        if (!pasilloMap[p]) pasilloMap[p] = { contados: 0, total: 0 };
        pasilloMap[p].total++;
      });
      todosConteos.forEach((c: any) => {
        const p = getPasillo(c.locator);
        if (pasilloMap[p]) pasilloMap[p].contados++;
      });
      setPorPasillo(pasilloMap);

      // 5. Historial de días (Avance en el Tiempo)
      const diasMap: Record<string, number> = {};
      conteosData.forEach(c => {
        const d = c.updated_at.split("T")[0];
        diasMap[d] = (diasMap[d] || 0) + 1;
      });
      
      let acumulado = 0;
      const historialArr = Object.entries(diasMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([fecha, contados]) => {
          acumulado += contados;
          return {
            fecha: new Date(fecha + "T12:00:00").toLocaleDateString("es-MX", { day: "2-digit", month: "short" }),
            contados,
            acumulado,
            meta: Math.round((META_TOTAL_ARTICULOS / 60) * (Object.keys(diasMap).indexOf(fecha) + 1))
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

  const datosEstadoPie = useMemo(() => {
    return [
      { name: "Contados", value: kpis.contadosTotal },
      { name: "Pendientes", value: META_TOTAL_ARTICULOS - kpis.contadosTotal },
      { name: "Cuarentena", value: kpis.enCuarentena },
      { name: "Hallazgos", value: kpis.hallazgos },
    ].filter(d => d.value > 0);
  }, [kpis]);

  const getSemaforoHoy = () => {
    if (kpis.avanceHoyPct >= 95) return { color: "bg-green-100 text-green-800 border-green-300", icon: CheckCircle2, texto: "Meta diaria cumplida" };
    if (kpis.avanceHoyPct >= 80) return { color: "bg-yellow-100 text-yellow-800 border-yellow-300", icon: AlertTriangle, texto: "Un poco atrasado, usa el colchón" };
    return { color: "bg-red-100 text-red-800 border-red-300", icon: AlertTriangle, texto: "Atrasado, requiere revisión" };
  };

  if (loading) {
    return <div className="p-10 text-center text-slate-400">Cargando Dashboard del Plan...</div>;
  }

  const semaforo = getSemaforoHoy();

  return (
    <div className="space-y-6">
      
      {/* HEADER */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-start justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Dashboard de Inventario (Plan 2 Meses)</h2>
          <p className="text-sm text-slate-500">18 nov 2026 – 18 ene 2027 · Meta: {META_TOTAL_ARTICULOS.toLocaleString()} artículos</p>
        </div>
        <button onClick={cargarDatos} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700">
          🔄 Actualizar
        </button>
      </div>

      {/* SEMÁFORO DIARIO Y KPIs */}
      <div className={`border-l-4 rounded-lg p-4 flex items-center gap-4 ${semaforo.color}`}>
        <semaforo.icon className="w-8 h-8" />
        <div>
          <div className="text-xs font-bold uppercase opacity-75">Ritmo de hoy</div>
          <div className="text-lg font-bold">{semaforo.texto}</div>
          <div className="text-sm font-medium">{kpis.contadosHoy} de {META_DIARIA_EQUIPO} artículos de la meta diaria ({kpis.avanceHoyPct}%)</div>
        </div>
      </div>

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
        <div className="bg-white border-l-4 border-red-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Con Diferencia</div>
          <div className="text-2xl font-bold text-red-600">{kpis.conDiferencia}</div>
        </div>
        <div className="bg-white border-l-4 border-orange-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Cuarentena (Faltantes)</div>
          <div className="text-2xl font-bold text-orange-600">{kpis.enCuarentena}</div>
        </div>
        <div className="bg-white border-l-4 border-cyan-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Hallazgos (Sobrantes)</div>
          <div className="text-2xl font-bold text-cyan-600">{kpis.hallazgos}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* GRÁFICA: AVANCE EN EL TIEMPO */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
          <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
            📈 Avance en el Tiempo
          </h3>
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
                <Line type="monotone" dataKey="meta" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 5" name="Meta" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* GRÁFICA: ESTADO GENERAL (PIE) */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
          <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
            🥧 Estado General
          </h3>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={datosEstadoPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={3}
                  label={({ name, value }) => `${name}: ${value}`}
                  labelLine={{ stroke: "#94a3b8" }}
                >
                  {datosEstadoPie.map((_, i) => <Cell key={i} fill={COLORES_PIE[i % COLORES_PIE.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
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
                    <td className="py-2 font-semibold capitalize text-slate-700">{persona}</td>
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

    </div>
  );
}