import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { inventarioService, type TareaInventario, type ItemInventarioUsuario } from "../utils/inventarioService";
import { toast } from "sonner";

interface Props {
  usuarioId: string;
  usuarioEmail: string;
  refreshTrigger?: number;
  onDataChanged?: () => void;
}

export function MiInventario({ usuarioId, usuarioEmail, refreshTrigger = 0, onDataChanged }: Props) {
  const [tareas, setTareas] = useState<TareaInventario[]>([]);
  const [historial, setHistorial] = useState<ItemInventarioUsuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingIds, setSavingIds] = useState<Set<number>>(new Set());
  
  // Mapas para ERP real
  const [stockIdMap, setStockIdMap] = useState<Record<number, number>>({});
  const [erpRealMap, setErpRealMap] = useState<Record<number, number>>({});
  const [editing, setEditing] = useState<Record<number, any>>({});

  // Paginación
  const [pagina, setPagina] = useState(0);
  const LIMITE = 50; 
  const [hasMore, setHasMore] = useState(true);

  // Filtros y Buscador
  const [filtroUbicacion, setFiltroUbicacion] = useState<string>("");
  const [busqueda, setBusqueda] = useState("");

  useEffect(() => {
    if (usuarioId && usuarioId !== "uid-desconocido") cargarInicial();
  }, [usuarioId, refreshTrigger]);

  const cargarInicial = async () => {
    setLoading(true);
    try {
      // Carga rápida: primeras 50 tareas
      const { data: tareasData } = await supabase
        .from('tareas_inventario')
        .select('*')
        .eq('usuario_id', usuarioId)
        .eq('estado', 'PENDIENTE')
        .order('locator_sugerido', { ascending: true })
        .range(0, LIMITE - 1);

      const { data: histData } = await supabase
        .from('inventario_usuario')
        .select('*')
        .eq('usuario_id', usuarioId)
        .order('updated_at', { ascending: false })
        .limit(20);

      setTareas(tareasData || []);
      setHistorial(histData || []);
      setHasMore((tareasData?.length || 0) === LIMITE);
      setPagina(1);

      if (tareasData) cargarErpReales(tareasData);
    } catch (error) {
      console.error(error);
      toast.error("Error al cargar");
    } finally {
      setLoading(false);
    }
  };

  const cargarErpReales = async (lista: TareaInventario[]) => {
    const nuevosErp: Record<number, number> = {};
    const nuevosStockId: Record<number, number> = {};
    // Carga en lote para no bloquear
    for (let i = 0; i < lista.length; i++) {
      const t = lista[i];
      const { data } = await supabase.from('stock_almacen').select('id, quantity').eq('code', t.item_code).eq('locator', t.locator_sugerido).eq('organization_code', t.organization_code).maybeSingle();
      if (data) { nuevosErp[t.id] = Number(data.quantity) || 0; nuevosStockId[t.id] = data.id; }
      else { nuevosErp[t.id] = t.cantidad_erp || 0; }
    }
    setErpRealMap(prev => ({ ...prev, ...nuevosErp }));
    setStockIdMap(prev => ({ ...prev, ...nuevosStockId }));
  };

  const cargarMas = async () => {
    if (!hasMore || loading) return;
    setLoading(true);
    const from = pagina * LIMITE;
    const { data } = await supabase.from('tareas_inventario').select('*').eq('usuario_id', usuarioId).eq('estado', 'PENDIENTE').order('locator_sugerido', { ascending: true }).range(from, from + LIMITE - 1);
    if (data) {
      setTareas(prev => [...prev, ...data]);
      setHasMore(data.length === LIMITE);
      setPagina(prev => prev + 1);
      cargarErpReales(data);
    }
    setLoading(false);
  };

  // GUARDADO NINJA (OPTIMISTIC UI)
  const guardarTarea = async (tarea: TareaInventario) => {
    const form = editing[tarea.id] || {};
    const erpReal = erpRealMap[tarea.id] ?? tarea.cantidad_erp ?? 0;
    const stockId = stockIdMap[tarea.id];
    const cantidadStr = form.cantidad ?? String(erpReal);

    if (cantidadStr === "") return toast.error("Ingresa cantidad");
    
    // 1. UI INSTANTÁNEA
    const nuevoHistorial: any = {
        id: Date.now(), usuario_id: usuarioId, usuario_email: usuarioEmail,
        item_code: tarea.item_code, item_descripcion: tarea.item_descripcion,
        locator: tarea.locator_sugerido, organization_code: tarea.organization_code,
        cantidad_fisica: parseFloat(cantidadStr), cantidad_erp_snapshot: erpReal,
        fecha_caducidad: form.fecha || null, estado: form.estado || null,
        comentarios: form.comentarios || null, tarea_id: tarea.id,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };

    setTareas(prev => prev.filter(t => t.id !== tarea.id));
    setHistorial(prev => [nuevoHistorial, ...prev]);
    setSavingIds(prev => new Set(prev).add(tarea.id));

    // 2. BACKGROUND SAVE
    try {
        await inventarioService.guardarConteo({
            tarea_id: tarea.id, usuario_id: usuarioId, usuario_email: usuarioEmail,
            item_code: tarea.item_code, item_descripcion: tarea.item_descripcion,
            locator: tarea.locator_sugerido, organization_code: tarea.organization_code,
            cantidad_fisica: parseFloat(cantidadStr), cantidad_erp_snapshot: erpReal,
            fecha_caducidad: form.fecha || null, estado: form.estado || null, comentarios: form.comentarios || null,
        });

        if (stockId) await supabase.from('stock_almacen').update({ cantidad: parseFloat(cantidadStr), fecha_cambio: new Date().toISOString() }).eq('id', stockId);
        
        await supabase.from('historial_stock').insert([{
            code: tarea.item_code, description: tarea.item_descripcion, locator: tarea.locator_sugerido,
            organization_code: tarea.organization_code, cantidad_anterior: erpReal,
            cantidad_nueva: parseFloat(cantidadStr), responsable: usuarioEmail, fecha_cambio: new Date().toISOString()
        }]);

        toast.success(`✅ ${tarea.item_code} guardado`);
        onDataChanged?.();
    } catch (error) {
        console.error(error);
        toast.error("Error en segundo plano");
    } finally {
        setSavingIds(prev => { const n = new Set(prev); n.delete(tarea.id); return n; });
    }
  };

  // Filtrado local
  const tareasFiltradas = tareas.filter(t => {
    const matchUbicacion = filtroUbicacion ? t.locator_sugerido === filtroUbicacion : true;
    const matchBusqueda = busqueda ? (t.item_code.toLowerCase().includes(busqueda.toLowerCase()) || t.item_descripcion.toLowerCase().includes(busqueda.toLowerCase())) : true;
    return matchUbicacion && matchBusqueda;
  });

  const ubicaciones = Array.from(new Set(tareas.map(t => t.locator_sugerido))).sort();

  if (loading && tareas.length === 0) return <div className="p-10 text-center">Cargando...</div>;

  return (
    <div className="space-y-4">
      {/* BARRA DE HERRAMIENTAS COMPLETA */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-wrap gap-2 items-center justify-between">
        <div className="flex gap-2 flex-1 min-w-[200px]">
            <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar código o descripción..." className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500" />
            <button className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-sm font-bold">📷</button>
        </div>
        <div className="flex gap-2 overflow-x-auto">
             <select value={filtroUbicacion} onChange={e => setFiltroUbicacion(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white font-semibold">
                <option value="">Todas ({tareas.length})</option>
                {ubicaciones.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
            <button className="px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-bold whitespace-nowrap">⚠️ Reorden</button>
            <button className="px-3 py-1.5 bg-cyan-500 text-white rounded-lg text-sm font-bold whitespace-nowrap">➕ Hallazgo</button>
            <button className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-sm font-bold whitespace-nowrap">🔄 Sync</button>
        </div>
      </div>

      {/* TABLA COMPLETA CON TODAS LAS COLUMNAS */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
            <table className="min-w-[1200px] w-full text-xs text-left">
                <thead className="bg-slate-800 text-white uppercase">
                    <tr>
                        <th className="p-2">Ubicación</th>
                        <th className="p-2">Org</th>
                        <th className="p-2">Código</th>
                        <th className="p-2">Descripción</th>
                        <th className="p-2 w-20">ERP</th>
                        <th className="p-2 w-24">Físico</th>
                        <th className="p-2 w-16">Dif</th>
                        <th className="p-2 w-24">Acción</th>
                        <th className="p-2 min-w-[120px]">Caducidad</th>
                        <th className="p-2 min-w-[100px]">Estado</th>
                        <th className="p-2 min-w-[150px]">Comentarios</th>
                        <th className="p-2">Fotos</th>
                    </tr>
                </thead>
                <tbody>
                    {tareasFiltradas.map(t => {
                        const erp = erpRealMap[t.id] ?? t.cantidad_erp ?? 0;
                        const fisico = editing[t.id]?.cantidad ?? erp;
                        const diff = Number(fisico) - erp;
                        const isSaving = savingIds.has(t.id);
                        return (
                            <tr key={t.id} className="border-b border-slate-100 hover:bg-blue-50 transition-colors">
                                <td className="p-2 font-bold text-slate-700">{t.locator_sugerido}</td>
                                <td className="p-2 text-slate-500">{t.organization_code}</td>
                                <td className="p-2 font-mono text-blue-600">{t.item_code}</td>
                                <td className="p-2 truncate max-w-[200px]" title={t.item_descripcion}>{t.item_descripcion}</td>
                                <td className="p-2 text-slate-500">{erp}</td>
                                <td className="p-2">
                                    <input type="number" defaultValue={erp} onBlur={e => setEditing({...editing, [t.id]: {...editing[t.id], cantidad: e.target.value}})} className="w-full border border-blue-300 rounded px-1 py-0.5 text-sm font-bold text-blue-700" />
                                </td>
                                <td className={`p-2 font-bold text-center ${diff === 0 ? 'text-slate-400' : diff > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    {diff > 0 ? `+${diff}` : diff}
                                </td>
                                <td className="p-2">
                                    <button onClick={() => guardarTarea(t)} disabled={isSaving} className={`w-full py-1 rounded text-white font-bold text-xs ${isSaving ? 'bg-slate-400' : 'bg-green-600 hover:bg-green-700'}`}>
                                        {isSaving ? '...' : '💾'}
                                    </button>
                                </td>
                                <td className="p-2">
                                    <input type="date" defaultValue={editing[t.id]?.fecha || ""} onBlur={e => setEditing({...editing, [t.id]: {...editing[t.id], fecha: e.target.value}})} className="w-full border border-slate-300 rounded px-1 py-0.5 text-xs" />
                                </td>
                                <td className="p-2">
                                    <select defaultValue={editing[t.id]?.estado || ""} onChange={e => setEditing({...editing, [t.id]: {...editing[t.id], estado: e.target.value}})} className="w-full border border-slate-300 rounded px-1 py-0.5 text-xs bg-white">
                                        <option value="">—</option>
                                        <option value="Excelente">Excelente</option>
                                        <option value="Bueno">Bueno</option>
                                        <option value="Malo">Malo</option>
                                    </select>
                                </td>
                                <td className="p-2">
                                    <input type="text" defaultValue={editing[t.id]?.comentarios || ""} onBlur={e => setEditing({...editing, [t.id]: {...editing[t.id], comentarios: e.target.value}})} placeholder="Comentarios..." className="w-full border border-slate-300 rounded px-1 py-0.5 text-xs" />
                                </td>
                                <td className="p-2">
                                    <button className="px-2 py-1 border border-blue-300 text-blue-600 rounded hover:bg-blue-50 text-xs">📷</button>
                                </td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
            
            {hasMore && (
                <div className="p-4 text-center bg-slate-50 border-t">
                    <button onClick={cargarMas} disabled={loading} className="px-6 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-100">
                        {loading ? 'Cargando...' : 'Cargar más tareas'}
                    </button>
                </div>
            )}
        </div>
      </div>

      {/* HISTORIAL RECIENTE */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <h3 className="font-bold text-slate-700 mb-2 text-sm">✅ Historial Reciente (Sesión)</h3>
        <div className="space-y-1 max-h-40 overflow-y-auto">
            {historial.slice(0, 10).map(h => (
                <div key={h.id} className="flex justify-between text-xs border-b border-slate-50 py-1">
                    <span className="font-bold text-blue-600">{h.item_code}</span>
                    <span className="text-slate-500">{h.item_descripcion}</span>
                    <span className="text-slate-500">{h.locator}</span>
                    <span className="font-bold">Físico: {h.cantidad_fisica}</span>
                </div>
            ))}
        </div>
      </div>
    </div>
  );
}