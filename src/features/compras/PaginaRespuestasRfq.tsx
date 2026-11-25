import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Loader2,
  Building2,
  Mail,
  CheckCircle2,
  Star,
  TrendingDown,
  FileText,
  BarChart3,
  CheckSquare,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { ModalAceptarCotizacion } from "./ModalAceptarCotizacion";
import { ModalCompararCotizaciones } from "./ModalCompararCotizaciones";

interface CotizacionItem {
  id: number;
  pr_item_id: number;
  precio_unitario: number;
  dias_entrega: number | null;
  moneda: string;
  notas: string | null;
  cotizacion_pdf_url: string | null;
}

interface ProveedorRespuesta {
  proveedor_nombre: string;
  proveedor_email: string;
  items: Record<number, CotizacionItem>;
  total: number;
  moneda: string;
  pdf_url: string | null;
}

interface ItemRfq {
  pr_item_id: number;
  item_code: string;
  descripcion: string;
  cantidad: number;
  uom: string;
  req_no?: string;
}

export function PaginaRespuestasRfq() {
  const { rfqNo } = useParams<{ rfqNo: string }>();
  const navigate = useNavigate();

  const [cargando, setCargando] = useState(true);
  const [proveedores, setProveedores] = useState<ProveedorRespuesta[]>([]);
  const [items, setItems] = useState<ItemRfq[]>([]);
  const [modalAceptar, setModalAceptar] = useState<ProveedorRespuesta | null>(null);
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [modalComparar, setModalComparar] = useState(false);

  async function cargar() {
    if (!rfqNo) return;
    setCargando(true);
    try {
      const { data: cotizaciones, error } = await supabase
        .from("cotizaciones_proveedor")
        .select("*")
        .eq("rfq_no", decodeURIComponent(rfqNo));

      if (error) throw error;

      if (!cotizaciones || cotizaciones.length === 0) {
        setCargando(false);
        return;
      }

      const prItemIds = Array.from(new Set(cotizaciones.map((c) => c.pr_item_id)));
      const { data: itemsData } = await supabase
        .from("pr_items")
        .select(`
          id, item_code, descripcion, cantidad, uom,
          pr:prs(req_no)
        `)
        .in("id", prItemIds);

      const itemsRfq: ItemRfq[] = (itemsData || []).map((i: any) => ({
        pr_item_id: i.id,
        item_code: i.item_code,
        descripcion: i.descripcion,
        cantidad: i.cantidad,
        uom: i.uom,
        req_no: i.pr?.req_no,
      }));
      setItems(itemsRfq);

      const porProveedor = new Map<string, ProveedorRespuesta>();

      cotizaciones.forEach((c) => {
        const key = c.proveedor_email || c.proveedor_nombre || "desconocido";
        if (!porProveedor.has(key)) {
          porProveedor.set(key, {
            proveedor_nombre: c.proveedor_nombre || "—",
            proveedor_email: c.proveedor_email || "—",
            items: {},
            total: 0,
            moneda: c.moneda || "USD",
            pdf_url: c.cotizacion_pdf_url || null,
          });
        }
        const prov = porProveedor.get(key)!;
        prov.items[c.pr_item_id] = c;

        if (!prov.pdf_url && c.cotizacion_pdf_url) {
          prov.pdf_url = c.cotizacion_pdf_url;
        }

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
      toast.error("Error al cargar: " + e.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rfqNo]);

  const proveedorGanador = proveedores.length > 0 ? proveedores[0] : null;

  function toggleSeleccionado(email: string) {
    const nuevo = new Set(seleccionados);
    if (nuevo.has(email)) nuevo.delete(email);
    else nuevo.add(email);
    setSeleccionados(nuevo);
  }

  const proveedoresSeleccionados = proveedores.filter((p) =>
    seleccionados.has(p.proveedor_email)
  );

  if (cargando) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh] text-slate-400 gap-2">
        <Loader2 className="w-6 h-6 animate-spin" />
        Cargando respuestas...
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      <div>
        <button
          onClick={() => navigate("/supervisor/compras/cotizaciones")}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Regresar
        </button>
        <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
          <FileText className="w-8 h-8 text-slate-400" />
          Respuestas del {decodeURIComponent(rfqNo || "")}
        </h1>
        <p className="text-slate-500 mt-1">
          {proveedores.length} {proveedores.length === 1 ? "cotizacion recibida" : "cotizaciones recibidas"}
        </p>
      </div>

      {proveedores.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Mail className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-slate-900 mb-2">Sin respuestas aun</h2>
          <p className="text-slate-500 text-sm">El proveedor aun no ha enviado su cotizacion.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {proveedores.map((prov, idx) => (
              <div
                key={idx}
                className={cn(
                  "bg-white rounded-2xl border-2 p-5 space-y-3",
                  idx === 0
                    ? "border-green-500 shadow-lg shadow-green-500/10"
                    : "border-slate-200"
                )}
              >
                {idx === 0 && (
                  <div className="flex items-center gap-1.5 text-green-700 text-xs font-bold uppercase">
                    <Star className="w-4 h-4" />
                    Mejor precio
                  </div>
                )}
                <div className="flex items-start gap-2">
                  <button
                    onClick={() => toggleSeleccionado(prov.proveedor_email)}
                    className={cn(
                      "w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition",
                      seleccionados.has(prov.proveedor_email)
                        ? "bg-brand border-brand text-white"
                        : "border-slate-300 hover:border-brand"
                    )}
                  >
                    {seleccionados.has(prov.proveedor_email) && (
                      <CheckCircle2 className="w-3 h-3" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-slate-900">{prov.proveedor_nombre}</h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                      <Mail className="w-3 h-3" />
                      {prov.proveedor_email}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-slate-900">
                      {(prov.total || 0).toFixed(2)}
                    </span>
                    <span className="text-sm text-slate-500">{prov.moneda}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {Object.keys(prov.items).length} items cotizados
                  </p>
                </div>

                {idx !== 0 && proveedorGanador && (
                  <div className="flex items-center gap-1 text-xs text-red-600">
                    <TrendingDown className="w-3 h-3 rotate-180" />
                    Diferencia: {((prov.total || 0) - (proveedorGanador.total || 0)).toFixed(2)}{" "}
                    {prov.moneda}
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  {prov.pdf_url && (
                    <a
                      href={prov.pdf_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100 transition"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Ver cotizacion PDF
                    </a>
                  )}
                  <button
                    onClick={() => setModalAceptar(prov)}
                    className="w-full px-3 py-2 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700 transition flex items-center justify-center gap-1"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Aceptar cotizacion
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50">
              <h2 className="font-bold text-slate-900">Comparacion por item</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-100 border-b border-slate-200">
                  <tr className="text-left text-xs font-bold uppercase text-slate-600">
                    <th className="px-3 py-2">PR / Item</th>
                    <th className="px-3 py-2">Descripcion</th>
                    <th className="px-3 py-2 text-right">Cant.</th>
                    {proveedores.map((p, i) => (
                      <th key={i} className="px-3 py-2 text-right">
                        {p.proveedor_nombre.substring(0, 20)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    let mejorPrecio = Infinity;
                    proveedores.forEach((prov) => {
                      const cot = prov.items[item.pr_item_id];
                      if (cot && cot.precio_unitario !== null && cot.precio_unitario < mejorPrecio) {
                        mejorPrecio = cot.precio_unitario;
                      }
                    });

                    return (
                      <tr key={item.pr_item_id} className="hover:bg-slate-50">
                        <td className="px-3 py-2">
                          <div className="font-mono text-xs text-brand">{item.req_no}</div>
                          <div className="font-mono text-xs text-slate-500">{item.item_code}</div>
                        </td>
                        <td className="px-3 py-2 max-w-xs truncate" title={item.descripcion}>
                          {item.descripcion}
                        </td>
                        <td className="px-3 py-2 text-right font-medium">
                          {item.cantidad} {item.uom}
                        </td>
                        {proveedores.map((prov, i) => {
                          const cot = prov.items[item.pr_item_id];
                          const esMejor = cot && cot.precio_unitario === mejorPrecio;
                          return (
                            <td
                              key={i}
                              className={cn(
                                "px-3 py-2 text-right",
                                esMejor && "bg-green-50 font-bold text-green-700"
                              )}
                            >
                              {cot ? (
                                <div>
                                  <div>${(cot.precio_unitario || 0).toFixed(2)}</div>
                                  {cot.dias_entrega && (
                                    <div className="text-xs text-slate-500">
                                      {cot.dias_entrega} dias
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Barra flotante de comparación */}
      {seleccionados.size >= 2 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40">
          <div className="bg-slate-900 text-white rounded-2xl shadow-2xl px-6 py-3 flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-sm font-bold">
                {seleccionados.size}
              </div>
              <span className="text-sm">proveedores seleccionados</span>
            </div>
            <div className="w-px h-6 bg-slate-700" />
            <button
              onClick={() => setModalComparar(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark transition font-semibold text-sm"
            >
              <BarChart3 className="w-4 h-4" />
              Comparar
            </button>
            <button
              onClick={() => setSeleccionados(new Set())}
              className="p-1.5 rounded-lg hover:bg-slate-800 transition"
              title="Limpiar selección"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {modalComparar && (
        <ModalCompararCotizaciones
          rfqsSeleccionados={Array.from(seleccionados)}
          rfqFiltroBase={decodeURIComponent(rfqNo || "")}
          onClose={() => setModalComparar(false)}
        />
      )}

      {modalAceptar && (
        <ModalAceptarCotizacion
          rfqNo={decodeURIComponent(rfqNo || "")}
          proveedorNombre={modalAceptar.proveedor_nombre}
          proveedorEmail={modalAceptar.proveedor_email}
          total={modalAceptar.total}
          moneda={modalAceptar.moneda}
          items={items}
          cotizaciones={modalAceptar.items}
          onClose={() => setModalAceptar(null)}
          onAceptado={() => {
            setModalAceptar(null);
            cargar();
          }}
        />
      )}
    </div>
  );
}