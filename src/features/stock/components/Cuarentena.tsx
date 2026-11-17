import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

interface CuarentenaItem {
  id: number;
  code: string;
  description: string;
  locator_origen: string;
  locator_actual: string | null;
  cantidad_fisica: number;
  organization_code: string;
  estado: string;
  usuario_email: string;
  fecha_ingreso: string;
}

export function Cuarentena({ refreshTrigger = 0, onDataChanged }: { refreshTrigger?: number; onDataChanged?: () => void }) {
  const [items, setItems] = useState<CuarentenaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  
  // Modal para recuperar
  const [recuperarOpen, setRecuperarOpen] = useState(false);
  const [itemRecuperar, setItemRecuperar] = useState<CuarentenaItem | null>(null);
  const [nuevaUbicacion, setNuevaUbicacion] = useState("");
  const [cantidadRecuperar, setCantidadRecuperar] = useState<string>("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { cargarCuarentena(); }, [refreshTrigger]);

  const cargarCuarentena = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('cuarentena_stock')
      .select('*')
      .eq('estado', 'CUARENTENA')
      .order('fecha_ingreso', { ascending: false });

    if (error) toast.error("Error al cargar cuarentena");
    else setItems(data || []);
    setLoading(false);
  };

  const abrirRecuperar = (item: CuarentenaItem) => {
    setItemRecuperar(item);
    setNuevaUbicacion(item.locator_origen); // Sugerimos la misma ubicación
    setCantidadRecuperar(String(item.cantidad_fisica));
    setRecuperarOpen(true);
  };

  const confirmarRecuperar = async () => {
    const cantRecuperar = parseFloat(cantidadRecuperar);
    if (!itemRecuperar || !nuevaUbicacion.trim() || isNaN(cantRecuperar) || cantRecuperar <= 0) {
      toast.error("Ingresa una ubicación y cantidad válidas");
      return;
    }
    if (cantRecuperar > itemRecuperar.cantidad_fisica) {
      toast.error("No puedes recuperar más de lo que hay en cuarentena");
      return;
    }

    const destino = nuevaUbicacion.trim().toUpperCase();
    const origen = (itemRecuperar.locator_origen || "").trim().toUpperCase();

    setGuardando(true);
    try {
      // 1. Verificar si ya existe el artículo en la ubicación DESTINO
      const { data: destinoData, error: errorDestino } = await supabase
        .from('stock_almacen')
        .select('id, cantidad')
        .match({
          code: itemRecuperar.code,
          organization_code: itemRecuperar.organization_code,
          locator: destino
        })
        .limit(1);

      if (errorDestino) throw errorDestino;

      if (destinoData && destinoData.length > 0) {
        // Ya existe en destino: sumamos las piezas recuperadas sin tocar otras ubicaciones
        const stockDestino = destinoData[0];
        const nuevaCantidadFisica = (Number(stockDestino.cantidad) || 0) + cantRecuperar;

        const { error: errorUpdate } = await supabase
          .from('stock_almacen')
          .update({
            cantidad: nuevaCantidadFisica,
            fecha_cambio: new Date().toISOString()
          })
          .eq('id', stockDestino.id);

        if (errorUpdate) throw errorUpdate;
      } else {
        // No existe en destino (ej. es una nueva ubicación distinta al origen):
        // obtenemos datos base del origen (uom) para crear la nueva fila en destino sin mover el origen
        const { data: origenData } = await supabase
          .from('stock_almacen')
          .select('uom, description')
          .match({
            code: itemRecuperar.code,
            organization_code: itemRecuperar.organization_code,
            locator: origen
          })
          .limit(1);

        const baseInfo = origenData?.[0];

        const { error: errorInsert } = await supabase
          .from('stock_almacen')
          .insert([{
            code: itemRecuperar.code,
            description: baseInfo?.description || itemRecuperar.description || "",
            uom: baseInfo?.uom || "",
            quantity: 0,
            cantidad: cantRecuperar,
            locator: destino,
            organization_code: itemRecuperar.organization_code,
            fecha_cambio: new Date().toISOString()
          }]);

        if (errorInsert) throw errorInsert;
      }

      // 2. Actualizamos la cuarentena (restamos o marcamos como recuperado)
      const cantidadRestante = itemRecuperar.cantidad_fisica - cantRecuperar;

      if (cantidadRestante <= 0) {
        const { error: errC } = await supabase
          .from('cuarentena_stock')
          .update({
            estado: 'RECUPERADO',
            cantidad_fisica: 0,
            locator_actual: destino
          })
          .eq('id', itemRecuperar.id);
        if (errC) throw errC;
      } else {
        const { error: errC } = await supabase
          .from('cuarentena_stock')
          .update({
            cantidad_fisica: cantidadRestante,
            locator_actual: destino
          })
          .eq('id', itemRecuperar.id);
        if (errC) throw errC;
      }

      toast.success(`✅ ${cantRecuperar} pieza(s) recuperadas en ${destino}.`);
      setRecuperarOpen(false);
      cargarCuarentena();
    } catch (e) {
      toast.error("Error al recuperar: " + (e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const itemsFiltrados = items.filter(i => 
    busqueda ? (
      i.code.toLowerCase().includes(busqueda.toLowerCase()) || 
      (i.description || "").toLowerCase().includes(busqueda.toLowerCase()) ||
      (i.locator_origen || "").toLowerCase().includes(busqueda.toLowerCase())
    ) : true
  );

  return (
    <div className="space-y-4">
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-wrap gap-2 items-center justify-between">
        <div className="flex-1 min-w-[200px]">
          <input 
            value={busqueda} 
            onChange={e => setBusqueda(e.target.value)} 
            placeholder="Buscar por código, descripción o ubicación..." 
            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500" 
          />
        </div>
        <button onClick={cargarCuarentena} className="px-4 py-1.5 bg-slate-800 text-white rounded-lg text-sm font-bold">
          🔄 Actualizar
        </button>
      </div>

      {loading ? (
        <div className="text-center p-10 text-slate-500">Cargando cuarentena...</div>
      ) : itemsFiltrados.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-slate-400">
          {busqueda ? "No se encontraron resultados para tu búsqueda." : "No hay artículos en cuarentena. ¡Todo está en orden!"}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-800 text-white uppercase">
                <tr>
                  <th className="p-2">Fecha</th>
                  <th className="p-2">Código</th>
                  <th className="p-2">Descripción</th>
                  <th className="p-2">Ubicación Origen</th>
                  <th className="p-2 text-center">Cant. Física</th>
                  <th className="p-2">Org</th>
                  <th className="p-2">Reportado por</th>
                  <th className="p-2 text-center">Acción</th>
                </tr>
              </thead>
              <tbody>
                {itemsFiltrados.map(item => (
                  <tr key={item.id} className="border-b border-slate-100 hover:bg-blue-50 transition-colors">
                    <td className="p-2 text-slate-500">{new Date(item.fecha_ingreso).toLocaleDateString()}</td>
                    <td className="p-2 font-mono font-bold text-blue-600">{item.code}</td>
                    <td className="p-2 text-slate-600 truncate max-w-[200px]" title={item.description}>{item.description}</td>
                    <td className="p-2 font-bold text-slate-700">{item.locator_origen}</td>
                    <td className="p-2 text-center font-bold text-red-600">{item.cantidad_fisica}</td>
                    <td className="p-2 text-slate-500">{item.organization_code}</td>
                    <td className="p-2 text-slate-500 truncate max-w-[120px]" title={item.usuario_email}>{item.usuario_email}</td>
                    <td className="p-2 text-center">
                      <button 
                        onClick={() => abrirRecuperar(item)}
                        className="px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700 font-bold text-xs"
                      >
                        📦 Recuperar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL DE RECUPERACIÓN */}
      {recuperarOpen && itemRecuperar && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">📦 Recuperar Artículo de Cuarentena</h3>
            <div className="bg-slate-50 p-3 rounded mb-3 text-sm">
              <div className="font-bold text-blue-600">{itemRecuperar.code}</div>
              <div className="text-xs text-slate-500 mb-1">{itemRecuperar.description}</div>
              <div className="text-xs text-slate-400">Estaba en: <b>{itemRecuperar.locator_origen}</b> (Org: {itemRecuperar.organization_code})</div>
              <div className="text-xs text-slate-400 mt-1">Cantidad contada: <b>{itemRecuperar.cantidad_fisica}</b></div>
            </div>
            <label className="block text-xs font-semibold mb-1">Nueva Ubicación</label>
            <input 
              value={nuevaUbicacion} 
              onChange={e => setNuevaUbicacion(e.target.value)} 
              placeholder="Ej: SP-A01" 
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3 uppercase" 
            />
            <label className="block text-xs font-semibold mb-1">Cantidad Encontrada (Máx: {itemRecuperar.cantidad_fisica})</label>
            <input 
              type="number"
              value={cantidadRecuperar} 
              onChange={e => setCantidadRecuperar(e.target.value)} 
              placeholder="Ej: 1" 
              max={itemRecuperar.cantidad_fisica}
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4" 
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setRecuperarOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={confirmarRecuperar} disabled={guardando} className="px-4 py-2 bg-green-600 text-white rounded-lg font-bold disabled:opacity-50">
                {guardando ? "Guardando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}