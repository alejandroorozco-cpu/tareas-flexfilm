import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  X,
  Search,
  Loader2,
  Check,
  Users,
  Package,
  Building2,
  Plus,
  Sparkles,
  Send,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Proveedor, ProveedorTemporal, PRItem } from "@/types/compras";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { ModalCrearProveedorTemporal } from "./ModalCrearProveedorTemporal";
import { ModalGestionarCc } from "./ModalGestionarCc";
import { generarPdfRfq, type RfqData } from "@/lib/generarRfqPdf";
import { enviarRfqPorEmail } from "@/lib/enviarRfq";

interface Props {
  itemsSeleccionados: PRItem[];
  onClose: () => void;
  onGuardado: () => void;
}

interface ProveedorUnificado {
  origen: "oficial" | "temporal";
  id: number;
  nombre: string;
  email?: string;
  vendor_number?: string;
  vendor_type?: string;
  temporal?: ProveedorTemporal;
  oficial?: Proveedor;
}

// Genera número RFQ único: RFQ-YYYYMMDD-XXXX
function generarRfqNo(): string {
  const ahora = new Date();
  const fecha = ahora.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `RFQ-${fecha}-${rand}`;
}

export function ModalAsignarProveedor({
  itemsSeleccionados,
  onClose,
  onGuardado,
}: Props) {
  const { usuario } = useAuthStore();
  const [oficiales, setOficiales] = useState<Proveedor[]>([]);
  const [temporales, setTemporales] = useState<ProveedorTemporal[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [filtroVendorType, setFiltroVendorType] = useState<string[]>([]);
  const [seleccionados, setSeleccionados] = useState<ProveedorUnificado[]>([]);
  const [modalCrear, setModalCrear] = useState(false);
  const [modalCC, setModalCC] = useState<{ nombre: string; email: string } | null>(null);
  const [itemsCompletos, setItemsCompletos] = useState<PRItem[]>([]);
  const [cargandoItems, setCargandoItems] = useState(false);
  const [notasPorProveedor, setNotasPorProveedor] = useState<Record<string, string>>({}); // NUEVO

  // Cargar items faltantes desde Supabase
  useEffect(() => {
    async function cargarItemsFaltantes() {
      // Encontrar los IDs que no tienen datos completos (solo tienen id)
      const faltantes = itemsSeleccionados.filter(i => !i.item_code).map(i => i.id);
      
      if (faltantes.length === 0) {
        setItemsCompletos(itemsSeleccionados);
        return;
      }

      setCargandoItems(true);
      try {
        const { data, error } = await supabase
          .from("pr_items")
          .select(`
            id, pr_id, item_code, descripcion, cantidad, uom,
            pr:prs(req_no)
          `)
          .in("id", faltantes);

        if (error) throw error;

        // Combinar los que ya teníamos con los nuevos
        const nuevos = (data || []).map((i: any) => ({
          id: i.id,
          pr_id: i.pr_id,
          item_code: i.item_code,
          descripcion: i.descripcion,
          cantidad: i.cantidad,
          uom: i.uom,
          pr: i.pr,
        }));

        const todos = itemsSeleccionados.map(i => {
          const completo = nuevos.find(n => n.id === i.id);
          return completo || i;
        });

        setItemsCompletos(todos as PRItem[]);
      } catch (e: any) {
        console.error(e);
        toast.error("Error al cargar items: " + e.message);
      } finally {
        setCargandoItems(false);
      }
    }
    
    cargarItemsFaltantes();
  }, [itemsSeleccionados]);

  async function cargar() {
    setCargando(true);
    try {
      const [oficialesRes, temporalesRes] = await Promise.all([
        supabase
          .from("proveedores")
          .select("id, vendor_number, vendor_name, email_address, phone_number, country, vendor_type, activo")
          .eq("activo", true)
          .order("vendor_name", { ascending: true })
          .limit(2000),
        supabase
          .from("proveedores_temporales")
          .select("*")
          .eq("activo", true)
          .order("vendor_name", { ascending: true }),
      ]);

      if (oficialesRes.error) throw oficialesRes.error;
      if (temporalesRes.error) throw temporalesRes.error;

      setOficiales(oficialesRes.data || []);
      setTemporales(temporalesRes.data || []);
    } catch (e: any) {
      console.error(e);
      toast.error("Error al cargar proveedores: " + e.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  // Unificar
  const todosProveedores: ProveedorUnificado[] = useMemo(() => {
    const lista: ProveedorUnificado[] = [];
    oficiales.forEach((p) => {
      lista.push({
        origen: "oficial",
        id: p.id,
        nombre: p.vendor_name,
        email: p.email_address,
        vendor_number: p.vendor_number,
        vendor_type: p.vendor_type,
        oficial: p,
      });
    });
    temporales.forEach((p) => {
      lista.push({
        origen: "temporal",
        id: p.id,
        nombre: p.vendor_name,
        email: p.email_address,
        vendor_type: "Temporal",
        temporal: p,
      });
    });
    return lista;
  }, [oficiales, temporales]);

  const vendorTypesUnicos = useMemo(() => {
    const tipos = new Set<string>();
    todosProveedores.forEach((p) => {
      if (p.vendor_type && p.origen === "oficial") tipos.add(p.vendor_type);
    });
    tipos.add("Temporal");
    return Array.from(tipos).sort();
  }, [todosProveedores]);

  const proveedoresFiltrados = useMemo(() => {
    let lista = todosProveedores;
    if (filtroVendorType.length > 0) {
      lista = lista.filter((p) => filtroVendorType.includes(p.vendor_type || ""));
    }
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase();
      lista = lista.filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.email?.toLowerCase().includes(q) ||
          p.vendor_number?.toLowerCase().includes(q)
      );
    }
    return lista;
  }, [todosProveedores, filtroVendorType, busqueda]);

  function toggleVendorType(tipo: string) {
    setFiltroVendorType((prev) =>
      prev.includes(tipo) ? prev.filter((t) => t !== tipo) : [...prev, tipo]
    );
  }

  function estaSeleccionado(p: ProveedorUnificado): boolean {
    return seleccionados.some((s) => s.origen === p.origen && s.id === p.id);
  }

  function toggleProveedor(p: ProveedorUnificado) {
    if (estaSeleccionado(p)) {
      setSeleccionados(seleccionados.filter((s) => !(s.origen === p.origen && s.id === p.id)));
    } else {
      setSeleccionados([...seleccionados, p]);
    }
  }

  function quitarSeleccionado(p: ProveedorUnificado) {
    setSeleccionados(seleccionados.filter((s) => !(s.origen === p.origen && s.id === p.id)));
  }

  // Asignar a N proveedores → crea N RFQs + N asignaciones por item
  async function asignar() {
    if (seleccionados.length === 0) {
      toast.error("Selecciona al menos un proveedor");
      return;
    }
    if (!usuario) return;

    setGuardando(true);
    try {
      // 1. Generar un RFQ por cada proveedor
      const rfqs = seleccionados.map((prov) => ({
        proveedor: prov,
        rfqNo: generarRfqNo(),
      }));

      // 2. Por cada item × proveedor → crear asignación en BD
      const asignaciones: any[] = [];
      for (const item of itemsCompletos) {
        for (const rfq of rfqs) {
          asignaciones.push({
            pr_item_id: item.id,
            proveedor_id: rfq.proveedor.origen === "oficial" ? rfq.proveedor.id : null,
            proveedor_temp_id: rfq.proveedor.origen === "temporal" ? rfq.proveedor.id : null,
            rfq_no: rfq.rfqNo,
            estado: "enviada", // Nace como enviada
            enviado_en: new Date().toISOString(),
            creado_por: usuario.uid,
            creado_por_nombre: usuario.nombre,
            creado_por_email: usuario.email,
            notas: notasPorProveedor[`${rfq.proveedor.origen}-${rfq.proveedor.id}`]?.trim() || null, // NUEVO
          });
        }
      }

      // 3. Insertar en Supabase
      const { error: errAsig } = await supabase
        .from("asignaciones_rfq")
        .insert(asignaciones);
      if (errAsig) throw errAsig;

      // 4. Actualizar estado de los items a "asignado"
      const itemIds = itemsSeleccionados.map((i) => i.id);
      const { error: errItems } = await supabase
        .from("pr_items")
        .update({ estatus: "asignado" })
        .in("id", itemIds);
      if (errItems) throw errItems;

      // 5. Enviar correos automáticamente
      toast.loading("Generando PDFs y enviando correos...", { id: "envio-auto" });

      for (const rfq of rfqs) {
        // Preparar datos del PDF
        const pdfData: RfqData = {
          rfqNo: rfq.rfqNo,
          fecha: new Date().toLocaleDateString("es-MX"),
          correoComprador: usuario.email || "",
          nombreSolicitante: usuario.nombre || "",
          proveedorNombre: rfq.proveedor.nombre,
          proveedorContacto: rfq.proveedor.email, // Asumiendo que email es el contacto
          proveedorDireccion: "",
          lineas: itemsCompletos.map((i) => ({
            itemCode: i.item_code,
            descripcion: i.descripcion,
            cantidad: i.cantidad,
            unidad: i.uom,
            req_no: i.pr?.req_no,
          })),
        };

        // Generar PDF
        const pdfBlob = await generarPdfRfq(pdfData);

        // Crear token en Supabase
        const token = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
        const expiraEn = new Date();
        expiraEn.setDate(expiraEn.getDate() + 7);

        await supabase.from("rfq_tokens").insert({
          token,
          rfq_no: rfq.rfqNo,
          proveedor_email: rfq.proveedor.email,
          proveedor_nombre: rfq.proveedor.nombre,
          expira_en: expiraEn.toISOString(),
          creado_por: usuario.uid,
          comprador_email: usuario.email,
          comprador_nombre: usuario.nombre,
        });

        const baseUrl = window.location.origin;
        const linkCotizar = `${baseUrl}/cotizar/${token}`;
        const prsTexto = Array.from(new Set(itemsSeleccionados.map((i: any) => i.pr?.req_no).filter(Boolean))).join(', ');

        // Enviar email
        await enviarRfqPorEmail({
          rfqNo: rfq.rfqNo,
          proveedorEmail: rfq.proveedor.email || "",
          proveedorNombre: rfq.proveedor.nombre,
          compradorNombre: usuario.nombre,
          compradorEmail: usuario.email,
          totalItems: itemsSeleccionados.length,
          pdfBlob,
          linkCotizar,
          prsTexto,
          instrucciones: notasPorProveedor[`${rfq.proveedor.origen}-${rfq.proveedor.id}`] || "", // NUEVO
        });
      }

      toast.dismiss("envio-auto");
      toast.success(`Asignados y enviados a ${rfqs.length} proveedores`);
      onGuardado();
    } catch (e: any) {
      toast.dismiss("envio-auto");
      console.error(e);
      toast.error("Error al asignar y enviar: " + e.message);
    } finally {
      setGuardando(false);
    }
  }

  function proveedorCreado(nuevo: ProveedorTemporal) {
    setTemporales([...temporales, nuevo]);
    setSeleccionados([
      ...seleccionados,
      {
        origen: "temporal",
        id: nuevo.id,
        nombre: nuevo.vendor_name,
        email: nuevo.email_address,
        vendor_type: "Temporal",
        temporal: nuevo,
      },
    ]);
  }

  // Previsualización: cuántos RFQs se generarán
  const totalAsignaciones = itemsSeleccionados.length * seleccionados.length;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl my-8 max-h-[90vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-slate-200 flex-shrink-0">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-brand/10">
                <Users className="w-5 h-5 text-brand" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Asignar proveedores
                </h2>
                <p className="text-xs text-slate-500">
                  {itemsSeleccionados.length}{" "}
                  {itemsSeleccionados.length === 1 ? "item" : "items"} ·{" "}
                  {seleccionados.length}{" "}
                  {seleccionados.length === 1 ? "proveedor" : "proveedores"}{" "}
                  seleccionados
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setModalCrear(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-100 text-amber-800 text-xs font-semibold hover:bg-amber-200 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Nuevo proveedor
              </button>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Layout 2 columnas: izquierda items, derecha proveedores */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-0 min-h-0 overflow-hidden">
            {/* Columna izquierda: items + proveedores seleccionados */}
            <div className="border-r border-slate-200 flex flex-col min-h-0 overflow-hidden bg-slate-50">
              {/* Items */}
              <div className="p-3 border-b border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                  Items ({itemsSeleccionados.length})
                </h3>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {itemsSeleccionados.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-1.5 px-2 py-1 rounded bg-white border border-slate-200 text-xs"
                    >
                      <Package className="w-3 h-3 text-slate-400 flex-shrink-0" />
                      <span className="font-mono font-semibold truncate">
                        {item.item_code}
                      </span>
                      <span className="text-slate-400">×</span>
                      <span className="text-slate-600">{item.cantidad}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Proveedores seleccionados */}
              <div className="p-3 flex-1 overflow-y-auto">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2 flex items-center gap-1">
                  <Send className="w-3 h-3" />
                  Proveedores ({seleccionados.length})
                </h3>
                {seleccionados.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    Selecciona proveedores de la derecha →
                  </p>
                ) : (
                  <div className="space-y-1">
                    {seleccionados.map((p) => (
                      <div
                        key={`${p.origen}-${p.id}`}
                        className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-white border border-slate-200 text-xs group"
                      >
                        <div
                          className={cn(
                            "w-2 h-2 rounded-full flex-shrink-0",
                            p.origen === "oficial" ? "bg-slate-400" : "bg-amber-500"
                          )}
                        />
                        <div className="flex-1 min-w-0">
                          <span className="truncate font-medium block">{p.nombre}</span>
                          <input
                            type="text"
                            value={notasPorProveedor[`${p.origen}-${p.id}`] || ""}
                            onChange={(e) => setNotasPorProveedor(prev => ({ ...prev, [`${p.origen}-${p.id}`]: e.target.value }))}
                            placeholder="Instrucciones / Cita..."
                            className="w-full mt-1 px-2 py-1 text-[11px] border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-brand/30"
                          />
                        </div>
                        <button
                          onClick={() => setModalCC({ nombre: p.nombre, email: p.email || "" })}
                          className="text-slate-400 hover:text-brand transition ml-1"
                          title="Gestionar copias (CC)"
                        >
                          <Users className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => quitarSeleccionado(p)}
                          className="opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-700 transition ml-1"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Columna derecha: buscador + lista de proveedores */}
            <div className="flex flex-col min-h-0 overflow-hidden">
              {/* Filtros */}
              <div className="p-3 border-b border-slate-200 space-y-2 flex-shrink-0">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar proveedor..."
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                  />
                </div>

                {vendorTypesUnicos.length > 0 && (
                  <div className="flex flex-wrap gap-1 items-center">
                    <span className="text-[10px] font-semibold text-slate-500 uppercase">
                      Filtro:
                    </span>
                    {vendorTypesUnicos.map((tipo) => (
                      <button
                        key={tipo}
                        onClick={() => toggleVendorType(tipo)}
                        className={cn(
                          "px-2 py-0.5 rounded text-[11px] font-semibold transition",
                          filtroVendorType.includes(tipo)
                            ? "bg-brand text-white"
                            : tipo === "Temporal"
                            ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        )}
                      >
                        {tipo === "Temporal" ? "🆕 Temporal" : tipo}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Lista */}
              <div className="flex-1 overflow-y-auto min-h-0">
                {cargando ? (
                  <div className="p-12 flex items-center justify-center gap-2 text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Cargando...
                  </div>
                ) : proveedoresFiltrados.length === 0 ? (
                  <div className="p-12 text-center text-slate-500">
                    <Building2 className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                    <p>Sin resultados</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {proveedoresFiltrados.slice(0, 100).map((prov) => {
                      const sel = estaSeleccionado(prov);
                      return (
                        <button
                          key={`${prov.origen}-${prov.id}`}
                          onClick={() => toggleProveedor(prov)}
                          className={cn(
                            "w-full text-left p-2.5 hover:bg-slate-50 transition flex items-center gap-3",
                            sel && "bg-brand/5 border-l-4 border-brand"
                          )}
                        >
                          <div
                            className={cn(
                              "w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0",
                              sel
                                ? "bg-brand border-brand text-white"
                                : "border-slate-300"
                            )}
                          >
                            {sel && <Check className="w-3.5 h-3.5" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-sm text-slate-900 truncate">
                                {prov.nombre}
                              </span>
                              {prov.origen === "temporal" ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                                  🆕 Temporal
                                </span>
                              ) : (
                                prov.vendor_type && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                                    {prov.vendor_type}
                                  </span>
                                )
                              )}
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                              {prov.vendor_number && (
                                <span className="font-mono">{prov.vendor_number}</span>
                              )}
                              {prov.email && (
                                <>
                                  {prov.vendor_number && <span className="text-slate-300">·</span>}
                                  <span className="truncate">{prov.email}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>



          {/* Footer */}
          <div className="p-4 border-t border-slate-200 flex items-center justify-between gap-2 flex-shrink-0">
            <div className="text-xs text-slate-500">
              {seleccionados.length > 0 && itemsSeleccionados.length > 0 ? (
                <>
                  Se crearán <strong>{totalAsignaciones}</strong> asignaciones y{" "}
                  <strong>{seleccionados.length}</strong>{" "}
                  {seleccionados.length === 1 ? "RFQ" : "RFQs"}
                </>
              ) : (
                <span>Selecciona proveedores para continuar</span>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={onClose}
                disabled={guardando}
                className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={asignar}
                disabled={seleccionados.length === 0 || guardando}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
              >
                {guardando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                Asignar a {seleccionados.length}{" "}
                {seleccionados.length === 1 ? "proveedor" : "proveedores"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {modalCrear && (
        <ModalCrearProveedorTemporal
          onClose={() => setModalCrear(false)}
          onCreado={proveedorCreado}
        />
      )}
      {modalCC && (
        <ModalGestionarCc
          proveedorNombre={modalCC.nombre}
          proveedorEmail={modalCC.email}
          onClose={() => setModalCC(null)}
        />
      )}
    </>
  );
}









