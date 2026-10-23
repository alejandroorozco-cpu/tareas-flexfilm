import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import {
  Search,
  Loader2,
  Package,
  Hash,
  ChevronLeft,
  ChevronRight,
  Calendar,
  X,
  Send,
  Users,
  Building2,
  FileText,
} from "lucide-react";
import type { PRItem } from "@/types/compras";
import { cn } from "@/lib/utils";
import { ModalAsignarProveedor } from "./ModalAsignarProveedor";

const POR_PAGINA = 50;

type FiltroFecha = "todas" | "hoy" | "semana" | "mes" | "rango";

export function PaginaCompras() {
  const navigate = useNavigate();
  const { usuario } = useAuthStore();
  const [items, setItems] = useState<PRItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstatus, setFiltroEstatus] = useState("todos");
  const [filtroOrgCode, setFiltroOrgCode] = useState("todos");
  const [filtroFecha, setFiltroFecha] = useState<FiltroFecha>("todas");
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");
  const [cargando, setCargando] = useState(true);
  
  // Selección
  const [seleccionados, setSeleccionados] = useState<Set<number>>(new Set());
  const [modalAsignar, setModalAsignar] = useState(false);

  // Cargar datos desde Supabase
  async function cargar() {
    console.log(">>> FUNCIÓN CARGAR INICIADA <<<");
    if (!usuario) return;
    setCargando(true);
    
    try {
      let query = supabase
        .from("pr_items")
        .select(`
          *,
          proveedor:proveedores(id, vendor_name, email_address, vendor_type),
          pr:prs(id, req_no, estatus)
        `, { count: "exact" })
        .limit(1000);

      const { data, error } = await query;
      if (error) throw error;
      
      let dataFiltrada = data || [];

      // 1. FILTRO BASE: Estatus válido (pendiente, approved, in process) y sin PO
      dataFiltrada = dataFiltrada.filter(item => {
        const estatus = (item.req_status || "").toString().trim().toLowerCase();
        const esValido = estatus === "approved";
        const sinPO = !item.po_number || String(item.po_number).trim() === "";
        return esValido && sinPO;
      });

      // 2. FILTRO POR ROL
      if (usuario?.rol === "comprador" && usuario?.email) {
        const { data: aliasData } = await supabase
          .from("buyer_aliases")
          .select("alias_erp")
          .ilike("email", usuario.email.trim())
          .maybeSingle();

        if (aliasData && aliasData.alias_erp) {
          const aliasBuscado = aliasData.alias_erp.toLowerCase().trim();
          dataFiltrada = dataFiltrada.filter(item => {
            // Si el item no tiene comprador, no lo mostramos (solo lo suyo)
            if (!item.assign_buyer_name) return false;
            // Comparar si el nombre incluye el alias
            return item.assign_buyer_name.toLowerCase().trim().includes(aliasBuscado);
          });
        } else {
          dataFiltrada = [];
        }
      }

      // --- CRUZAR CON RFQs ---
      // 1. Obtener todos los IDs de los items filtrados
      const itemIds = dataFiltrada.map(item => item.id);

      if (itemIds.length > 0) {
        // 2. Buscar los RFQs enviados para esos items
        const { data: rfqsData } = await supabase
          .from("asignaciones_rfq")
          .select("rfq_no, pr_item_id, proveedor_id, proveedor_temp_id")
          .in("pr_item_id", itemIds);

        if (rfqsData && rfqsData.length > 0) {
          // 3. Obtener los IDs únicos de proveedores para buscar sus nombres
          const provIds = rfqsData.map(r => r.proveedor_id).filter(id => id);
          const tempIds = rfqsData.map(r => r.proveedor_temp_id).filter(id => id);

          const provMap: Record<number, string> = {};
          const tempMap: Record<number, string> = {};

          if (provIds.length > 0) {
            const { data: provs } = await supabase.from("proveedores").select("id, vendor_name").in("id", provIds);
            provs?.forEach(p => { provMap[p.id] = p.vendor_name; });
          }

          if (tempIds.length > 0) {
            const { data: temps } = await supabase.from("proveedores_temporales").select("id, vendor_name").in("id", tempIds);
            temps?.forEach(t => { tempMap[t.id] = t.vendor_name; });
          }

          // 4. Agrupar los nombres por item
          const rfqsPorItem: Record<number, string[]> = {};
          rfqsData.forEach(r => {
            if (!rfqsPorItem[r.pr_item_id]) rfqsPorItem[r.pr_item_id] = [];
            const nombre = (r.proveedor_id ? provMap[r.proveedor_id] : null) || 
                           (r.proveedor_temp_id ? tempMap[r.proveedor_temp_id] : null) || 
                           "Proveedor desconocido";
            if (!rfqsPorItem[r.pr_item_id].includes(nombre)) {
              rfqsPorItem[r.pr_item_id].push(nombre);
            }
          });

          // 5. Agregar el arreglo "rfqs" a cada item con los nombres
          dataFiltrada = dataFiltrada.map(item => ({
            ...item,
            rfqs: rfqsPorItem[item.id] || []
          }));
        } else {
          // Si no hay RFQs, asignamos un arreglo vacío a cada item
          dataFiltrada = dataFiltrada.map(item => ({ ...item, rfqs: [] }));
        }
      } else {
        dataFiltrada = dataFiltrada.map(item => ({ ...item, rfqs: [] }));
      }

      setItems(dataFiltrada);
      setTotal(dataFiltrada.length);
      
    } catch (e: any) {
      console.error("EXCEPCIÓN EN CARGAR:", e);
      toast.error("Error al cargar compras: " + (e.message || e));
    } finally {
      setCargando(false);
    }
  }
useEffect(() => {
    console.log("USUARIO EN USEEFFECT:", usuario?.email);
    // Llamar a cargar sin importar si hay usuario (para probar)
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario]);

  const totalPaginas = Math.ceil(total / POR_PAGINA);

  // Toggle selección
  function toggleSeleccion(id: number) {
    const nuevo = new Set(seleccionados);
    if (nuevo.has(id)) nuevo.delete(id);
    else nuevo.add(id);
    setSeleccionados(nuevo);
  }

  function toggleTodos() {
    const todosEnPagina = items.every((i) => seleccionados.has(i.id));
    const nuevo = new Set(seleccionados);
    
    if (todosEnPagina) {
      // Deseleccionar solo los de esta página
      items.forEach((i) => nuevo.delete(i.id));
    } else {
      // Seleccionar los de esta página (sin borrar los de otras)
      items.forEach((i) => nuevo.add(i.id));
    }
    setSeleccionados(nuevo);
  }

  function limpiarFiltros() {
    setBusqueda("");
    setFiltroEstatus("todos");
    setFiltroFecha("todas");
    setFechaDesde("");
    setFechaHasta("");
    setPagina(1);
    // NO limpiamos los seleccionados al limpiar filtros
  }

  // --- LÓGICA DE FILTRADO ---
  const itemsFiltrados = items.filter(item => {
    // 1. Filtro de búsqueda (texto)
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase().trim();
      const coincide =
        (item.item_code || "").toLowerCase().includes(q) ||
        (item.descripcion || "").toLowerCase().includes(q) ||
        (item.pr?.req_no || "").toLowerCase().includes(q) ||
        (item.po_number || "").toLowerCase().includes(q) ||
        (item.proveedor?.vendor_name || "").toLowerCase().includes(q) ||
        ((item as any).org_code || "").toLowerCase().includes(q);
      if (!coincide) return false;
    }

    // 2. Filtro de Org Code
    if (filtroOrgCode !== "todos" && (item as any).org_code !== filtroOrgCode) return false;

    // 3. Filtro de estatus
    if (filtroEstatus === "sin_proveedor" && item.proveedor_id) return false;
    if (filtroEstatus === "con_proveedor" && !item.proveedor_id) return false;

    // 3. Filtro de fecha
    if (filtroFecha !== "todas") {
      if (!item.req_date) return false;
      const fechaItem = new Date(item.req_date + 'T00:00:00');
      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0);

      if (filtroFecha === "hoy") {
        if (fechaItem.getTime() !== hoy.getTime()) return false;
      } else if (filtroFecha === "semana") {
        const hace7 = new Date(hoy);
        hace7.setDate(hoy.getDate() - 7);
        if (fechaItem < hace7) return false;
      } else if (filtroFecha === "mes") {
        const hace30 = new Date(hoy);
        hace30.setDate(hoy.getDate() - 30);
        if (fechaItem < hace30) return false;
      } else if (filtroFecha === "rango") {
        if (fechaDesde && fechaItem < new Date(fechaDesde + 'T00:00:00')) return false;
        if (fechaHasta && fechaItem > new Date(fechaHasta + 'T00:00:00')) return false;
      }
    }

    return true;
  });

  const hayFiltrosActivos =
    busqueda ||
    filtroEstatus !== "todos" ||
    filtroFecha !== "todas";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Package className="w-8 h-8 text-slate-400" />
            Compras (PRs)
          </h1>
          <p className="text-slate-500 mt-1">
            {itemsFiltrados.length.toLocaleString()} items encontrados
            {seleccionados.size > 0 && ` · ${seleccionados.size} seleccionados`}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => navigate("/supervisor/compras/proveedores")}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 transition"
          >
            <Building2 className="w-4 h-4" />
            Proveedores temporales
          </button>
          <button
            onClick={() => navigate("/supervisor/compras/cotizaciones")}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:bg-brand/5 hover:text-brand transition"
          >
            <FileText className="w-4 h-4" />
            Ver cotizaciones
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Búsqueda */}
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Buscar
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por código, descripción, PR, PO o proveedor..."
                value={busqueda}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setPagina(1);
                }}
                className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
            </div>
          </div>

          {/* Estatus */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Estatus Proveedor
            </label>
            <select
              value={filtroEstatus}
              onChange={(e) => {
                setFiltroEstatus(e.target.value);
                setPagina(1);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              <option value="todos">Todos</option>
              <option value="sin_proveedor">Sin proveedor</option>
              <option value="con_proveedor">Con proveedor</option>
            </select>
          </div>
        </div>

        {/* Filtro fecha */}
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Fecha PR
            </label>
            <div className="flex gap-1">
              {[
                { v: "todas", l: "Todas" },
                { v: "hoy", l: "Hoy" },
                { v: "semana", l: "Últ. semana" },
                { v: "mes", l: "Últ. mes" },
                { v: "rango", l: "Rango" },
              ].map((op) => (
                <button
                  key={op.v}
                  onClick={() => setFiltroFecha(op.v as FiltroFecha)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg border text-xs font-semibold transition",
                    filtroFecha === op.v
                      ? "border-brand bg-brand/5 text-brand"
                      : "border-slate-200 text-slate-600 hover:border-slate-300"
                  )}
                >
                  {op.l}
                </button>
              ))}
            </div>
          </div>

          {filtroFecha === "rango" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Desde
                </label>
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Hasta
                </label>
                <input
                  type="date"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>
            </>
          )}

          {/* Filtro Org Code */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Org Code
            </label>
            <select
              value={filtroOrgCode}
              onChange={(e) => {
                setFiltroOrgCode(e.target.value);
                setPagina(1);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              <option value="todos">Todos</option>
              {Array.from(new Set(items.map(i => (i as any).org_code).filter(Boolean))).sort().map(org => (
                <option key={org as string} value={org as string}>{org as string}</option>
              ))}
            </select>
          </div>

          {hayFiltrosActivos && (
            <button
              onClick={limpiarFiltros}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 transition"
            >
              <X className="w-3.5 h-3.5" />
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Lista */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {cargando ? (
          <div className="p-12 flex items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin" />
            Cargando items...
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Package className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p>No hay items que coincidan con los filtros.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-bold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={items.length > 0 && items.every((i) => seleccionados.has(i.id))}
                      onChange={toggleTodos}
                      className="w-4 h-4 rounded border-slate-300 text-brand focus:ring-brand cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">Org Code</th>
                  <th className="px-4 py-3">PR / Item</th>
                  <th className="px-4 py-3">Descripción</th>
                  <th className="px-4 py-3 text-right">Cantidad</th>
                  <th className="px-4 py-3">Fecha PR</th>
                  <th className="px-4 py-3">Proveedor</th>
                  <th className="px-4 py-3 text-left">Proveedores Cotizados</th>
                  <th className="px-4 py-3">Estatus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {itemsFiltrados.map((item) => (
                  <tr
                    key={item.id}
                    className={cn(
                      "hover:bg-slate-50/50 cursor-pointer",
                      seleccionados.has(item.id) && "bg-brand/5"
                    )}
                    onClick={() => toggleSeleccion(item.id)}
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={seleccionados.has(item.id)}
                        onChange={() => toggleSeleccion(item.id)}
                        className="w-4 h-4 rounded border-slate-300 text-brand focus:ring-brand cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {(item as any).org_code || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-brand">
                        {item.pr?.req_no}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <Hash className="w-3 h-3" />
                        {item.item_code}
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate" title={item.descripcion}>
                      {item.descripcion}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {item.cantidad} {item.uom}
                    </td>
                    <td className="px-4 py-3">
                      {item.req_date ? (
                        <span className="text-xs text-slate-600">
                          {formatFecha(item.req_date)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {item.proveedor ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-100 text-green-700 text-xs font-semibold">
                          {item.proveedor.vendor_name}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic text-xs">Sin asignar</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {(item as any).rfqs && (item as any).rfqs.length > 0 ? (
                        <div className="space-y-1">
                          {(item as any).rfqs.map((nombre: string, idx: number) => (
                            <div key={idx} className="truncate max-w-[150px]" title={nombre}>
                              • {nombre}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        "inline-block px-2 py-1 rounded-full text-[10px] font-bold uppercase",
                        item.req_status === "APPROVED" ? "bg-blue-100 text-blue-700" :
                        item.req_status === "IN PROCESS" ? "bg-amber-100 text-amber-700" :
                        "bg-slate-100 text-slate-600"
                      )}>
                        {item.req_status || "—"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Paginación */}
        {!cargando && total > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 text-sm bg-slate-50">
            <div className="text-slate-500 text-xs">
              Mostrando {((pagina - 1) * POR_PAGINA) + 1} - {Math.min(pagina * POR_PAGINA, total)} de {total.toLocaleString()}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                disabled={pagina === 1}
                className="p-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-medium">
                Página {pagina} de {totalPaginas}
              </span>
              <button
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                disabled={pagina >= totalPaginas}
                className="p-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Barra flotante de selección */}
      {seleccionados.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40">
          <div className="bg-slate-900 text-white rounded-2xl shadow-2xl px-6 py-3 flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-sm font-bold">
                {seleccionados.size}
              </div>
              <span className="text-sm">
                {seleccionados.size === 1 ? "item seleccionado" : "items seleccionados"}
              </span>
            </div>
            <div className="w-px h-6 bg-slate-700" />
            <button
              onClick={() => setModalAsignar(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark transition font-semibold text-sm"
            >
              <Users className="w-4 h-4" />
              Asignar proveedor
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

      {/* Modal Asignar */}
      {modalAsignar && (
        <ModalAsignarProveedor
          itemsSeleccionados={Array.from(seleccionados).map(id => { const enPagina = items.find(i => i.id === id); return enPagina ? enPagina : ({ id } as any); })}
          onClose={() => setModalAsignar(false)}
          onGuardado={() => {
            setModalAsignar(false);
            setSeleccionados(new Set());
            cargar();
          }}
        />
      )}
    </div>
  );
}

function formatFecha(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}