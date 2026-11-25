import { useEffect, useState } from "react";
import { X, CheckCircle2, TrendingDown, Star, Loader2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

interface Props {
  rfqsSeleccionados: string[];
  rfqFiltroBase?: string;
  onClose: () => void;
}

export function ModalCompararCotizaciones({ rfqsSeleccionados, rfqFiltroBase, onClose }: Props) {
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [proveedores, setProveedores] = useState<any[]>([]);

  useEffect(() => {
    async function cargar() {
      if (rfqsSeleccionados.length < 2) {
        setError("Selecciona al menos 2 RFQs para comparar");
        setCargando(false);
        return;
      }

      try {
        // 1. Cargar cotizaciones de los RFQs seleccionados
        const { data: cots, error: errCot } = await supabase
          .from("cotizaciones_proveedor")
          .select("*")
          .in("rfq_no", rfqsSeleccionados);

        if (errCot) throw errCot;
        if (!cots || cots.length === 0) {
          setError("No se encontraron cotizaciones para los RFQs seleccionados");
          setCargando(false);
          return;
        }

        // 2. Obtener items únicos
        const itemIds = Array.from(new Set(cots.map((c) => c.pr_item_id)));
        const { data: itemsData } = await supabase
          .from("pr_items")
          .select(`
            id, item_code, descripcion, cantidad, uom,
            pr:prs(req_no)
          `)
          .in("id", itemIds);

        const itemsRfq = (itemsData || []).map((i: any) => ({
          pr_item_id: i.id,
          item_code: i.item_code,
          descripcion: i.descripcion,
          cantidad: i.cantidad,
          uom: i.uom,
          req_no: i.pr?.req_no,
        }));
        setItems(itemsRfq);

        // 3. Agrupar por proveedor
        const porProveedor = new Map<string, any>();

        cots.forEach((c: any) => {
          const key = c.proveedor_email || c.proveedor_nombre || "desconocido";
          if (!porProveedor.has(key)) {
            porProveedor.set(key, {
              proveedor_nombre: c.proveedor_nombre || "—",
              proveedor_email: c.proveedor_email || "—",
              items: {},
              total: 0,
              moneda: c.moneda || "USD",
            });
          }
          const prov = porProveedor.get(key)!;
          prov.items[c.pr_item_id] = c;

          const item = itemsRfq.find((i) => i.pr_item_id === c.pr_item_id);
          if (item && c.precio_unitario) {
            prov.total += c.precio_unitario * item.cantidad;
          }
        });

        const lista = Array.from(porProveedor.values());
        lista.sort((a, b) => a.total - b.total);
        setProveedores(lista);
      } catch (e: any) {
        console.error(e);
        setError("Error al cargar: " + e.message);
      } finally {
        setCargando(false);
      }
    }
    cargar();
  }, [rfqsSeleccionados, rfqFiltroBase]);

  const mejorTotal = proveedores.length > 0 ? Math.min(...proveedores.map((p) => p.total)) : 0;
  const proveedorGanador = proveedores.find((p) => p.total === mejorTotal);

  return (
    <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-[90vw] max-w-[1400px] max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 flex-shrink-0">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <TrendingDown className="w-6 h-6 text-brand" />
              Comparacion de Cotizaciones
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {proveedores.length} proveedores comparados
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-auto p-4">
          {cargando ? (
            <div className="flex items-center justify-center h-full text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin" /> Cargando comparacion...
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full text-red-500 gap-2">
              <AlertCircle className="w-10 h-10" />
              <p className="text-lg">{error}</p>
            </div>
          ) : proveedores.length === 0 ? (
            <p className="text-center text-slate-500 py-10">No hay datos para comparar.</p>
          ) : (
            <>
              {/* Totales */}
              <div className="grid gap-3 mb-6" style={{ gridTemplateColumns: `repeat(${proveedores.length}, minmax(0, 1fr))` }}>
                {proveedores.map((prov, idx) => {
                  const esGanador = prov.total === mejorTotal;
                  return (
                    <div key={idx} className={cn("rounded-xl p-4 border-2", esGanador ? "bg-green-50 border-green-500 shadow-lg" : "bg-slate-50 border-slate-200")}>
                      {esGanador && (
                        <div className="flex items-center gap-1 text-green-700 text-[10px] font-bold uppercase mb-1">
                          <Star className="w-3 h-3" /> Mejor total
                        </div>
                      )}
                      <p className="font-bold text-slate-900 text-sm truncate">{prov.proveedor_nombre}</p>
                      <p className="text-2xl font-bold mt-2 text-slate-900">{(prov.total || 0).toFixed(2)} <span className="text-sm">{prov.moneda}</span></p>
                    </div>
                  );
                })}
              </div>

              {/* Tabla */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-100 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-3 text-left text-xs font-bold text-slate-600">Item</th>
                      <th className="px-3 py-3 text-right text-xs font-bold text-slate-600 w-20">Cant.</th>
                      {proveedores.map((prov, idx) => (
                        <th key={idx} className={cn("px-3 py-3 text-right text-xs font-bold", prov.total === mejorTotal ? "text-green-700 bg-green-50" : "text-slate-600")}>
                          {prov.proveedor_nombre.substring(0, 25)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => {
                      let mejorPrecio = Infinity;
                      proveedores.forEach((prov) => {
                        const cot = prov.items[item.pr_item_id];
                        if (cot && cot.precio_unitario < mejorPrecio) mejorPrecio = cot.precio_unitario;
                      });

                      return (
                        <tr key={item.pr_item_id} className="hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <div className="font-mono text-xs text-brand">{item.req_no}</div>
                            <div className="text-xs text-slate-700 mt-1 max-w-xs truncate">{item.descripcion}</div>
                          </td>
                          <td className="px-3 py-2 text-right font-medium">{item.cantidad} {item.uom}</td>
                          {proveedores.map((prov, idx) => {
                            const cot = prov.items[item.pr_item_id];
                            const esMejorPrecio = cot && cot.precio_unitario === mejorPrecio;
                            return (
                              <td key={idx} className={cn("px-3 py-2 text-right", esMejorPrecio && "bg-green-50")}>
                                {cot ? (
                                  <div>
                                    <div className={cn("font-semibold", esMejorPrecio ? "text-green-700" : "text-slate-900")}>
                                      ${(cot.precio_unitario || 0).toFixed(2)}
                                    </div>
                                    {cot.dias_entrega && <div className="text-[10px] text-slate-500">{cot.dias_entrega} dias</div>}
                                  </div>
                                ) : <span className="text-slate-300">-</span>}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 flex justify-end">
          <button onClick={onClose} className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-700">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}