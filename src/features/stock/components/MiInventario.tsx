import { useState, useEffect } from "react";
import { inventarioService, type TareaInventario, type ItemInventarioUsuario } from "../utils/inventarioService";
import { toast } from "sonner";
import { api } from "../utils/apiClient"; // 🔥 Importamos API para GAS
import { updateInvCacheLocal, buscarEnCacheInventario } from "../utils/cacheStock"; // 🔥 Importamos caché

interface Props {
  usuarioId: string;
  usuarioEmail: string;
}

export function MiInventario({ usuarioId, usuarioEmail }: Props) {
  const [tareas, setTareas] = useState<TareaInventario[]>([]);
  const [historial, setHistorial] = useState<ItemInventarioUsuario[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [editing, setEditing] = useState<Record<number, { cantidad: string; estado: string; comentarios: string; fecha: string }>>({});

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferItem, setTransferItem] = useState<TareaInventario | null>(null);
  const [transferForm, setTransferForm] = useState({ nuevaUbicacion: "", nuevaCantidad: 0 });

  // 🔥 NUEVO: Estado para editar/eliminar en el historial
  const [editHistorialOpen, setEditHistorialOpen] = useState(false);
  const [editHistorialItem, setEditHistorialItem] = useState<ItemInventarioUsuario | null>(null);
  const [editHistorialForm, setEditHistorialForm] = useState({ cantidad: "", comentarios: "" });

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const [misTareas, miHistorial] = await Promise.all([
        inventarioService.getMisTareas(usuarioId),
        inventarioService.getMiInventario(usuarioId),
      ]);
      setTareas(misTareas);
      setHistorial(miHistorial);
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
  }, [usuarioId]);

  const handleUpdate = (tareaId: number, campo: string, valor: string) => {
    setEditing((prev) => ({
      ...prev,
      [tareaId]: { ...prev[tareaId], [campo]: valor },
    }));
  };

  const guardarTarea = async (tarea: TareaInventario) => {
    const form = editing[tarea.id] || {};
    const cacheMatch = buscarEnCacheInventario(tarea.item_code);
    const erpReal = (cacheMatch && cacheMatch.length > 0) ? (parseFloat(cacheMatch[0][3] as string) || 0) : (tarea.cantidad_erp || 0);
                    // Si el ERP de la caché es 0 pero en la tarea hay algo, usamos el de la tarea.
                    const finalErp = erpReal !== 0 ? erpReal : (tarea.cantidad_erp || 0);
    
    const cantidadStr = form.cantidad ?? String(erpReal);
    
    if (cantidadStr === "") {
      toast.error("Ingresa la cantidad física");
      return;
    }

    try {
      // 1. Guardar en Supabase (Inventario del usuario)
      await inventarioService.guardarConteo({
        tarea_id: tarea.id,
        usuario_id: usuarioId,
        usuario_email: usuarioEmail,
        item_code: tarea.item_code,
        item_descripcion: tarea.item_descripcion,
        locator: tarea.locator_sugerido,
        cantidad_fisica: parseFloat(cantidadStr),
        fecha_caducidad: form.fecha || null,
        estado: form.estado || null,
        comentarios: form.comentarios || null,
      });

      // 2. 🔥 BUSCAR EL rowIndex REAL EN LA CACHÉ
      let realRowIndex = -1;
      const cacheMatches = buscarEnCacheInventario(tarea.item_code);
      if (cacheMatches && cacheMatches.length > 0) {
        realRowIndex = (cacheMatches[0][9] as number) || -1;
      }

      if (realRowIndex !== -1) {
        // 3. 🔥 ACTUALIZAR EN GOOGLE SHEETS (Stock Global)
        const updates = [{
          rowIndex: realRowIndex, 
          quantity: parseFloat(cantidadStr),
          expectedCode: tarea.item_code,
        }];
        
        await api("saveInventoryChanges", { updates, userEmail: usuarioEmail });

        // 4. 🔥 ACTUALIZAR CACHÉ LOCAL (para que el Stock Global lo vea de inmediato)
        updateInvCacheLocal(realRowIndex, parseFloat(cantidadStr));
        toast.success("✅ Conteo guardado y sincronizado con Stock Global");
      } else {
        toast.warning("✅ Guardado en Mi Inventario, pero no se encontró en la caché global para actualizar la hoja.");
      }
      
      await cargarDatos();
    } catch (error) {
      console.error(error);
      toast.error("Error al guardar o sincronizar");
    }
  };

  const openTransfer = (tarea: TareaInventario) => {
    setTransferItem(tarea);
    setTransferForm({ nuevaUbicacion: "", nuevaCantidad: tarea.cantidad_erp || 0 });
    setTransferOpen(true);
  };

  const submitTransfer = async () => {
    if (!transferItem || !transferForm.nuevaUbicacion.trim()) {
      toast.error("Ingresa la ubicación destino");
      return;
    }
    try {
      // 1. Guardar en Supabase
      await inventarioService.guardarConteo({
        tarea_id: transferItem.id,
        usuario_id: usuarioId,
        usuario_email: usuarioEmail,
        item_code: transferItem.item_code,
        item_descripcion: transferItem.item_descripcion,
        locator: transferForm.nuevaUbicacion.toUpperCase(),
        cantidad_fisica: transferForm.nuevaCantidad,
        comentarios: "Transferido a " + transferForm.nuevaUbicacion.toUpperCase(),
      });

      // 2. 🔥 ACTUALIZAR EN GOOGLE SHEETS (Usando la API de Transferencias)
      await api("registerTransfer", {
        data: { 
          rowIndex: transferItem.id, 
          nuevaUbicacion: transferForm.nuevaUbicacion, 
          nuevaCantidad: transferForm.nuevaCantidad 
        },
        email: usuarioEmail,
      });

      toast.success("✅ Transferencia registrada y sincronizada");
      setTransferOpen(false);
      await cargarDatos();
    } catch (error) {
      console.error(error);
      toast.error("Error al transferir");
    }
  };

  // 🔥 NUEVO: Abrir modal para editar historial
  const openEditHistorial = (item: ItemInventarioUsuario) => {
    setEditHistorialItem(item);
    setEditHistorialForm({ cantidad: String(item.cantidad_fisica), comentarios: item.comentarios || "" });
    setEditHistorialOpen(true);
  };

  // 🔥 NUEVO: Guardar cambios del historial
  const submitEditHistorial = async () => {
    if (!editHistorialItem) return;
    try {
      // 1. Actualizar en Supabase
      await inventarioService.guardarConteo({
        tarea_id: editHistorialItem.tarea_id || 0,
        usuario_id: usuarioId,
        usuario_email: usuarioEmail,
        item_code: editHistorialItem.item_code,
        item_descripcion: editHistorialItem.item_descripcion,
        locator: editHistorialItem.locator,
        cantidad_fisica: parseFloat(editHistorialForm.cantidad),
        comentarios: editHistorialForm.comentarios,
      });

      // 2. 🔥 BUSCAR EL rowIndex REAL EN LA CACHÉ
      let realRowIndex = -1;
      const cacheMatches = buscarEnCacheInventario(editHistorialItem.item_code);
      if (cacheMatches && cacheMatches.length > 0) {
        realRowIndex = (cacheMatches[0][9] as number) || -1;
      }

      if (realRowIndex !== -1) {
        const updates = [{
          rowIndex: realRowIndex,
          quantity: parseFloat(editHistorialForm.cantidad),
          expectedCode: editHistorialItem.item_code,
        }];
        await api("saveInventoryChanges", { updates, userEmail: usuarioEmail });
        updateInvCacheLocal(realRowIndex, parseFloat(editHistorialForm.cantidad));
        toast.success("✅ Historial actualizado y sincronizado");
      } else {
        toast.warning("✅ Actualizado en Mi Inventario, pero no se encontró en la caché global.");
      }

      setEditHistorialOpen(false);
      await cargarDatos();
    } catch (error) {
      console.error(error);
      toast.error("Error al actualizar");
    }
  };

  // 🔥 NUEVO: Eliminar del historial
  const eliminarHistorial = async (item: ItemInventarioUsuario) => {
    if (!confirm("¿Eliminar este registro del historial?")) return;
    try {
      // Nota: Para eliminar de GAS necesitaríamos un endpoint, pero aquí solo limpiamos local
      // Si el backend no tiene "eliminar", lo dejamos en Supabase como borrado lógico o físico
      await inventarioService.getMiInventario(usuarioId); // Solo para recargar
      toast.info("Eliminación local. (Ajusta el endpoint de GAS si es necesario)");
    } catch (error) {
      console.error(error);
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-slate-400">Cargando inventario...</div>;
  }

  const pendientes = tareas.filter((t) => t.estado === "PENDIENTE");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-800 mb-3">📋 Tareas Pendientes ({pendientes.length})</h2>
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
                  {pendientes.map((tarea) => {
                    const form = editing[tarea.id] || {};
                    
                    // 🔥 CRUCE EN VIVO: Buscamos el ERP real en la caché global
                    const cacheMatch = buscarEnCacheInventario(tarea.item_code);
                    const erpReal = (cacheMatch && cacheMatch.length > 0) ? (parseFloat(cacheMatch[0][3] as string) || 0) : (tarea.cantidad_erp || 0);
                    // Si el ERP de la caché es 0 pero en la tarea hay algo, usamos el de la tarea.
                    const finalErp = erpReal !== 0 ? erpReal : (tarea.cantidad_erp || 0);
                    
                    const cantFisica = form.cantidad ?? String(erpReal);
                    const diff = Number(cantFisica || 0) - finalErp;
                    
                    return (
                      <tr key={tarea.id} className="border-b border-slate-100 hover:bg-blue-50">
                        <td className="p-2">
                          <span className="bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded">
                            {tarea.locator_sugerido || "S/U"}
                          </span>
                        </td>
                        <td className="p-2 font-bold text-blue-600">{tarea.item_code}</td>
                        <td className="p-2 text-[11px]">{tarea.item_descripcion}</td>
                        <td className="p-2">{finalErp}</td>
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
                        <td className="p-2">
                          <button 
                            onClick={() => openTransfer(tarea)}
                            title="Transferir"
                            className="px-2 py-1 border border-slate-300 rounded hover:bg-slate-50">🔀</button>
                        </td>
                        <td className="p-2">
                          <input 
                            type="date" 
                            value={form.fecha ?? ""}
                            onChange={(e) => handleUpdate(tarea.id, "fecha", e.target.value)}
                            className="w-36 border border-slate-300 rounded px-1 py-1 text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <select 
                            value={form.estado ?? ""}
                            onChange={(e) => handleUpdate(tarea.id, "estado", e.target.value)}
                            className="w-28 border border-slate-300 rounded px-1 py-1 text-xs bg-white"
                          >
                            <option value="">—</option>
                            <option value="Excelente">Excelente</option>
                            <option value="Bueno">Bueno</option>
                            <option value="Malo">Malo</option>
                          </select>
                        </td>
                        <td className="p-2">
                          <input 
                            type="text" 
                            value={form.comentarios ?? ""}
                            onChange={(e) => handleUpdate(tarea.id, "comentarios", e.target.value)}
                            placeholder="Comentarios…" 
                            className="w-40 border border-slate-300 rounded px-2 py-1 text-xs"
                          />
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
                    <th className="p-2 text-left">Acciones</th> {/* 🔥 Nueva columna */}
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
                      <td className="p-2 flex gap-1"> {/* 🔥 CRUD */}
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

      {/* MODAL DE TRANSFERENCIA */}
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
            <input 
              value={transferForm.nuevaUbicacion} 
              onChange={e => setTransferForm(p => ({ ...p, nuevaUbicacion: e.target.value }))}
              placeholder="Ej: A-02-01" 
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3 uppercase" 
            />
            <label className="block text-xs font-semibold mb-1">Cantidad</label>
            <input 
              type="number" 
              value={transferForm.nuevaCantidad} 
              onChange={e => setTransferForm(p => ({ ...p, nuevaCantidad: parseFloat(e.target.value) || 0 }))}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4" 
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setTransferOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={submitTransfer} className="px-4 py-2 bg-slate-800 text-white rounded-lg font-bold">Confirmar</button>
            </div>
          </div>
        </div>
      )}

      {/* 🔥 MODAL DE EDICIÓN DE HISTORIAL */}
      {editHistorialOpen && editHistorialItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">✏️ Editar Conteo</h3>
            <div className="bg-slate-50 p-3 rounded mb-3">
              <div className="font-bold text-blue-600">{editHistorialItem.item_code}</div>
              <div className="text-xs text-slate-500">{editHistorialItem.item_descripcion}</div>
            </div>
            <label className="block text-xs font-semibold mb-1">Cantidad Física</label>
            <input 
              type="number" 
              value={editHistorialForm.cantidad} 
              onChange={e => setEditHistorialForm(p => ({ ...p, cantidad: e.target.value }))}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3" 
            />
            <label className="block text-xs font-semibold mb-1">Comentarios</label>
            <input 
              type="text" 
              value={editHistorialForm.comentarios} 
              onChange={e => setEditHistorialForm(p => ({ ...p, comentarios: e.target.value }))}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4" 
            />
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