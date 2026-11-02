import { useEffect, useRef, useState } from "react";
import {
  PieChart, Pie, Cell, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";
import { apiGinDash } from "../utils/ginDashApi";
import type { DashboardData, DetailData, DetailRow, DocsMap, Expeditor, PenItem } from "../utils/typesGin";

const safe = (s: string) => s.replace(/[^a-zA-Z0-9_]/g, "_");
const pct = (a: number, b: number) => (b > 0 ? ((a / b) * 100).toFixed(1) : "0.0");

interface ToastState { msg: string; type: "success" | "error" | "info"; }

const COLORS = ["#f87171","#fbbf24","#60a5fa","#34d399","#a78bfa","#f472b6","#fb923c","#22d3ee","#4ade80","#e879f9","#94a3b8","#facc15","#38bdf8","#fb7185","#84cc16","#c084fc","#2dd4bf"];

export function GinDashboard() {
  const [dash, setDash] = useState<DashboardData | null>(null);
  const [detail, setDetail] = useState<DetailData | null>(null);
  const [docs, setDocs] = useState<DocsMap>({});
  const [expeditors, setExpeditors] = useState<Expeditor[]>([]);
  const [activeTab, setActiveTab] = useState("general");
  const [activeExpeditor, setActiveExpeditor] = useState("Todos");
  const [searchTerm, setSearchTerm] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUpload = useRef<{ pen: string; type: string } | null>(null);

  const showToast = (msg: string, type: ToastState["type"] = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dashRes, detailRes, docsRes, expsRes] = await Promise.all([
        apiGinDash<DashboardData>("getDashboardData", {}),
        apiGinDash<DetailData>("getDetailData", {}),
        apiGinDash<DocsMap>("getDocuments", {}),
        apiGinDash<Expeditor[]>("getExpeditors", {}),
      ]);
      setDash(dashRes);
      setDetail(detailRes);
      setDocs(docsRes || {});
      setExpeditors(expsRes || []);
    } catch (e) {
      showToast("Error cargando datos: " + (e as Error).message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  const getFilteredRows = (): DetailRow[] => {
    if (!detail || !detail.rows) return [];
    let rows = detail.rows;
    if (!showClosed) rows = rows.filter(r => !r.closed);
    if (activeExpeditor !== "Todos") {
      const exp = expeditors.find(e => e.name === activeExpeditor);
      // FIX: exp.buyers puede ser null → usar optional chaining + fallback
      if (exp && exp.buyers && exp.buyers.length > 0) {
        rows = rows.filter(r => {
          const b = (r.comprador || "").toUpperCase();
          return exp.buyers!.some(x => b.includes(x));
        });
      }
    }
    if (searchTerm.trim()) {
      const t = searchTerm.toLowerCase();
      rows = rows.filter(r => Object.values(r).some(v => String(v).toLowerCase().includes(t)));
    }
    return rows;
  };

  const filteredRows = getFilteredRows();

  const saveComment = async (rowIndex: number, nuevo: string, btn: HTMLButtonElement) => {
    const orig = btn.innerHTML;
    btn.innerHTML = "⏳ ...";
    btn.disabled = true;
    try {
      const res = await apiGinDash<{ success: boolean; message?: string }>("updateComentarioComprador", { rowIndex, nuevoComentario: nuevo });
      if (res.success) {
        btn.innerHTML = "✅ OK";
        showToast("💾 Comentario guardado");
        setTimeout(() => { btn.innerHTML = orig; btn.disabled = false; }, 1500);
      } else {
        btn.innerHTML = "❌ Error";
        showToast("❌ " + (res.message || "Error"), "error");
        setTimeout(() => { btn.innerHTML = orig; btn.disabled = false; }, 2000);
      }
    } catch (e) {
      btn.innerHTML = "❌ Error";
      showToast("❌ " + (e as Error).message, "error");
      setTimeout(() => { btn.innerHTML = orig; btn.disabled = false; }, 2000);
    }
  };

  const startUpload = (pen: string, type: string) => {
    pendingUpload.current = { pen, type };
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const onFilePicked = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(ev.target.files || []);
    if (files.length === 0 || !pendingUpload.current) return;
    const target = pendingUpload.current;
    showToast("⏳ Subiendo " + files.length + " archivo(s)...", "info");
    let completed = 0;

    for (const f of files) {
      if (f.size > 15 * 1024 * 1024) { showToast("❌ " + f.name + " demasiado grande (máx 15 MB)", "error"); continue; }
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(new Error("Error leyendo archivo"));
          reader.readAsDataURL(f);
        });
        const res = await apiGinDash<{ success: boolean; message?: string }>("uploadDocument", {
          base64, fileName: f.name, mimeType: f.type || "application/octet-stream",
          pen: target.pen, docType: target.type
        });
        if (res.success) completed++;
        else showToast("❌ " + f.name + ": " + res.message, "error");
      } catch (e) {
        showToast("❌ " + f.name + ": " + (e as Error).message, "error");
      }
    }

    if (completed > 0) {
      showToast("✅ " + completed + " archivo(s) subidos");
      const docsRes = await apiGinDash<DocsMap>("getDocuments", {});
      setDocs(docsRes || {});
    }
  };

  const deleteDoc = async (id: string, pen: string) => {
    if (!confirm("¿Eliminar este documento de Drive y quitar el link de la hoja?")) return;
    showToast("🗑 Eliminando...", "info");
    try {
      const res = await apiGinDash<{ success: boolean; message?: string }>("deleteDocument", { fileId: id, pen });
      if (res.success) {
        showToast("✅ Documento eliminado");
        const docsRes = await apiGinDash<DocsMap>("getDocuments", {});
        setDocs(docsRes || {});
      } else showToast("❌ " + res.message, "error");
    } catch (e) { showToast("❌ " + (e as Error).message, "error"); }
  };

  const downloadDoc = async (id: string) => {
    showToast("⏳ Preparando descarga…", "info");
    try {
      const f = await apiGinDash<{ base64: string; mime: string; name: string }>("downloadDocument", { fileId: id });
      const a = document.createElement("a");
      a.href = "data:" + f.mime + ";base64," + f.base64;
      a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      showToast("📥 " + f.name);
    } catch (e) { showToast("❌ " + (e as Error).message, "error"); }
  };

  const downloadExcel = async () => {
    showToast("⏳ Generando Excel…", "info");
    try {
      const f = await apiGinDash<{ base64: string; mime: string; name: string }>("getExcelFile", {});
      const a = document.createElement("a");
      a.href = "data:" + f.mime + ";base64," + f.base64;
      a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      showToast("📥 " + f.name);
    } catch (e) { showToast("❌ " + (e as Error).message, "error"); }
  };

  if (loading) return <div className="flex items-center justify-center h-64 text-slate-400">⏳ Cargando datos…</div>;
  if (!dash) return <div className="text-red-400 p-4">Error cargando dashboard</div>;

  const buyers = dash.compradores ? Object.keys(dash.compradores).sort() : [];

  // ── DATOS PARA RECHARTS ──
  const pieData = [
    { name: "Cerrados", value: dash.closed || 0 },
    { name: "Abiertos", value: dash.open || 0 }
  ];
  const buyersBarData = buyers.map(b => ({
    name: b,
    Cerrados: dash.compradores?.[b]?.closed || 0,
    Abiertos: dash.compradores?.[b]?.open || 0
  }));
  const weekLineData = (dash.weeklyCumulative || []).map(w => ({
    week: w.week,
    Aperturas: w.opened || 0,
    Cierres: w.closed || 0,
    Abiertos: w.open || 0
  }));
  const weekBarData = (dash.weeklyNewClosed || []).map(w => ({
    week: w.week,
    Nuevos: w.new || 0,
    Cerrados: w.closed || 0
  }));
  const motPieData = Object.entries(dash.motivos || {})
    .filter(m => (m[1]?.open || 0) > 0)
    .sort((a, b) => (b[1]?.open || 0) - (a[1]?.open || 0))
    .map(m => ({ name: m[0], value: m[1]?.open || 0 }));

  const DocsCell = ({ pen }: { pen: string }) => {
    const list = docs[pen] || [];
    return (
      <div className="space-y-1">
        {list.length === 0 ? <div className="text-xs text-slate-500 italic">Sin documentos</div> :
          list.map(d => {
            const cls = d.type === "FACTURA" ? "bg-orange-900/50 text-orange-300" : d.type === "ORDEN DE COMPRA" ? "bg-blue-900/50 text-blue-300" : "bg-slate-700/50 text-slate-300";
            return (
              <div key={d.id} className="flex items-center gap-1 text-xs bg-slate-800/50 p-1.5 rounded border border-slate-700">
                <span className={"px-1.5 py-0.5 rounded text-[9px] font-bold " + cls}>{d.type}</span>
                <span className="flex-1 truncate text-slate-400" title={d.name + " (" + d.date + ")"}>{d.name}</span>
                <button onClick={() => window.open(d.url, "_blank")} className="px-1.5 py-0.5 bg-blue-600/80 text-white rounded text-[10px] hover:bg-blue-600" title="Ver">👁</button>
                <button onClick={() => downloadDoc(d.id)} className="px-1.5 py-0.5 bg-green-600/80 text-white rounded text-[10px] hover:bg-green-600" title="Descargar">⬇</button>
                <button onClick={() => deleteDoc(d.id, pen)} className="px-1.5 py-0.5 bg-red-600/80 text-white rounded text-[10px] hover:bg-red-600" title="Eliminar">🗑</button>
              </div>
            );
          })
        }
        <div className="flex gap-1 mt-1">
          <button onClick={() => startUpload(pen, "FACTURA")} className="px-2 py-0.5 bg-blue-700/80 text-white rounded text-[10px] font-semibold hover:bg-blue-700">＋ Factura</button>
          <button onClick={() => startUpload(pen, "ORDEN DE COMPRA")} className="px-2 py-0.5 bg-blue-700/80 text-white rounded text-[10px] font-semibold hover:bg-blue-700">＋ OC</button>
        </div>
      </div>
    );
  };

  const Kpi = ({ label, value, color, p, barColor }: { label: string; value: number | string; color: string; p?: string; barColor?: string }) => (
    <div className="bg-slate-800/80 backdrop-blur rounded-xl p-4 border border-slate-700/50">
      <div className="text-[11px] text-slate-400 uppercase tracking-wider">{label}</div>
      <div className={"text-3xl font-bold mt-1 " + color}>{value}</div>
      {p !== undefined && (
        <>
          <div className="h-1.5 rounded-full bg-slate-700 mt-2 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: p + "%", background: barColor }} />
          </div>
          <div className="text-[11px] text-slate-400 mt-1">{p}%</div>
        </>
      )}
    </div>
  );

  const OpenTable = ({ items, title }: { items: PenItem[]; title: string }) => {
    if (!items.length) return <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50 mt-4"><h3 className="text-green-400 font-bold">✅ Sin pendientes abiertos</h3></div>;
    return (
      <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50 mt-4 overflow-x-auto">
        <h3 className="text-red-400 font-bold mb-3">🔴 {title} ({items.length})</h3>
        <table className="w-full text-xs">
          <thead><tr className="bg-slate-700/50 text-slate-400 uppercase text-[10px]">
            <th className="p-2 text-left">PEN</th><th className="p-2 text-left">Inicio</th><th className="p-2 text-left">Motivo</th>
            <th className="p-2 text-left">Proveedor</th><th className="p-2 text-left">Factura</th><th className="p-2 text-left">💬 Comentario</th><th className="p-2 text-left">📎 Documentos</th>
          </tr></thead>
          <tbody>
            {items.slice().sort((a, b) => (a.inicio || "").localeCompare(b.inicio || "")).map(i => (
              <tr key={i.pen + i.rowIndex} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                <td className="p-2 font-bold text-blue-400 whitespace-nowrap">{i.pen}</td>
                <td className="p-2">{i.inicio || "-"}</td>
                <td className="p-2">{i.motivo}</td>
                <td className="p-2">{i.proveedor}</td>
                <td className="p-2">{i.factura}</td>
                <td className="p-2 min-w-[220px]">
                  <textarea defaultValue={i.comentarios} rows={2} className="w-full bg-slate-900/50 text-slate-200 border border-slate-600 rounded p-1.5 text-xs resize-y focus:border-blue-500 focus:outline-none" />
                  <button onClick={(e) => saveComment(i.rowIndex, (e.currentTarget.previousElementSibling as HTMLTextAreaElement).value, e.currentTarget)}
                    className="mt-1 px-2 py-0.5 bg-green-600/80 text-white rounded text-[10px] font-semibold hover:bg-green-600 transition-colors">💾 Guardar</button>
                </td>
                <td className="p-2 min-w-[320px]"><DocsCell pen={i.pen} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200">
      <input ref={fileInputRef} type="file" multiple style={{ display: "none" }} onChange={onFilePicked} />

      {/* HEADER */}
      <div className="bg-gradient-to-r from-slate-800 to-slate-700 p-4 border-b-2 border-blue-500/50 flex flex-wrap items-center gap-3 sticky top-0 z-50 backdrop-blur">
        <h1 className="text-xl font-bold text-blue-400 mr-auto">📊 Reporte de GINs Pendientes</h1>
        <button onClick={loadAll} className="px-3 py-1.5 bg-blue-600/80 text-white rounded-lg text-xs font-semibold hover:bg-blue-600 transition-colors">🔄 Actualizar</button>
        <button onClick={downloadExcel} className="px-3 py-1.5 bg-green-600/80 text-white rounded-lg text-xs font-semibold hover:bg-green-600 transition-colors">📥 Descargar Excel</button>
      </div>

      {/* FILTERS */}
      <div className="bg-slate-800/80 p-3 border-b border-slate-700/50 flex flex-wrap gap-4 items-center backdrop-blur">
        <label className="text-xs text-slate-400 font-semibold">👥 Responsable:</label>
        <select value={activeExpeditor} onChange={e => setActiveExpeditor(e.target.value)} className="bg-slate-900/50 text-slate-200 border border-slate-600 rounded px-2 py-1 text-sm focus:border-blue-500 focus:outline-none">
          {expeditors.map(e => <option key={e.name} value={e.name}>{e.name}</option>)}
        </select>
        <label className="text-xs text-slate-400 font-semibold">🔎 Buscar:</label>
        <input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="PEN, proveedor, factura..." className="bg-slate-900/50 text-slate-200 border border-slate-600 rounded px-2 py-1 text-sm min-w-[220px] focus:border-blue-500 focus:outline-none" />
        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-slate-400">
          <input type="checkbox" checked={showClosed} onChange={e => setShowClosed(e.target.checked)} className="accent-blue-500 w-4 h-4" /> 👁 Ver cerrados
        </label>
        <span className="text-xs text-slate-500 ml-auto">
          {showClosed ? `Mostrando ${filteredRows.length} registros` : `🔴 ${filteredRows.length} pendientes`}
          {activeExpeditor !== "Todos" && ` · ${activeExpeditor}`}
          {searchTerm && ` · "${searchTerm}"`}
        </span>
      </div>

      {/* TABS */}
      <div className="flex flex-wrap bg-slate-800/80 border-b border-slate-700/50 overflow-x-auto backdrop-blur">
        <button onClick={() => setActiveTab("general")} className={"px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all " + (activeTab === "general" ? "text-blue-400 border-blue-500 bg-slate-700/30" : "text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-700/30")}>📋 Resumen General</button>
        <button onClick={() => setActiveTab("detalle")} className={"px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all " + (activeTab === "detalle" ? "text-blue-400 border-blue-500 bg-slate-700/30" : "text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-700/30")}>🔴 Detalle ({filteredRows.length})</button>
        {buyers.map(b => {
          const open = dash.compradores?.[b]?.open || 0;
          return <button key={b} onClick={() => setActiveTab(safe(b))} className={"px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all " + (activeTab === safe(b) ? "text-blue-400 border-blue-500 bg-slate-700/30" : "text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-700/30")}>{b}{open > 0 && ` (${open})`}</button>;
        })}
      </div>

      {/* CONTENT */}
      <div className="p-4 space-y-4">
        {activeTab === "general" && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kpi label="Total Pendientes" value={dash.total || 0} color="text-blue-400" />
              <Kpi label="Cerrados (con GIN)" value={dash.closed || 0} color="text-green-400" p={pct(dash.closed || 0, dash.total || 0)} barColor="#34d399" />
              <Kpi label="Abiertos (sin GIN)" value={dash.open || 0} color="text-red-400" p={pct(dash.open || 0, dash.total || 0)} barColor="#f87171" />
              <Kpi label="Compradores" value={dash.compradores ? Object.keys(dash.compradores).length : 0} color="text-yellow-400" />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50">
                <h3 className="text-sm font-bold mb-3 text-slate-300">🟢 Cerrados vs 🔴 Abiertos</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" animationDuration={800}>
                      <Cell fill="#34d399" /><Cell fill="#f87171" />
                    </Pie>
                    <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "8px" }} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50">
                <h3 className="text-sm font-bold mb-3 text-slate-300">Pendientes por Comprador</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={buyersBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 10 }} angle={-30} textAnchor="end" height={60} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                    <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "8px" }} />
                    <Legend />
                    <Bar dataKey="Cerrados" stackId="a" fill="#34d399" radius={[0, 0, 0, 0]} animationDuration={800} />
                    <Bar dataKey="Abiertos" stackId="a" fill="#f87171" radius={[4, 4, 0, 0]} animationDuration={800} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50">
              <h3 className="text-sm font-bold mb-3 text-slate-300">📈 Tendencia Semanal Acumulada</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={weekLineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="week" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "8px" }} />
                  <Legend />
                  <Line type="monotone" dataKey="Aperturas" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} animationDuration={800} />
                  <Line type="monotone" dataKey="Cierres" stroke="#34d399" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} animationDuration={800} />
                  <Line type="monotone" dataKey="Abiertos" stroke="#f87171" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} animationDuration={800} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50">
                <h3 className="text-sm font-bold mb-3 text-slate-300">📊 Nuevos y Cerrados por Semana</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={weekBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="week" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                    <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "8px" }} />
                    <Legend />
                    <Bar dataKey="Nuevos" fill="#fbbf24" radius={[4, 4, 0, 0]} animationDuration={800} />
                    <Bar dataKey="Cerrados" fill="#34d399" radius={[4, 4, 0, 0]} animationDuration={800} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50">
                <h3 className="text-sm font-bold mb-3 text-slate-300">🧭 Motivos — Abiertos</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie data={motPieData} cx="50%" cy="50%" outerRadius={90} dataKey="value" animationDuration={800}>
                      {motPieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "8px" }} />
                    <Legend layout="vertical" align="right" verticalAlign="middle" />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <OpenTable items={dash.openItems || []} title="Pendientes Abiertos (sin GIN)" />
          </>
        )}

        {activeTab === "detalle" && (() => {
          const pensSet = new Set(filteredRows.map(r => r.pen));
          const buyersSet = new Set(filteredRows.map(r => r.comprador));
          const buyerStats: Record<string, number> = {};
          filteredRows.forEach(r => { buyerStats[r.comprador] = (buyerStats[r.comprador] || 0) + 1; });
          const sortedBuyers = Object.entries(buyerStats).sort((a, b) => b[1] - a[1]);
          return (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Kpi label="Registros mostrados" value={filteredRows.length} color="text-blue-400" />
                <Kpi label="PENs únicos" value={pensSet.size} color="text-purple-400" />
                <Kpi label="Compradores" value={buyersSet.size} color="text-yellow-400" />
                <Kpi label="🔴 Sin GIN" value={filteredRows.filter(r => !r.closed).length} color="text-red-400" />
              </div>
              {sortedBuyers.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {sortedBuyers.map(([b, n]) => (
                    <div key={b} className="bg-gradient-to-br from-red-600/80 to-red-800/80 rounded-lg p-3 text-center text-white backdrop-blur">
                      <div className="text-2xl font-bold">{n}</div>
                      <div className="text-[11px] opacity-90 mt-1 truncate">{b}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50 overflow-x-auto">
                <h3 className="text-red-400 font-bold mb-3">{showClosed ? "📋 Registros (incluye cerrados)" : "🔴 Registros Pendientes"} ({filteredRows.length})</h3>
                <div className="max-h-[600px] overflow-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="bg-slate-700/50 text-slate-400 uppercase text-[10px] sticky top-0">
                      <th className="p-2 text-left">PEN</th><th className="p-2 text-left">Inicio</th><th className="p-2 text-left">Factura</th><th className="p-2 text-left">Proveedor</th>
                      <th className="p-2 text-left">PO</th><th className="p-2 text-left">Código</th><th className="p-2 text-left">Descripción</th><th className="p-2 text-left">Cant</th>
                      <th className="p-2 text-left">Motivo</th><th className="p-2 text-left">Comprador</th><th className="p-2 text-left">Estado</th><th className="p-2 text-left">Cierre</th><th className="p-2 text-left">💬 Comentarios</th>
                    </tr></thead>
                    <tbody>
                      {filteredRows.length === 0 ? <tr><td colSpan={13} className="text-center p-8 text-green-400">✅ No hay registros pendientes</td></tr> :
                        filteredRows.map(r => (
                          <tr key={r.pen + r.rowIndex} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                            <td className="p-2 font-bold text-blue-400 whitespace-nowrap">{r.pen}</td>
                            <td className="p-2">{r.inicio}</td>
                            <td className="p-2">{r.factura}</td>
                            <td className="p-2">{r.proveedor}</td>
                            <td className="p-2">{r.po}</td>
                            <td className="p-2">{r.codigo}</td>
                            <td className="p-2 max-w-[250px] truncate">{r.desc}</td>
                            <td className="p-2">{r.cantidad}</td>
                            <td className="p-2">{r.motivo}</td>
                            <td className="p-2">{r.comprador}</td>
                            <td className="p-2"><span className={"inline-block px-2 py-0.5 rounded-full text-[10px] font-bold " + (r.closed ? "bg-green-900/50 text-green-300" : "bg-red-900/50 text-red-300")}>{r.closed ? "🟢 Cerrado" : "🔴 Pendiente"}</span></td>
                            <td className="p-2">{r.cierre}</td>
                            <td className="p-2 min-w-[280px]">
                              <textarea defaultValue={r.comentariosComprador} rows={3} className="w-full bg-slate-900/50 text-slate-200 border border-slate-600 rounded p-1.5 text-xs resize-y focus:border-blue-500 focus:outline-none" />
                              <button onClick={(e) => saveComment(r.rowIndex, (e.currentTarget.previousElementSibling as HTMLTextAreaElement).value, e.currentTarget)}
                                className="mt-1 px-2 py-0.5 bg-green-600/80 text-white rounded text-[10px] font-semibold hover:bg-green-600 transition-colors">💾 Guardar</button>
                            </td>
                          </tr>
                        ))
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          );
        })()}

        {activeTab !== "general" && activeTab !== "detalle" && (() => {
          const b = buyers.find(x => safe(x) === activeTab);
          if (!b) return null;
          const c = dash.compradores?.[b] || { total: 0, closed: 0, open: 0, items: [], motivos: {} };
          const openItems = (c.items || []).filter(i => !i.closed);
          const buyerPie = [{ name: "Cerrados", value: c.closed || 0 }, { name: "Abiertos", value: c.open || 0 }];
          const buyerWeek = c.weekly && c.weekly.length > 0 ? c.weekly.map(w => ({ week: w.week, Total: w.opened || 0, Cerrados: w.closed || 0, Abiertos: w.open || 0 })) : [];
          return (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Kpi label="Total Pendientes" value={c.total} color="text-blue-400" />
                <Kpi label="Cerrados" value={c.closed} color="text-green-400" p={pct(c.closed, c.total)} barColor="#34d399" />
                <Kpi label="Abiertos" value={c.open} color="text-red-400" p={pct(c.open, c.total)} barColor="#f87171" />
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50">
                  <h3 className="text-sm font-bold mb-3 text-slate-300">🟢 Cerrados vs 🔴 Abiertos</h3>
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie data={buyerPie} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" animationDuration={800}>
                        <Cell fill="#34d399" /><Cell fill="#f87171" />
                      </Pie>
                      <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "8px" }} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                {buyerWeek.length > 0 && (
                  <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700/50">
                    <h3 className="text-sm font-bold mb-3 text-slate-300">📈 Tendencia Semanal</h3>
                    <ResponsiveContainer width="100%" height={250}>
                      <LineChart data={buyerWeek}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey="week" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                        <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: "8px" }} />
                        <Legend />
                        <Line type="monotone" dataKey="Total" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} animationDuration={800} />
                        <Line type="monotone" dataKey="Cerrados" stroke="#34d399" strokeWidth={2} dot={{ r: 3 }} animationDuration={800} />
                        <Line type="monotone" dataKey="Abiertos" stroke="#f87171" strokeWidth={2} dot={{ r: 3 }} animationDuration={800} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
              <OpenTable items={openItems} title={"Pendientes Abiertos — " + b} />
            </>
          );
        })()}
      </div>

      {/* TOAST */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[70]">
          <div className={"rounded-xl px-5 py-3 font-semibold text-sm shadow-lg backdrop-blur " +
            (toast.type === "success" ? "bg-green-600/90 text-white" : toast.type === "error" ? "bg-red-600/90 text-white" : "bg-blue-600/90 text-white")}>
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}