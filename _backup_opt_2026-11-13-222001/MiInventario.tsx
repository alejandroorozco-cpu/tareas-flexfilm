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
  
  const [editing, setEditing] = useState<Record<number, { cantidad: string; estado: string; comentarios: string; fecha: string }>>({});
  
  // 🔥 MAPA: Guarda el ID REAL de stock_almacen por cada tarea
  const [stockIdMap, setStockIdMap] = useState<Record<number, number>>({});
  const [erpRealMap, setErpRealMap] = useState<Record<number, number>>({});

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferItem, setTransferItem] = useState<TareaInventario | null>(null);
  const [transferForm, setTransferForm] = useState({ nuevaUbicacion: "", nuevaCantidad: 0 });

  const [editHistorialOpen, setEditHistorialOpen] = useState(false);
  const [editHistorialItem, setEditHistorialItem] = useState<ItemInventarioUsuario | null>(null);
  const [editHistorialForm, setEditHistorialForm] = useState({ cantidad: "", comentarios: "" });

  // 🔥 Paginación de tareas
  const [paginaActual, setPaginaActual] = useState(1);
  const TAREAS_POR_PAGINA = 40;

  // 🔥 Filtro por ubicación
  const [filtroUbicacion, setFiltroUbicacion] = useState<string>("");

  // 🔥 Estado para hallazgo
  const [findingOpen, setFindingOpen] = useState(false);
  const [findingForm, setFindingForm] = useState({ code: "", description: "", quantity: "", organization: "", location: "" });

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const [misTareas, miHistorial] = await Promise.all([
        inventarioService.getMisTareas(usuarioId),
        inventarioService.getMiInventario(usuarioId),
      ]);
      setTareas(misTareas);
      setHistorial(miHistorial);

      // 🔥 Para cada tarea, buscamos el ID real y el ERP actual en stock_almacen
      const nuevosErp: Record<number, number> = {};
      const nuevosStockId: Record<number, number> = {};
      
      await Promise.all(misTareas.map(async (tarea) => {
        const { data } = await supabase
          .from('stock_almacen')
          .select('id, quantity')
          .eq('code', tarea.item_code)
          .eq('locator', tarea.locator_sugerido)
          .eq('organization_code', tarea.organization_code)
          .maybeSingle();
        
        if (data) {
          nuevosErp[tarea.id] = Number(data.quantity) || 0;
          nuevosStockId[tarea.id] = data.id; // 🔥 Guardamos el ID real de stock_almacen
        } else {
          nuevosErp[tarea.id] = tarea.cantidad_erp || 0;
        }
      }));
      
      setErpRealMap(nuevosErp);
      setStockIdMap(nuevosStockId);

    } catch (error) {
      console.error(error);
      toast.error("Error al cargar Mi Inventario");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (usuarioId && usuarioId !== "uid-desconocido") {
      cargarDatos();
    } else {
      setLoading(false);
    }
  }, [usuarioId, refreshTrigger]);

  const handleUpdate = (tareaId: number, campo: string, valor: string) => {
    setEditing((prev) => ({
      ...prev,
      [tareaId]: { ...prev[tareaId], [campo]: valor },
    }));
  };

  const guardarTarea = async (tarea: TareaInventario) => {
    const form = editing[tarea.id] || {};
    const erpReal = erpRealMap[tarea.id] ?? tarea.cantidad_erp ?? 0;
    const stockId = stockIdMap[tarea.id];
    
    const cantidadStr = form.cantidad ?? String(erpReal);
    
    if (cantidadStr === "") {
      toast.error("Ingresa la cantidad física");
      return;
    }
    
    if (!stockId) {
      toast.error("No se encontró el artículo en stock global (verifica código y organización)");
      return;
    }

    try {
      // 1. Guardar en Mi Inventario (historial del usuario)
      await inventarioService.guardarConteo({
        tarea_id: tarea.id,
        usuario_id: usuarioId,
        usuario_email: usuarioEmail,
        item_code: tarea.item_code,
        item_descripcion: tarea.item_descripcion,
        locator: tarea.locator_sugerido,
        organization_code: tarea.organization_code,
        cantidad_fisica: parseFloat(cantidadStr),
        cantidad_erp_snapshot: erpReal,
        fecha_caducidad: form.fecha || null,
        estado: form.estado || null,
        comentarios: form.comentarios || null,
      });

      // 2. Actualizar stock_almacen (Stock Global)
      const { error: stockError } = await supabase
        .from('stock_almacen')
        .update({
          cantidad: parseFloat(cantidadStr),
          fecha_caducidad: form.fecha || null,
          estado: form.estado || null,
          comentarios: form.comentarios || null,
          fecha_cambio: new Date().toISOString()
        })
        .eq('id', stockId);

      if (stockError) throw stockError;

      // 3. 🔥 GUARDAR EN HISTORIAL_STOCK (para que aparezca en el modal Historial)
      const { error: histError } = await supabase
        .from('historial_stock')
        .insert([{
          code: tarea.item_code,
          description: tarea.item_descripcion,
          uom: "",
          quantity_erp: erpReal,
          locator: tarea.locator_sugerido,
          organization_code: tarea.organization_code,
          cantidad_anterior: erpReal,
          cantidad_nueva: parseFloat(cantidadStr),
          responsable: usuarioEmail,
          fecha_cambio: new Date().toISOString(),
        }]);
      if (histError) throw histError;

      toast.success("✅ Conteo guardado y registrado en Historial");
      onDataChanged?.();
      await cargarDatos();
    } catch (error) {
      console.error(error);
      toast.error("Error al guardar: " + (error as Error).message);
    }
  };

  const openTransfer = (tarea: TareaInventario) => {
    setTransferItem(tarea);
    setTransferForm({ nuevaUbicacion: "", nuevaCantidad: erpRealMap[tarea.id] ?? tarea.cantidad_erp ?? 0 });
    setTransferOpen(true);
  };

  const submitTransfer = async () => {
    if (!transferItem || !transferForm.nuevaUbicacion.trim()) {
      toast.error("Ingresa la ubicación destino");
      return;
    }
    try {
      const erpOrigen = erpRealMap[transferItem.id] ?? transferItem.cantidad_erp ?? 0;

      // 1. Guardar en el historial de conteos del usuario
      await inventarioService.guardarConteo({
        tarea_id: transferItem.id,
        usuario_id: usuarioId,
        usuario_email: usuarioEmail,
        item_code: transferItem.item_code,
        item_descripcion: transferItem.item_descripcion,
        locator: transferForm.nuevaUbicacion.toUpperCase(),
        organization_code: transferItem.organization_code,
        cantidad_fisica: transferForm.nuevaCantidad,
        cantidad_erp_snapshot: erpOrigen,
        comentarios: "Transferido a " + transferForm.nuevaUbicacion.toUpperCase(),
      });

      // 2. Guardar en la tabla de movimientos (TRANSFERENCIAS)
      const { error: transError } = await supabase
        .from('transferencias')
        .insert([{
          code: transferItem.item_code,
          description: transferItem.item_descripcion,
          uom: "", // 🔥 No tenemos uom en TareaInventario
          quantity: erpOrigen,
          locator: transferItem.locator_sugerido,
          organization_code: transferItem.organization_code,
          ubicacion_nueva: transferForm.nuevaUbicacion.toUpperCase(),
          cantidad: transferForm.nuevaCantidad,
          responsable: usuarioEmail,
          fecha_cambio: new Date().toISOString(),
        }]);
      if (transError) throw transError;

      // 3. 🔥 Actualizar STOCK GLOBAL con la nueva ubicación y cantidad
      const stockId = stockIdMap[transferItem.id];
      if (stockId) {
        await supabase
          .from('stock_almacen')
          .update({
            locator: transferForm.nuevaUbicacion.toUpperCase(),
            cantidad: transferForm.nuevaCantidad,
            fecha_cambio: new Date().toISOString()
          })
          .eq('id', stockId);
      }

      toast.success("✅ Transferencia registrada y sincronizada con Stock Global");
      setTransferOpen(false);
      onDataChanged?.();
      await cargarDatos();
    } catch (error) {
      console.error(error);
      toast.error("Error al transferir: " + (error as Error).message);
    }
  };

  const openEditHistorial = (item: ItemInventarioUsuario) => {
    setEditHistorialItem(item);
    setEditHistorialForm({ cantidad: String(item.cantidad_fisica), comentarios: item.comentarios || "" });
    setEditHistorialOpen(true);
  };

  const submitEditHistorial = async () => {
    if (!editHistorialItem) return;
    try {
      await inventarioService.guardarConteo({
        tarea_id: editHistorialItem.tarea_id || 0,
        usuario_id: usuarioId,
        usuario_email: usuarioEmail,
        item_code: editHistorialItem.item_code,
        item_descripcion: editHistorialItem.item_descripcion,
        locator: editHistorialItem.locator,
        organization_code: editHistorialItem.organization_code,
        cantidad_fisica: parseFloat(editHistorialForm.cantidad),
        cantidad_erp_snapshot: editHistorialItem.cantidad_erp_snapshot ?? null,
        comentarios: editHistorialForm.comentarios,
      });

      toast.success("✅ Historial actualizado");
      setEditHistorialOpen(false);
      onDataChanged?.();
      await cargarDatos();
    } catch (error) {
      console.error(error);
      toast.error("Error al actualizar");
    }
  };

  const submitHallazgo = async () => {
    try {
      // Guardar en Supabase (hallazgos_manuales)
      const { error } = await supabase
        .from('hallazgos_manuales')
        .insert([{
          codigo: findingForm.code,
          descripcion: findingForm.description,
          cantidad: parseFloat(findingForm.quantity) || 0,
          ubicacion: findingForm.location,
          organizacion: findingForm.organization,
          responsable: usuarioEmail,
          fecha: new Date().toISOString(),
        }]);
      if (error) throw error;

      toast.success("✅ Hallazgo registrado");
      setFindingOpen(false);
      setFindingForm({ code: "", description: "", quantity: "", organization: "", location: "" });
      onDataChanged?.();
    } catch (error) {
      console.error(error);
      toast.error("Error al guardar hallazgo: " + (error as Error).message);
    }
  };

  const eliminarHistorial = async (item: ItemInventarioUsuario) => {
    if (!confirm("¿Eliminar este registro del historial?")) return;
    try {
      const { error } = await supabase
        .from('inventario_usuario')
        .delete()
        .eq('id', item.id);
      if (error) throw error;
      toast.success("✅ Registro eliminado");
      onDataChanged?.();
      await cargarDatos();
    } catch (error) {
      console.error(error);
      toast.error("Error al eliminar");
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-slate-400">Cargando inventario...</div>;
  }

  // 1. Filtrar por estado
  const todasPendientes = tareas.filter((t) => t.estado === "PENDIENTE");

  // 2. Obtener lista única de ubicaciones
  const ubicacionesUnicas = Array.from(new Set(todasPendientes.map(t => t.locator_sugerido))).filter(Boolean).sort();

  // 3. Filtrar por ubicación seleccionada (si hay)
  const pendientes = filtroUbicacion 
    ? todasPendientes.filter(t => t.locator_sugerido === filtroUbicacion)
    : todasPendientes;

  // 4. Paginar
  const totalPaginas = Math.ceil(pendientes.length / TAREAS_POR_PAGINA);
  const inicio = (paginaActual - 1) * TAREAS_POR_PAGINA;
  const pendientesPagina = pendientes.slice(inicio, inicio + TAREAS_POR_PAGINA);

  return (
    <div className="space-y-6">
      <div>
        {/* 🔥 Filtro de Ubicación */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-3 flex items-center gap-3 flex-wrap">
        <label className="text-xs font-bold text-blue-800">📍 Filtrar por Ubicación:</label>
        <select
          value={filtroUbicacion}
          onChange={(e) => { setFiltroUbicacion(e.target.value); setPaginaActual(1); }}
          className="border border-blue-300 rounded-lg px-3 py-1.5 text-sm bg-white font-semibold"
        >
          <option value="">Todas las ubicaciones ({todasPendientes.length})</option>
          {ubicacionesUnicas.map(u => {
            const count = todasPendientes.filter(t => t.locator_sugerido === u).length;
            return (
              <option key={u} value={u}>{u} ({count} tareas)</option>
            );
          })}
        </select>
        {filtroUbicacion && (
          <button
            onClick={() => { setFiltroUbicacion(""); setPaginaActual(1); }}
            className="text-xs bg-red-100 text-red-700 px-3 py-1.5 rounded-lg font-bold hover:bg-red-200"
          >
            ✕ Limpiar filtro
          </button>
        )}
      </div>

      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="text-lg font-bold text-slate-800">📋 Tareas Pendientes ({todasPendientes.length})</h2>
          {totalPaginas > 1 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
                disabled={paginaActual === 1}
                className="px-3 py-1 text-xs font-bold border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40"
              >← Anterior</button>
              <span className="text-xs font-semibold text-slate-600">
                Página {paginaActual} de {totalPaginas}
              </span>
              <button
                onClick={() => setPaginaActual(p => Math.min(totalPaginas, p + 1))}
                disabled={paginaActual === totalPaginas}
                className="px-3 py-1 text-xs font-bold border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40"
              >Siguiente →</button>
            </div>
          )}
        </div>
        {pendientes.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-500 text-sm">
            🎉 No tienes artículos pendientes por inventariar.
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-[1100px] w-full text-xs">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="p-2 text-left">Ubicación ⇅</th>
                    <th className="p-2 text-left">Org ⇅</th>
                    <th className="p-2 text-left">Código ⇅</th>
                    <th className="p-2 text-left">Descripción ⇅</th>
                    <th className="p-2 text-left">ERP ⇅</th>
                    <th className="p-2 text-left min-w-[90px]">Físico</th>
                    <th className="p-2 text-left">Dif</th>
                    <th className="p-2 text-left">Acción</th>
                    <th className="p-2 text-left min-w-[150px]">Caducidad</th>
                    <th className="p-2 text-left min-w-[135px]">Estado</th>
                    <th className="p-2 text-left min-w-[170px]">Comentarios</th>
                    <th className="p-2 text-left">Fotos</th>
                  </tr>
                </thead>
                <tbody>
                  {pendientesPagina.map((tarea) => {
                    const form = editing[tarea.id] || {};
                    const erpReal = erpRealMap[tarea.id] ?? tarea.cantidad_erp ?? 0;
                    const cantFisica = form.cantidad ?? String(erpReal);
                    const diff = Number(cantFisica || 0) - erpReal;
                    
                    return (
                      <tr key={tarea.id} className="border-b border-slate-100 hover:bg-blue-50">
                        <td className="p-2">
                          <span className="bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded">
                            {tarea.locator_sugerido || tarea.locator_sugerido || "S/U"}
                          </span>
                        </td>
                        <td className="p-2 text-slate-500 text-[10px]">{tarea.organization_code || "N/A"}</td>
                        <td className="p-2 font-bold text-blue-600">{tarea.item_code}</td>
                        <td className="p-2 text-[11px]">{tarea.item_descripcion}</td>
                        <td className="p-2">{erpReal}</td>
                        <td className="p-2">
                          <input 
                            type="number"
                            value={cantFisica}
                            onChange={(e) => handleUpdate(tarea.id, "cantidad", e.target.value)}
                            className="w-20 border border-blue-400 rounded px-2 py-1 text-sm"
                          />
                        </td>
                        <td className="p-2">
                          {diff === 0 ? <span className="text-slate-400 text-xs">0</span>
                            : diff > 0 ? <span className="bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded text-xs">+{diff}</span>
                            : <span className="bg-red-100 text-red-800 font-bold px-2 py-0.5 rounded text-xs">{diff}</span>}
                        </td>
                        <td className="p-2 flex gap-1">
                          <button onClick={() => openTransfer(tarea)} title="Transferir"
                            className="px-2 py-1 border border-slate-300 rounded hover:bg-slate-50">🔀</button>
                          <button onClick={() => {
                            setFindingForm({
                              code: tarea.item_code,
                              description: tarea.item_descripcion,
                              quantity: String(tarea.cantidad_erp || ""),
                              organization: tarea.organization_code || "",
                              location: tarea.locator_sugerido || "",
                            });
                            setFindingOpen(true);
                          }} title="Registrar Hallazgo"
                            className="px-2 py-1 border border-amber-300 text-amber-600 rounded hover:bg-amber-50">📝</button>
                        </td>
                        <td className="p-2">
                          <input type="date" value={form.fecha ?? ""}
                            onChange={(e) => handleUpdate(tarea.id, "fecha", e.target.value)}
                            className="w-36 border border-slate-300 rounded px-1 py-1 text-xs" />
                        </td>
                        <td className="p-2">
                          <select value={form.estado ?? ""}
                            onChange={(e) => handleUpdate(tarea.id, "estado", e.target.value)}
                            className="w-28 border border-slate-300 rounded px-1 py-1 text-xs bg-white">
                            <option value="">—</option>
                            <option value="Excelente">Excelente</option>
                            <option value="Bueno">Bueno</option>
                            <option value="Malo">Malo</option>
                          </select>
                        </td>
                        <td className="p-2">
                          <input type="text" value={form.comentarios ?? ""}
                            onChange={(e) => handleUpdate(tarea.id, "comentarios", e.target.value)}
                            placeholder="Comentarios…" className="w-40 border border-slate-300 rounded px-2 py-1 text-xs" />
                        </td>
                        <td className="p-2 flex gap-1">
                          <button
                            onClick={() => toast.info("Abre el módulo de fotos para " + tarea.item_code)}
                            title="Agregar fotos"
                            className="px-2 py-1 border border-blue-300 text-blue-600 rounded hover:bg-blue-50">📷</button>
                          <button onClick={() => guardarTarea(tarea)} className="px-3 py-1 bg-green-600 text-white font-bold rounded hover:bg-green-700 text-xs">💾</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div>
        <h2 className="text-lg font-bold text-slate-800 mb-3">✅ Historial de Conteos</h2>
        {historial.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-400 text-sm">
            Aún no has guardado ningún conteo.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="p-2 text-left">Código</th>
                    <th className="p-2 text-left">Descripción</th>
                    <th className="p-2 text-left">Ubicación</th>
                    <th className="p-2 text-left">Físico</th>
                    <th className="p-2 text-left">Comentarios</th>
                    <th className="p-2 text-left">Fecha</th>
                    <th className="p-2 text-left">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {historial.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="p-2 font-bold text-blue-600">{item.item_code}</td>
                      <td className="p-2">{item.item_descripcion}</td>
                      <td className="p-2">{item.locator}</td>
                      <td className="p-2 font-bold">{item.cantidad_fisica}</td>
                      <td className="p-2 text-slate-500">{item.comentarios || "-"}</td>
                      <td className="p-2 text-slate-400">{new Date(item.updated_at).toLocaleDateString("es-MX")}</td>
                      <td className="p-2 flex gap-1">
                        <button onClick={() => openEditHistorial(item)} className="px-2 py-1 border border-amber-300 text-amber-600 rounded hover:bg-amber-50 text-xs">✏️</button>
                        <button onClick={() => eliminarHistorial(item)} className="px-2 py-1 border border-red-300 text-red-600 rounded hover:bg-red-50 text-xs">🗑️</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {findingOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">📝 Registrar Hallazgo</h3>
            <div className="bg-slate-50 p-3 rounded mb-3">
              <div className="font-bold text-blue-600">{findingForm.code}</div>
              <div className="text-xs text-slate-500">{findingForm.description}</div>
              <span className="inline-block mt-1 bg-slate-200 text-xs px-2 py-0.5 rounded">{findingForm.location}</span>
            </div>
            <label className="block text-xs font-semibold mb-1">Cantidad</label>
            <input type="number" value={findingForm.quantity}
              onChange={e => setFindingForm(p => ({ ...p, quantity: e.target.value }))}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3" />
            <label className="block text-xs font-semibold mb-1">Organización</label>
            <input type="text" value={findingForm.organization}
              onChange={e => setFindingForm(p => ({ ...p, organization: e.target.value }))}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4 uppercase" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setFindingOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={submitHallazgo} className="px-4 py-2 bg-amber-500 text-white rounded-lg font-bold">Guardar Hallazgo</button>
            </div>
          </div>
        </div>
      )}

      {transferOpen && transferItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">🔀 Transferir Material</h3>
            <div className="bg-slate-50 p-3 rounded mb-3">
              <div className="font-bold text-blue-600">{transferItem.item_code}</div>
              <div className="text-xs text-slate-500">{transferItem.item_descripcion}</div>
              <span className="inline-block mt-1 bg-slate-200 text-xs px-2 py-0.5 rounded">{transferItem.locator_sugerido}</span>
            </div>
            <label className="block text-xs font-semibold mb-1">Destino</label>
            <input value={transferForm.nuevaUbicacion} onChange={e => setTransferForm(p => ({ ...p, nuevaUbicacion: e.target.value }))}
              placeholder="Ej: A-02-01" className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3 uppercase" />
            <label className="block text-xs font-semibold mb-1">Cantidad</label>
            <input type="number" value={transferForm.nuevaCantidad} onChange={e => setTransferForm(p => ({ ...p, nuevaCantidad: parseFloat(e.target.value) || 0 }))}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setTransferOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={submitTransfer} className="px-4 py-2 bg-slate-800 text-white rounded-lg font-bold">Confirmar</button>
            </div>
          </div>
        </div>
      )}

      {editHistorialOpen && editHistorialItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">✏️ Editar Conteo</h3>
            <div className="bg-slate-50 p-3 rounded mb-3">
              <div className="font-bold text-blue-600">{editHistorialItem.item_code}</div>
              <div className="text-xs text-slate-500">{editHistorialItem.item_descripcion}</div>
            </div>
            <label className="block text-xs font-semibold mb-1">Cantidad Física</label>
            <input type="number" value={editHistorialForm.cantidad} onChange={e => setEditHistorialForm(p => ({ ...p, cantidad: e.target.value }))}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3" />
            <label className="block text-xs font-semibold mb-1">Comentarios</label>
            <input type="text" value={editHistorialForm.comentarios} onChange={e => setEditHistorialForm(p => ({ ...p, comentarios: e.target.value }))}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setEditHistorialOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={submitEditHistorial} className="px-4 py-2 bg-amber-500 text-white rounded-lg font-bold">Guardar Cambios</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}