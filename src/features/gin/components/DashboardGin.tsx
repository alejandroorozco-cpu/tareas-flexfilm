import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  listarPendientesGinAgrupados,
  normalizarTextoGin,
  type GinPendienteAgrupado,
} from "../services/ginService";

const PALETA_MOTIVOS = [
  "#f87171", "#fbbf24", "#60a5fa", "#34d399", "#a78bfa",
  "#f472b6", "#fb923c", "#22d3ee", "#4ade80", "#e879f9",
  "#94a3b8", "#facc15", "#38bdf8", "#fb7185", "#84cc16",
];

function obtenerClaveSemanaISO(fechaStr: string | null): string | null {
  if (!fechaStr) return null;
  const d = new Date(fechaStr);
  if (Number.isNaN(d.getTime())) return null;

  const temp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${temp.getUTCFullYear()}-S${String(weekNo).padStart(2, "0")}`;
}

function canonizarComprador(nombre: string): string {
  const norm = normalizarTextoGin(nombre);
  if (!norm) return "Sin asignar";
  // Unifica "Ximena Escamilla" con "Ximena Escamilla Moran" para métricas limpias
  if (norm.startsWith("ximena escamilla")) return "Ximena Escamilla Moran";
  return nombre.trim();
}

export function DashboardGin() {
  const [registros, setRegistros] = useState<GinPendienteAgrupado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [compradorFiltro, setCompradorFiltro] = useState("Todos");

  const cargarDatos = async () => {
    setCargando(true);
    try {
      const data = await listarPendientesGinAgrupados();
      setRegistros(data);
    } catch (e) {
      toast.error("Error cargando métricas GIN: " + (e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const compradoresUnicos = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const r of registros) {
      const label = canonizarComprador(r.comprador_nombre);
      const key = normalizarTextoGin(label);
      if (!mapa.has(key)) mapa.set(key, label);
    }
    return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b));
  }, [registros]);

  const filtrados = useMemo(() => {
    if (compradorFiltro === "Todos") return registros;
    const target = normalizarTextoGin(compradorFiltro);
    return registros.filter((r) => normalizarTextoGin(canonizarComprador(r.comprador_nombre)) === target);
  }, [registros, compradorFiltro]);

  const metricas = useMemo(() => {
    const total = filtrados.length;
    const cerrados = filtrados.filter((r) => r.estatus === "Cerrado").length;
    const abiertos = total - cerrados;
    const pctCerrados = total > 0 ? ((cerrados / total) * 100).toFixed(1) : "0.0";
    const pctAbiertos = total > 0 ? ((abiertos / total) * 100).toFixed(1) : "0.0";

    // Dona Cerrados vs Abiertos
    const pieEstado = [
      { name: "Cerrados (con GIN)", value: cerrados, color: "#10b981" },
      { name: "Abiertos (sin GIN)", value: abiertos, color: "#ef4444" },
    ];

    // Barras apiladas por comprador (siempre muestra todos para comparar, o el seleccionado)
    const mapaBuyers = new Map<string, { comprador: string; Cerrados: number; Abiertos: number; Total: number }>();
    for (const r of filtrados) {
      const nombre = canonizarComprador(r.comprador_nombre);
      const key = normalizarTextoGin(nombre);
      const entry = mapaBuyers.get(key) || { comprador: nombre, Cerrados: 0, Abiertos: 0, Total: 0 };
      if (r.estatus === "Cerrado") entry.Cerrados += 1;
      else entry.Abiertos += 1;
      entry.Total += 1;
      mapaBuyers.set(key, entry);
    }
    const porComprador = Array.from(mapaBuyers.values()).sort((a, b) => b.Total - a.Total);

    // Tendencia semanal y Nuevos vs Cerrados por semana
    const semanasMap = new Map<string, { week: string; nuevos: number; cerrados: number }>();
    for (const r of filtrados) {
      const wIni = obtenerClaveSemanaISO(r.fecha_inicio);
      if (wIni) {
        const s = semanasMap.get(wIni) || { week: wIni, nuevos: 0, cerrados: 0 };
        s.nuevos += 1;
        semanasMap.set(wIni, s);
      }
      if (r.estatus === "Cerrado") {
        const wCierre = obtenerClaveSemanaISO(r.fecha_cierre || r.fecha_inicio);
        if (wCierre) {
          const s = semanasMap.get(wCierre) || { week: wCierre, nuevos: 0, cerrados: 0 };
          s.cerrados += 1;
          semanasMap.set(wCierre, s);
        }
      }
    }

    const semanasOrdenadas = Array.from(semanasMap.values()).sort((a, b) => a.week.localeCompare(b.week));
    let acumAperturas = 0;
    let acumCierres = 0;
    const tendenciaSemanal = semanasOrdenadas.map((s) => {
      acumAperturas += s.nuevos;
      acumCierres += s.cerrados;
      return {
        week: s.week,
        Nuevos: s.nuevos,
        CerradosSem: s.cerrados,
        AcumAperturas: acumAperturas,
        AcumCierres: acumCierres,
        Abiertos: Math.max(0, acumAperturas - acumCierres),
      };
    });

    // Motivos de pendientes abiertos
    const motivosMap = new Map<string, number>();
    for (const r of filtrados) {
      if (r.estatus === "Pendiente") {
        const m = r.motivo || "Sin motivo";
        motivosMap.set(m, (motivosMap.get(m) || 0) + 1);
      }
    }
    const porMotivoAbierto = Array.from(motivosMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    return {
      total,
      cerrados,
      abiertos,
      pctCerrados,
      pctAbiertos,
      pieEstado,
      porComprador,
      tendenciaSemanal,
      porMotivoAbierto,
    };
  }, [filtrados]);

  const exportarExcel = () => {
    try {
      const filasExcel = filtrados.flatMap((p) =>
        p.partidas.length > 0
          ? p.partidas.map((it) => ({
              PEN: p.pen,
              Estatus: p.estatus,
              "Fecha Inicio": new Date(p.fecha_inicio).toLocaleDateString("es-MX"),
              PO: p.po,
              Proveedor: p.proveedor,
              Factura: p.factura,
              "Fecha Factura": p.fecha_factura || "",
              Codigo: it.codigo,
              Descripcion: it.descripcion_material,
              Cantidad: it.cantidad,
              Unidad: p.unidad,
              Ubicacion: it.ubicacion,
              Motivo: p.motivo,
              Comprador: p.comprador_nombre,
              "Elaborado Por": p.elaborado_por_nombre,
              "Comentarios Almacen": p.comentarios_almacen,
              GINS: p.gins || "",
              "Comentarios Comprador": p.comentarios_comprador || "",
              "Fecha Cierre": p.fecha_cierre ? new Date(p.fecha_cierre).toLocaleDateString("es-MX") : "",
            }))
          : [
              {
                PEN: p.pen,
                Estatus: p.estatus,
                "Fecha Inicio": new Date(p.fecha_inicio).toLocaleDateString("es-MX"),
                PO: p.po,
                Proveedor: p.proveedor,
                Factura: p.factura,
                "Fecha Factura": p.fecha_factura || "",
                Codigo: "",
                Descripcion: "",
                Cantidad: 0,
                Unidad: p.unidad,
                Ubicacion: "",
                Motivo: p.motivo,
                Comprador: p.comprador_nombre,
                "Elaborado Por": p.elaborado_por_nombre,
                "Comentarios Almacen": p.comentarios_almacen,
                GINS: p.gins || "",
                "Comentarios Comprador": p.comentarios_comprador || "",
                "Fecha Cierre": p.fecha_cierre ? new Date(p.fecha_cierre).toLocaleDateString("es-MX") : "",
              },
            ]
      );

      const ws = XLSX.utils.json_to_sheet(filasExcel);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Pendientes_GIN");
      XLSX.writeFile(wb, `Reporte_GIN_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success("Excel descargado correctamente");
    } catch (e) {
      toast.error("Error al exportar Excel: " + (e as Error).message);
    }
  };

  if (cargando) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Calculando indicadores y gráficas GIN…
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-5">
      {/* Barra superior de filtros y exportación */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-800">Analítica y Seguimiento GIN</h2>
          <p className="text-xs text-slate-500">
            Métricas calculadas por folio único (PEN) en tiempo real desde Supabase
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={compradorFiltro}
            onChange={(e) => setCompradorFiltro(e.target.value)}
            className="border border-slate-300 bg-white rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-violet-500"
          >
            <option value="Todos">👥 Todos los compradores</option>
            {compradoresUnicos.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            onClick={cargarDatos}
            className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 transition"
            title="Actualizar datos"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={exportarExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-sm"
          >
            <Download className="w-3.5 h-3.5" /> Descargar Excel
          </button>
        </div>
      </div>

      {/* KPIs principales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Pendientes Únicos
          </span>
          <div className="text-3xl font-extrabold text-blue-600 mt-1">{metricas.total}</div>
          <span className="text-xs text-slate-400">Folios PEN registrados</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Cerrados (con GIN)
          </span>
          <div className="text-3xl font-extrabold text-emerald-600 mt-1">{metricas.cerrados}</div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${metricas.pctCerrados}%` }} />
          </div>
          <span className="text-xs text-emerald-700 font-semibold mt-1 inline-block">{metricas.pctCerrados}% resuelto</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Abiertos (sin GIN)
          </span>
          <div className="text-3xl font-extrabold text-rose-600 mt-1">{metricas.abiertos}</div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div className="h-full bg-rose-500 rounded-full" style={{ width: `${metricas.pctAbiertos}%` }} />
          </div>
          <span className="text-xs text-rose-700 font-semibold mt-1 inline-block">{metricas.pctAbiertos}% pendiente</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Compradores Activos
          </span>
          <div className="text-3xl font-extrabold text-violet-600 mt-1">{metricas.porComprador.length}</div>
          <span className="text-xs text-slate-400">Con folios asignados</span>
        </div>
      </div>

      {/* Fila 1: Dona Cerrados vs Abiertos + Barras Apiladas por Comprador */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-3">🟢 Cerrados vs 🔴 Abiertos</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={metricas.pieEstado}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={95}
                  paddingAngle={4}
                  label={({ name = "", percent = 0 }) => `${String(name).split(" ")[0]} ${((percent || 0) * 100).toFixed(0)}%`}
                >
                  {metricas.pieEstado.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-3">👥 Pendientes por Comprador</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metricas.porComprador} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis
                  dataKey="comprador"
                  type="category"
                  width={130}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => (v.length > 18 ? v.slice(0, 17) + "…" : v)}
                />
                <Tooltip />
                <Legend />
                <Bar dataKey="Cerrados" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Abiertos" stackId="a" fill="#ef4444" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Fila 2: Tendencia Semanal Acumulada */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3">📈 Tendencia Semanal Acumulada</h3>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={metricas.tendenciaSemanal} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gradAperturas" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradCierres" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="week" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="AcumAperturas"
                name="Acumulado Aperturas"
                stroke="#3b82f6"
                strokeWidth={2.5}
                fill="url(#gradAperturas)"
              />
              <Area
                type="monotone"
                dataKey="AcumCierres"
                name="Acumulado Cierres"
                stroke="#10b981"
                strokeWidth={2.5}
                fill="url(#gradCierres)"
              />
              <Area
                type="monotone"
                dataKey="Abiertos"
                name="Backlog Abierto"
                stroke="#ef4444"
                strokeWidth={2}
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Fila 3: Nuevos vs Cerrados por Semana + Motivos Abiertos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-3">📊 Nuevos vs Cerrados por Semana</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metricas.tendenciaSemanal}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Nuevos" name="Nuevos PEN" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="CerradosSem" name="Cerrados" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-3">🧭 Motivos — Pendientes Abiertos</h3>
          {metricas.porMotivoAbierto.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-emerald-600 font-semibold">
              ✅ Sin pendientes abiertos actualmente
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metricas.porMotivoAbierto} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={175}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v) => (v.length > 26 ? v.slice(0, 25) + "…" : v)}
                  />
                  <Tooltip />
                  <Bar dataKey="value" name="Pendientes abiertos" radius={[0, 4, 4, 0]}>
                    {metricas.porMotivoAbierto.map((_, idx) => (
                      <Cell key={idx} fill={PALETA_MOTIVOS[idx % PALETA_MOTIVOS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}