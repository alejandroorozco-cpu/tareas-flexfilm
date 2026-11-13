import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";

interface InventarioUsuario {
  id: number;
  item_code: string;
  locator: string;
  organization_code: string;
  cantidad_fisica: number;
  cantidad_erp_snapshot?: number | null;
  fecha_caducidad?: string | null;
  estado?: string | null;
  comentarios?: string | null;
  usuario_email: string;
  updated_at: string;
}

interface KPIs {
  totalArticulos: number;
  totalLocators: number;
  contados: number;
  contadosHoy: number;
  pendientes: number;
  conDiferencia: number;
  enCuarentena: number;
  hallazgos: number;
  porcentajeAvance: number;
  porPersona: Record<string, number>;
  porPasillo: Record<string, { contados: number; total: number }>;
  porDia: Record<string, number>;
}

const COLORES_PIE = ["#3b82f6", "#f59e0b", "#ef4444", "#10b981"];
const COLORES_PASILLO = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#f97316"];

// 🔥 Función auxiliar: trae TODOS los registros de una tabla con paginación
async function getAllFromTable(
  tableName: string,
  filterFn?: (query: any) => any
): Promise<any[]> {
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

// 🔥 Función auxiliar: extrae el pasillo/área del locator
function getPasillo(locator: string | null | undefined): string {
  if (!locator) return "SIN ZONA";
  const loc = String(locator).trim().toUpperCase();

  // Pasillos con formato SP-XX (SP-A01 → SP-A)
  const match = loc.match(/^(SP-[A-Z]{1,2})/);
  if (match) return match[1];

  // Zonas especiales (Room 9, RMS L10, etc.)
  const especiales = ["ROOM 9", "ROOM 10", "RMS L10", "GAVETAS", "INSPECCIÓN", "INSPECCION", "MCW", "BELTS", "DELIVERED", "PACKING", "TC"];
  for (const esp of especiales) {
    if (loc.includes(esp)) return esp;
  }

  // Fallback: primeros 2 segmentos del locator
  return loc.split("-").slice(0, 2).join("-");
}

export function ReporteDiario() {
  const [loading, setLoading] = useState(true);
  const [fechaDesde, setFechaDesde] = useState(() => {
    const hoy = new Date();
    hoy.setDate(hoy.getDate() - 30);
    return hoy.toISOString().split("T")[0];
  });
  const [fechaHasta, setFechaHasta] = useState(() => new Date().toISOString().split("T")[0]);
  const [kpis, setKpis] = useState<KPIs | null>(null);
  const [registros, setRegistros] = useState<InventarioUsuario[]>([]);
  const [vista, setVista] = useState<"dia" | "acumulado">("acumulado");

  const cargarDatos = async () => {
    try {
      setLoading(true);

      // 🔥 Traer TODO el stock del almacén con paginación
      const stockData = await getAllFromTable("stock_almacen", (q) =>
        q.in("organization_code", ["MAW", "MOW", "MCW", "MSW", "MXW"])
      );
      
      const totalArticulos = stockData?.length || 0;
      const locatorsUnicos = new Set(stockData?.map((s: any) => s.locator).filter(Boolean));
      const totalLocators = locatorsUnicos.size;

      // 🔥 Traer TODOS los conteos del rango con paginación
      const conteosData = await getAllFromTable("inventario_usuario", (q) =>
        q.gte("updated_at", `${fechaDesde}T00:00:00`).lte("updated_at", `${fechaHasta}T23:59:59`)
      );

      // 🔥 Traer TODOS los conteos (acumulado) con paginación
      const todosConteos = await getAllFromTable("inventario_usuario");

      // 🔥 Traer TODOS los hallazgos con paginación
      const hallazgosData = await getAllFromTable("hallazgos_manuales", (q) =>
        q.gte("created_at", `${fechaDesde}T00:00:00`).lte("created_at", `${fechaHasta}T23:59:59`)
      );

      const hoy = new Date().toISOString().split("T")[0];
      const conteosHoy = conteosData?.filter(c => c.updated_at.startsWith(hoy)) || [];
      
      const porPersona: Record<string, number> = {};
      conteosData?.forEach(c => {
        const email = c.usuario_email || "Sin asignar";
        const nombre = email.split("@")[0];
        porPersona[nombre] = (porPersona[nombre] || 0) + 1;
      });

      const porPasillo: Record<string, { contados: number; total: number }> = {};
      stockData?.forEach((s: any) => {
        const prefijo = getPasillo(s.locator);
        if (!porPasillo[prefijo]) porPasillo[prefijo] = { contados: 0, total: 0 };
        porPasillo[prefijo].total++;
      });
      conteosData?.forEach((c: any) => {
        const prefijo = getPasillo(c.locator);
        if (porPasillo[prefijo]) porPasillo[prefijo].contados++;
      });

      // 🔥 Agrupar por día para la línea de tiempo
      const porDia: Record<string, number> = {};
      conteosData?.forEach(c => {
        const dia = c.updated_at.split("T")[0];
        porDia[dia] = (porDia[dia] || 0) + 1;
      });

      const conDiferencia = conteosData?.filter(c => 
        c.cantidad_erp_snapshot && c.cantidad_fisica !== c.cantidad_erp_snapshot
      ).length || 0;

      const enCuarentena = conteosData?.filter(c => {
        if (!c.cantidad_erp_snapshot) return false;
        return c.cantidad_fisica < c.cantidad_erp_snapshot;
      }).length || 0;

      const nuevosKpis: KPIs = {
        totalArticulos,
        totalLocators,
        contados: todosConteos?.length || 0,
        contadosHoy: conteosHoy.length,
        pendientes: totalArticulos - (todosConteos?.length || 0),
        conDiferencia,
        enCuarentena,
        hallazgos: hallazgosData?.length || 0,
        porcentajeAvance: totalArticulos > 0 ? Math.round(((todosConteos?.length || 0) / totalArticulos) * 100) : 0,
        porPersona,
        porPasillo,
        porDia,
      };

      setKpis(nuevosKpis);
      setRegistros(conteosData || []);
    } catch (e) {
      console.error(e);
      toast.error("Error al cargar datos: " + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, [fechaDesde, fechaHasta]);

  // 📊 Datos para gráficas
  const datosLineaTiempo = useMemo(() => {
    if (!kpis) return [];
    const dias = Object.keys(kpis.porDia).sort();
    let acumulado = 0;
    return dias.map(dia => {
      acumulado += kpis.porDia[dia];
      return {
        fecha: new Date(dia + "T12:00:00").toLocaleDateString("es-MX", { day: "2-digit", month: "short" }),
        contados: kpis.porDia[dia],
        acumulado,
        meta: Math.round((kpis.totalArticulos / 60) * (dias.indexOf(dia) + 1)), // meta: total/60 días
      };
    });
  }, [kpis]);

  const datosEstadoPie = useMemo(() => {
    if (!kpis) return [];
    return [
      { name: "Contados", value: kpis.contados },
      { name: "Pendientes", value: kpis.pendientes },
      { name: "Cuarentena", value: kpis.enCuarentena },
      { name: "Hallazgos", value: kpis.hallazgos },
    ].filter(d => d.value > 0);
  }, [kpis]);

  const datosPersonas = useMemo(() => {
    if (!kpis) return [];
    return Object.entries(kpis.porPersona)
      .sort(([, a], [, b]) => b - a)
      .map(([nombre, count]) => ({ nombre, contados: count }));
  }, [kpis]);



  if (loading) {
    return (
      <div className="p-10 text-center text-slate-400">
        <div className="animate-spin inline-block w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full mb-2"></div>
        <p>Cargando reporte...</p>
      </div>
    );
  }

  if (!kpis) return <div className="p-10 text-center text-slate-400">No hay datos</div>;

  const colorSemaforo = kpis.porcentajeAvance >= 95 
    ? "bg-green-100 text-green-800 border-green-300" 
    : kpis.porcentajeAvance >= 80 
      ? "bg-yellow-100 text-yellow-800 border-yellow-300" 
      : "bg-red-100 text-red-800 border-red-300";

  return (
    <div className="space-y-6">
      {/* Filtros */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Desde</label>
            <input type="date" value={fechaDesde} onChange={e => setFechaDesde(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hasta</label>
            <input type="date" value={fechaHasta} onChange={e => setFechaHasta(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm" />
          </div>
          <button onClick={cargarDatos} className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700">
            🔄 Actualizar
          </button>
          <div className="flex gap-1 ml-auto">
            <button onClick={() => setVista("dia")} className={`px-4 py-1.5 text-sm font-bold rounded-lg ${vista === "dia" ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"}`}>📅 Del Día</button>
            <button onClick={() => setVista("acumulado")} className={`px-4 py-1.5 text-sm font-bold rounded-lg ${vista === "acumulado" ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"}`}>📊 Acumulado</button>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-white border-l-4 border-blue-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Total a contar</div>
          <div className="text-2xl font-bold text-slate-800">{kpis.totalArticulos.toLocaleString()}</div>
          <div className="text-[10px] text-slate-400">{kpis.totalLocators.toLocaleString()} locators</div>
        </div>
        <div className="bg-white border-l-4 border-green-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Contados ({vista})</div>
          <div className="text-2xl font-bold text-green-600">{vista === "dia" ? kpis.contadosHoy.toLocaleString() : kpis.contados.toLocaleString()}</div>
        </div>
        <div className={`border-l-4 rounded-lg p-4 shadow-sm ${colorSemaforo}`}>
          <div className="text-[10px] font-bold uppercase opacity-75">% Avance</div>
          <div className="text-2xl font-bold">{kpis.porcentajeAvance}%</div>
          <div className="text-[10px]">{kpis.pendientes.toLocaleString()} pendientes</div>
        </div>
        <div className="bg-white border-l-4 border-red-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Con diferencia</div>
          <div className="text-2xl font-bold text-red-600">{kpis.conDiferencia}</div>
        </div>
        <div className="bg-white border-l-4 border-orange-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Cuarentena</div>
          <div className="text-2xl font-bold text-orange-600">{kpis.enCuarentena}</div>
        </div>
        <div className="bg-white border-l-4 border-cyan-500 rounded-lg p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Hallazgos</div>
          <div className="text-2xl font-bold text-cyan-600">{kpis.hallazgos}</div>
        </div>
      </div>

      {/* 📊 Gráficas - Fila 1: Línea de tiempo + Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Línea de tiempo */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 lg:col-span-2">
          <h3 className="font-bold text-slate-700 mb-3">📈 Avance en el Tiempo</h3>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={datosLineaTiempo} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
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

        {/* Pie de estado */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
          <h3 className="font-bold text-slate-700 mb-3">🥧 Estado General</h3>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={datosEstadoPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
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

      {/* 📊 Gráficas - Fila 2: Personas + Pasillos */}
      <div className="grid grid-cols-1 gap-4">
        {/* Por persona */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
          <h3 className="font-bold text-slate-700 mb-3">👥 Avance por Persona</h3>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={datosPersonas} layout="vertical" margin={{ top: 5, right: 20, left: 60, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis dataKey="nombre" type="category" tick={{ fontSize: 11 }} width={80} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="contados" fill="#3b82f6" radius={[0, 6, 6, 0]} name="Contados" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>


      </div>

      {/* Tabla de registros */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="bg-slate-800 text-white px-5 py-3 flex justify-between items-center">
          <h3 className="font-bold">📋 Registros del Período</h3>
          <span className="text-xs opacity-75">{registros.length} registros</span>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-slate-700 sticky top-0">
              <tr>
                <th className="p-2 text-left">Fecha</th>
                <th className="p-2 text-left">Responsable</th>
                <th className="p-2 text-left">Código</th>
                <th className="p-2 text-left">Locator</th>
                <th className="p-2 text-left">Org</th>
                <th className="p-2 text-right">ERP</th>
                <th className="p-2 text-right">Físico</th>
                <th className="p-2 text-right">Dif</th>
                <th className="p-2 text-left">Estado</th>
                <th className="p-2 text-left">Comentarios</th>
              </tr>
            </thead>
            <tbody>
              {registros.length === 0 ? (
                <tr><td colSpan={10} className="p-6 text-center text-slate-400">Sin registros</td></tr>
              ) : (
                registros.map(r => {
                  const erp = r.cantidad_erp_snapshot || 0;
                  const fisico = r.cantidad_fisica || 0;
                  const dif = fisico - erp;
                  return (
                    <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="p-2 text-slate-500 whitespace-nowrap">
                        {new Date(r.updated_at).toLocaleDateString("es-MX")} {new Date(r.updated_at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                      </td>
                      <td className="p-2">{r.usuario_email?.split("@")[0] || "-"}</td>
                      <td className="p-2 font-bold text-blue-600">{r.item_code}</td>
                      <td className="p-2">{r.locator}</td>
                      <td className="p-2 text-slate-500">{r.organization_code}</td>
                      <td className="p-2 text-right font-medium">{erp}</td>
                      <td className="p-2 text-right font-bold">{fisico}</td>
                      <td className="p-2 text-right">
                        {dif === 0 ? (
                          <span className="text-slate-400">0</span>
                        ) : dif > 0 ? (
                          <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded font-bold">+{dif}</span>
                        ) : (
                          <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded font-bold">{dif}</span>
                        )}
                      </td>
                      <td className="p-2">
                        {r.estado ? (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.estado === "Excelente" ? "bg-green-100 text-green-800" :
                            r.estado === "Bueno" ? "bg-blue-100 text-blue-800" :
                            r.estado === "Malo" ? "bg-red-100 text-red-800" :
                            "bg-slate-100 text-slate-600"
                          }`}>{r.estado}</span>
                        ) : <span className="text-slate-400">-</span>}
                      </td>
                      <td className="p-2 text-slate-500 max-w-[200px] truncate" title={r.comentarios || ""}>
                        {r.comentarios || "-"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}