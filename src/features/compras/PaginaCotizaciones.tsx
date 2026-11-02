import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Loader2,
  Send,
  FileText,
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  ChevronDown,
  ChevronRight,
  Eye,
  X,
  BarChart3,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import { ModalEnviarRfq } from "./ModalEnviarRfq";
import { ModalCompararCotizaciones } from "./ModalCompararCotizaciones";
import { TrackerRfq } from "./TrackerRfq";
import { ModalGestionarCc } from "./ModalGestionarCc";

interface RfqItem {
  id: number;
  rfq_no: string;
  estado: string;
  creado_en: string;
  proveedor_nombre: string;
  proveedor_email: string;
  proveedor_origen: "oficial" | "temporal";
  items: Array<{
    pr_item_id: number;
    item_code: string;
    descripcion: string;
    cantidad: number;
    uom: string;
    req_no?: string;
  }>;
  prs: string[];
}

export function PaginaCotizaciones() {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();
  
  const [rfqs, setRfqs] = useState<RfqItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [expandido, setExpandido] = useState<string | null>(null);
  const [rfqEnviando, setRfqEnviando] = useState<RfqItem | null>(null);
  const [contadoresRespuestas, setContadoresRespuestas] = useState<Record<string, number>>({});
  const [filtroEstado, setFiltroEstado] = useState<string | null>(null);
  
  // Estados para comparación
  const [rfqsSeleccionados, setRfqsSeleccionados] = useState<string[]>([]);
  const [modalComparar, setModalComparar] = useState(false);

  const [ccList, setCcList] = useState<Record<string, string[]>>({});
  const [modalCC, setModalCC] = useState<{ nombre: string; email: string } | null>(null);

  async function cargar() {
    setCargando(true);
    try {
      let query = supabase
        .from("asignaciones_rfq")
        .select(`
          id, rfq_no, estado, creado_en, pr_item_id, proveedor_id, proveedor_temp_id, creado_por_email
        `)
        .order("creado_en", { ascending: false })
        .limit(500);

      if (usuario?.rol !== "admin" && usuario?.email) {
        query = query.eq("creado_por_email", usuario.email);
      }

      const { data: asignaciones, error } = await query;
      if (error) throw error;

      if (!asignaciones || asignaciones.length === 0) {
        setRfqs([]);
        setCargando(false);
        return;
      }

      // Agrupar por rfq_no
      const grupos = new Map<string, any[]>();
      asignaciones.forEach((a) => {
        if (!a.rfq_no) return;
        if (!grupos.has(a.rfq_no)) grupos.set(a.rfq_no, []);
        grupos.get(a.rfq_no)!.push(a);
      });

      const proveedorIds = new Set<number>();
      const proveedorTempIds = new Set<number>();
      const prItemIds = new Set<number>();

      asignaciones.forEach((a) => {
        if (a.proveedor_id) proveedorIds.add(a.proveedor_id);
        if (a.proveedor_temp_id) proveedorTempIds.add(a.proveedor_temp_id);
        if (a.pr_item_id) prItemIds.add(a.pr_item_id);
      });

      const [provsRes, provsTempRes, itemsRes] = await Promise.all([
        proveedorIds.size > 0
          ? supabase.from("proveedores").select("id, vendor_name, email_address").in("id", Array.from(proveedorIds))
          : Promise.resolve({ data: [] }),
        proveedorTempIds.size > 0
          ? supabase.from("proveedores_temporales").select("id, vendor_name, email_address").in("id", Array.from(proveedorTempIds))
          : Promise.resolve({ data: [] }),
        prItemIds.size > 0
          ? supabase.from("pr_items").select(`id, item_code, descripcion, cantidad, uom, pr:prs(req_no)`).in("id", Array.from(prItemIds))
          : Promise.resolve({ data: [] }),
      ]);

      const provsMap = new Map((provsRes.data || []).map((p: any) => [p.id, p]));
      const provsTempMap = new Map((provsTempRes.data || []).map((p: any) => [p.id, p]));
      const itemsMap = new Map((itemsRes.data || []).map((i: any) => [i.id, i]));

      const rfqsList: RfqItem[] = [];

      grupos.forEach((grupo, rfqNo) => {
        const primera = grupo[0];
        let proveedorNombre = "—";
        let proveedorEmail = "";
        let origen: "oficial" | "temporal" = "oficial";

        if (primera.proveedor_id) {
          const p = provsMap.get(primera.proveedor_id);
          if (p) { proveedorNombre = p.vendor_name; proveedorEmail = p.email_address; }
        } else if (primera.proveedor_temp_id) {
          const p = provsTempMap.get(primera.proveedor_temp_id);
          if (p) { proveedorNombre = p.vendor_name; proveedorEmail = p.email_address; }
          origen = "temporal";
        }

        const items = grupo.map((a) => {
          const item = itemsMap.get(a.pr_item_id);
          if (!item) return null;
          return {
            pr_item_id: item.id,
            item_code: item.item_code,
            descripcion: item.descripcion,
            cantidad: item.cantidad,
            uom: item.uom,
            req_no: item.pr?.req_no,
          };
        }).filter((x) => x !== null);

        const prsUnicas = Array.from(new Set(items.map((i: any) => i.req_no).filter(Boolean)));

        rfqsList.push({
          id: primera.id,
          rfq_no: rfqNo,
          estado: primera.estado,
          creado_en: primera.creado_en,
          proveedor_nombre: proveedorNombre,
          proveedor_email: proveedorEmail,
          proveedor_origen: origen,
          items: items as any,
          prs: prsUnicas,
        });
      });

      rfqsList.sort((a, b) => new Date(b.creado_en).getTime() - new Date(a.creado_en).getTime());
      setRfqs(rfqsList);

      if (rfqsList.length > 0) {
        const rfqNos = rfqsList.map((r) => r.rfq_no);
        const { data: cots } = await supabase.from("cotizaciones_proveedor").select("rfq_no").in("rfq_no", rfqNos);
        const contadores: Record<string, number> = {};
        (cots || []).forEach((c) => {
          contadores[c.rfq_no] = (contadores[c.rfq_no] || 0) + 1;
        });
        setContadoresRespuestas(contadores);
      }
    } catch (e: any) {
      console.error(e);
      toast.error("Error al cargar cotizaciones: " + e.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
    // Cargar CCs
    supabase.from("proveedores_cc").select("*").then(({ data }) => {
      const agrupados: Record<string, string[]> = {};
      (data || []).forEach((c: any) => {
        if (!agrupados[c.proveedor_email]) agrupados[c.proveedor_email] = [];
        agrupados[c.proveedor_email].push(c.cc_email);
      });
      setCcList(agrupados);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enviados = rfqs.filter((r) => r.estado === "enviada" || r.estado === "po_generada");
  const respondidos = rfqs.filter((r) => r.estado === "respondida");

  const rfqsFiltrados = filtroEstado === null 
    ? rfqs 
    : filtroEstado === "enviada" ? enviados
    : filtroEstado === "respondida" ? respondidos
    : rfqs;

  function toggleRfq(rfqNo: string) {
    setRfqsSeleccionados((prev) =>
      prev.includes(rfqNo) ? prev.filter((id) => id !== rfqNo) : [...prev, rfqNo]
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1400px] mx-auto pb-24">
      {/* Header */}
      <div>
        
        
        <button
          onClick={() => setFiltroEstado(filtroEstado === "enviada" ? null : "enviada")}
          className={cn(
            "bg-blue-50 border-2 rounded-xl p-4 text-left transition",
            filtroEstado === "enviada" ? "border-blue-500 shadow-lg shadow-blue-500/10" : "border-blue-200 hover:border-blue-300"
          )}
        >
          <div className="flex items-center gap-2 mb-1">
            <Mail className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-semibold text-blue-900 uppercase">Enviados</span>
          </div>
          <p className="text-2xl font-bold text-blue-900">{enviados.length}</p>
          {filtroEstado === "enviada" && <p className="text-[10px] text-blue-700 mt-1 uppercase font-bold">Filtrado</p>}
        </button>
        
        <button
          onClick={() => setFiltroEstado(filtroEstado === "respondida" ? null : "respondida")}
          className={cn(
            "bg-green-50 border-2 rounded-xl p-4 text-left transition",
            filtroEstado === "respondida" ? "border-green-500 shadow-lg shadow-green-500/10" : "border-green-200 hover:border-green-300"
          )}
        >
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle2 className="w-4 h-4 text-green-600" />
            <span className="text-xs font-semibold text-green-900 uppercase">Respondidos</span>
          </div>
          <p className="text-2xl font-bold text-green-900">{respondidos.length}</p>
          {filtroEstado === "respondida" && <p className="text-[10px] text-green-700 mt-1 uppercase font-bold">Filtrado</p>}
        </button>
      </div>

      {/* Lista */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {cargando ? (
          <div className="p-12 flex items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin" />
            Cargando...
          </div>
        ) : rfqsFiltrados.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <h2 className="text-lg font-bold text-slate-900 mb-2">No hay cotizaciones</h2>
            <p className="text-slate-500 text-sm max-w-md mx-auto">Asigna proveedores a items desde Compras para generar RFQs.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {rfqsFiltrados.map((rfq) => {
              const isExpanded = expandido === rfq.rfq_no;
              return (
                <div key={rfq.rfq_no} className="border-b border-slate-100 last:border-0">
                  <div
                    onClick={() => setExpandido(isExpanded ? null : rfq.rfq_no)}
                    className="w-full text-left p-4 hover:bg-slate-50 transition flex items-center gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={rfqsSeleccionados.includes(rfq.rfq_no)}
                        onChange={() => toggleRfq(rfq.rfq_no)}
                        className="w-4 h-4 rounded border-slate-300 text-brand focus:ring-brand cursor-pointer"
                      />
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-brand text-sm">{rfq.rfq_no}</span>
                        <span className={cn(
                          "text-[10px] px-1.5 py-0.5 rounded font-bold uppercase",
                          rfq.estado === "pendiente" && "bg-amber-100 text-amber-800",
                          rfq.estado === "enviada" && "bg-blue-100 text-blue-800",
                          rfq.estado === "respondida" && "bg-green-100 text-green-800",
                          rfq.estado === "po_generada" && "bg-purple-100 text-purple-800"
                        )}>
                          {rfq.estado}
                        </span>
                        {rfq.proveedor_origen === "temporal" && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Temporal</span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-3 text-xs text-slate-600 flex-wrap">
                        <span className="flex items-center gap-1"><Building2 className="w-3 h-3 text-slate-400" />{rfq.proveedor_nombre}</span>
                        {rfq.proveedor_email && <span className="flex items-center gap-1"><Mail className="w-3 h-3 text-slate-400" />{rfq.proveedor_email}</span>}
                        <span className="text-slate-400">{rfq.items.length} {rfq.items.length === 1 ? "item" : "items"}</span>
                      </div>
                      {rfq.prs && rfq.prs.length > 0 && (
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold uppercase text-slate-400">PRs:</span>
                          {rfq.prs.map((pr, idx) => (
                            <span key={idx} className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                              {pr}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <Send className="w-4 h-4 text-slate-300 flex-shrink-0" />
                  </div>

                  {isExpanded && (
                    <div className="bg-slate-50 px-4 py-3 border-t border-slate-100">
                      {/* Tracker de progreso */}
                      <TrackerRfq estado={rfq.estado} />
                      
                      <table className="w-full text-xs mt-4">
                        <thead>
                          <tr className="text-left text-slate-500 font-semibold uppercase text-[10px]">
                            <th className="pb-2">PR</th>
                            <th className="pb-2">Item</th>
                            <th className="pb-2">Descripción</th>
                            <th className="pb-2 text-right">Cantidad</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {rfq.items.map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-1.5 font-mono text-brand">{item.req_no}</td>
                              <td className="py-1.5 font-mono">{item.item_code}</td>
                              <td className="py-1.5 max-w-xs truncate">{item.descripcion}</td>
                              <td className="py-1.5 text-right">{item.cantidad} {item.uom}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="mt-3 flex justify-end gap-2 items-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setModalCC({ nombre: rfq.proveedor_nombre, email: rfq.proveedor_email });
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand transition"
                        title="Gestionar Copias (CC)"
                      >
                        <Users className="w-4 h-4" />
                      </button>
                    </div>
                        {/* 🔥 BOTÓN TEMPORAL PARA DESCARGAR EL PDF */}
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            toast.loading("Generando PDF...", { id: "pdf-download" });
                            try {
                              const { generarPdfRfq } = await import("@/lib/generarRfqPdf");
                              const data = {
                                rfqNo: rfq.rfq_no,
                                fecha: new Date().toLocaleDateString("es-MX"),
                                correoComprador: usuario?.email || "",
                                nombreSolicitante: usuario?.nombre || "",
                                proveedorNombre: rfq.proveedor_nombre,
                                proveedorContacto: rfq.proveedor_email,
                                proveedorDireccion: "",
                                lineas: rfq.items.map((item) => ({
                                  itemCode: item.item_code,
                                  descripcion: item.descripcion,
                                  cantidad: item.cantidad,
                                  unidad: item.uom,
                                  req_no: item.req_no,
                                })),
                              };
                              const prsTexto = rfq.prs.join(", ");
                              const blob = await generarPdfRfq(data, prsTexto);
                              
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement("a");
                              a.href = url;
                              a.download = `RFQ-${rfq.rfq_no}.pdf`;
                              document.body.appendChild(a);
                              a.click();
                              document.body.removeChild(a);
                              URL.revokeObjectURL(url);
                              
                              toast.success("PDF descargado", { id: "pdf-download" });
                            } catch (error: any) {
                              console.error(error);
                              toast.error("Error al generar PDF: " + error.message, { id: "pdf-download" });
                            }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-300 transition"
                          title="Descargar PDF del RFQ"
                        >
                          <FileText className="w-3 h-3" />
                          PDF
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setModalCC({ nombre: rfq.proveedor_nombre, email: rfq.proveedor_email });
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
                          title="Gestionar copias (CC)"
                        >
                          <Users className="w-3 h-3" />
                          CC
                        </button>
                        {(contadoresRespuestas[rfq.rfq_no] || 0) > 0 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/supervisor/compras/cotizaciones/${encodeURIComponent(rfq.rfq_no)}`);
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition"
                          >
                            <Eye className="w-3 h-3" />
                            Ver respuestas ({contadoresRespuestas[rfq.rfq_no]})
                          </button>
                        )}
                        {rfq.estado === "enviada" || rfq.estado === "respondida" ? (
                          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-100 text-green-800 text-xs font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            {rfq.estado === "respondida" ? "Respondida" : "Ya enviado"}
                          </span>
                        ) : (
                          <button
                            onClick={(e) => { e.stopPropagation(); setRfqEnviando(rfq); }}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand-dark transition"
                          >
                            <Send className="w-3 h-3" />
                            Enviar RFQ
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Barra flotante de comparación */}
      {rfqsSeleccionados.length >= 2 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
          <div className="bg-slate-900 text-white rounded-2xl shadow-2xl px-6 py-4 flex items-center gap-6">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-sm font-bold">{rfqsSeleccionados.length}</div>
              <span className="text-sm font-medium">RFQs seleccionados</span>
            </div>
            <div className="w-px h-6 bg-slate-700" />
            <button
              onClick={() => setModalComparar(true)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-dark transition font-bold text-sm shadow-lg shadow-brand/20"
            >
              <BarChart3 className="w-5 h-5" />
              Comparar
            </button>
            <button
              onClick={() => setRfqsSeleccionados([])}
              className="p-2 rounded-lg hover:bg-slate-800 transition text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Modales */}
      {modalCC && (
        <ModalGestionarCc
          proveedorNombre={modalCC.nombre}
          proveedorEmail={modalCC.email}
          onClose={() => setModalCC(null)}
        />
      )}

      {modalComparar && (
        <ModalCompararCotizaciones
          rfqsSeleccionados={rfqsSeleccionados}
          onClose={() => setModalComparar(false)}
        />
      )}
      {rfqEnviando && (
        <ModalEnviarRfq
          rfq={{
            rfqNo: rfqEnviando.rfq_no,
            proveedorNombre: rfqEnviando.proveedor_nombre,
            proveedorEmail: rfqEnviando.proveedor_email,
            items: rfqEnviando.items.map((i) => ({
              item_code: i.item_code,
              descripcion: i.descripcion,
              cantidad: i.cantidad,
              uom: i.uom,
            })),
          }}
          onClose={() => setRfqEnviando(null)}
          onEnviado={() => { setRfqEnviando(null); cargar(); }}
        />
      )}
    </div>
  );
}
