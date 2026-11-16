import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, ArrowRightLeft, PenLine, Search, X } from "lucide-react";

type TipoPanel = "cantidad" | "transferencia" | "hallazgo";

interface HistorialItem {
  id: number;
  tipo: TipoPanel;
  code: string;
  description: string;
  locator: string;
  responsable: string;
  fecha: string;
  detalle: string;
}

export function PanelHistorial({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const [tab, setTab] = useState<TipoPanel>("cantidad");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<HistorialItem[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [pagina, setPagina] = useState(1);
  const filasPorPagina = 50;

  useEffect(() => {
    if (abierto) {
      cargarHistorial();
    }
  }, [abierto, tab]);

  const cargarHistorial = async () => {
    setLoading(true);
    setPagina(1);
    try {
      let query;
      if (tab === "cantidad") {
        query = supabase.from("historial_stock").select("*").order("fecha_cambio", { ascending: false }).limit(1000);
      } else if (tab === "transferencia") {
        query = supabase.from("transferencias").select("*").order("fecha_cambio", { ascending: false }).limit(1000);
      } else {
        query = supabase.from("hallazgos_manuales").select("*").order("fecha", { ascending: false }).limit(1000);
      }

      const { data: res, error } = await query;
      if (error) throw error;

      const items: HistorialItem[] = (res || []).map((r: any) => ({
        id: r.id,
        tipo: tab,
        code: r.code || r.codigo || "",
        description: r.description || r.descripcion || "",
        locator: r.locator || r.ubicacion || "",
        responsable: r.responsable || "",
        fecha: r.fecha_cambio || r.fecha || r.created_at,
        detalle: tab === "cantidad" 
          ? `${r.cantidad_anterior} → ${r.cantidad_nueva}` 
          : tab === "transferencia"
            ? `${r.locator} → ${r.ubicacion_nueva} (${r.cantidad})`
            : `Cant: ${r.cantidad}`
      }));

      setData(items);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const filtrados = useMemo(() => {
    if (!busqueda.trim()) return data;
    const q = busqueda.toLowerCase().trim();
    return data.filter(d => 
      d.code.toLowerCase().includes(q) || 
      d.responsable.toLowerCase().includes(q) ||
      d.description.toLowerCase().includes(q)
    );
  }, [data, busqueda]);

  const totalPaginas = Math.ceil(filtrados.length / filasPorPagina);
  const paginaActual = Math.min(pagina, totalPaginas || 1);
  const itemsPagina = filtrados.slice(
    (paginaActual - 1) * filasPorPagina,
    paginaActual * filasPorPagina
  );

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex justify-end" onClick={onCerrar}>
      <div className="bg-white w-full max-w-4xl h-full shadow-2xl flex flex-col animate-slide-in" onClick={e => e.stopPropagation()}>
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-800 text-white">
          <h2 className="text-lg font-bold">📋 Historial de Movimientos</h2>
          <button onClick={onCerrar} className="p-1.5 hover:bg-slate-700 rounded-lg transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50">
          <button 
            onClick={() => setTab("cantidad")} 
            className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 transition ${tab === "cantidad" ? "text-blue-600 border-b-2 border-blue-600 bg-white" : "text-slate-500 hover:bg-slate-100"}`}
          >
            <PenLine className="w-4 h-4" /> Cambios de Cantidad
          </button>
          <button 
            onClick={() => setTab("transferencia")} 
            className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 transition ${tab === "transferencia" ? "text-indigo-600 border-b-2 border-indigo-600 bg-white" : "text-slate-500 hover:bg-slate-100"}`}
          >
            <ArrowRightLeft className="w-4 h-4" /> Transferencias
          </button>
          <button 
            onClick={() => setTab("hallazgo")} 
            className={`flex-1 py-3 text-sm font-bold flex items-center justify-center gap-2 transition ${tab === "hallazgo" ? "text-amber-600 border-b-2 border-amber-600 bg-white" : "text-slate-500 hover:bg-slate-100"}`}
          >
            <Search className="w-4 h-4" /> Hallazgos
          </button>
        </div>

        {/* Barra de búsqueda */}
        <div className="p-3 border-b border-slate-200">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Buscar por código, responsable o descripción..." 
              value={busqueda}
              onChange={e => { setBusqueda(e.target.value); setPagina(1); }}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
        </div>

        {/* Tabla */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin" /> Cargando...
            </div>
          ) : itemsPagina.length === 0 ? (
            <div className="flex items-center justify-center h-full text-slate-400">
              No hay movimientos de este tipo.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-100 sticky top-0 z-10 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left">Fecha</th>
                  <th className="px-3 py-2 text-left">Código</th>
                  <th className="px-3 py-2 text-left">Descripción</th>
                  <th className="px-3 py-2 text-left">Locator</th>
                  <th className="px-3 py-2 text-left">Detalle</th>
                  <th className="px-3 py-2 text-left">Responsable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {itemsPagina.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(item.fecha).toLocaleString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs font-bold text-blue-600">{item.code}</td>
                    <td className="px-3 py-2 text-xs max-w-[200px] truncate" title={item.description}>{item.description}</td>
                    <td className="px-3 py-2 text-xs font-semibold">{item.locator}</td>
                    <td className="px-3 py-2 text-xs font-bold text-slate-700">{item.detalle}</td>
                    <td className="px-3 py-2 text-xs text-slate-600 truncate max-w-[120px]">{item.responsable}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Paginación */}
        {totalPaginas > 1 && (
          <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Página {paginaActual} de {totalPaginas} ({filtrados.length} registros)
            </span>
            <div className="flex gap-2">
              <button 
                onClick={() => setPagina(p => Math.max(1, p - 1))} 
                disabled={paginaActual === 1}
                className="px-3 py-1.5 rounded border border-slate-300 hover:bg-white disabled:opacity-40 font-semibold"
              >
                Anterior
              </button>
              <button 
                onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))} 
                disabled={paginaActual === totalPaginas}
                className="px-3 py-1.5 rounded border border-slate-300 hover:bg-white disabled:opacity-40 font-semibold"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}