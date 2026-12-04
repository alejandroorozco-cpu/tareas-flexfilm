import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as XLSX from "xlsx";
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
  X,
  Users,
  Building2,
  FileText,
  ArrowUpDown,
  CheckCircle2,
  AlertCircle,
  Filter,
  FileSpreadsheet,
  RefreshCw,
} from "lucide-react";
import type { PRItem } from "@/types/compras";
import { cn } from "@/lib/utils";
import { ModalAsignarProveedor } from "./ModalAsignarProveedor";

const POR_PAGINA = 50;

type FiltroFecha = "todas" | "hoy" | "semana" | "mes" | "rango";
type SortKey = "org_code" | "pr_item" | "descripcion" | "cantidad" | "req_date" | "proveedor" | "estatus" | null;

export function PaginaCompras() {
  const [tabActiva, setTabActiva] = useState<"pendientes" | "asignados" | "todos">("pendientes");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { usuario } = useAuthStore();
  const [pagina, setPagina] = useState(1);
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstatus, setFiltroEstatus] = useState("todos");

  const [filtroFecha, setFiltroFecha] = useState<FiltroFecha>("todas");
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");
  const [filtroOrgCode, setFiltroOrgCode] = useState("todos");

  // 🔥 NUEVO: Filtro para mostrar solo los que tienen stock físico
  const [soloConStock, setSoloConStock] = useState(false);

  // --- ESTADOS PARA ORDENAMIENTO ---
  const [sortKey, setSortKey] = useState<SortKey>(null);
  const [sortAsc, setSortAsc] = useState(true);

// Evidencia de verificación seleccionada para ver foto y comentarios
const [verifSeleccionada, setVerifSeleccionada] = useState<any | null>(null);

// Selección
  const [seleccionados, setSeleccionados] = useState<Set<number>>(new Set());
  const [modalAsignar, setModalAsignar] = useState(false);

  const { data: items = [], isLoading: cargando, isFetching } = useQuery({
    queryKey: ["compras_prs_erp", usuario?.uid, usuario?.rol, usuario?.email],
    enabled: !!usuario,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pr_items")
        .select(`
          *,
          proveedor:proveedores(id, vendor_name, email_address, vendor_type),
          pr:prs(id, req_no, estatus)
        `)
        .limit(1000);

      if (error) throw error;

      let dataFiltrada = (data || []).filter((item) => {
        const estatus = (item.req_status || "").toString().trim().toLowerCase();
        return estatus === "approved";
      });

      if (usuario?.rol === "comprador" && usuario?.email) {
        const { data: aliasData } = await supabase
          .from("buyer_aliases")
          .select("alias_erp")
          .ilike("email", usuario.email.trim())
          .maybeSingle();

        if (aliasData?.alias_erp) {
          const aliasBuscado = aliasData.alias_erp.toLowerCase().trim();
          dataFiltrada = dataFiltrada.filter((item) =>
            item.assign_buyer_name?.toLowerCase().trim().includes(aliasBuscado)
          );
        } else {
          dataFiltrada = [];
        }
      }

      const itemIds = dataFiltrada.map((item) => item.id);
      const codes = Array.from(new Set(dataFiltrada.map((item) => item.item_code?.trim()).filter(Boolean)));

      const [verifRes, stockRes, rfqsRes] = await Promise.all([
        itemIds.length > 0
          ? supabase.from("verificaciones_stock").select("*").in("pr_item_id", itemIds).eq("estatus", "verificado")
          : Promise.resolve({ data: [] }),
        codes.length > 0
          ? supabase.from("stock_almacen").select("code, quantity, locator, description").in("code", codes)
          : Promise.resolve({ data: [] }),
        itemIds.length > 0
          ? supabase.from("asignaciones_rfq").select("rfq_no, pr_item_id, proveedor_id, proveedor_temp_id, estado").in("pr_item_id", itemIds)
          : Promise.resolve({ data: [] }),
      ]);

      const verifMap: Record<number, any> = {};
      (verifRes.data || []).forEach((v: any) => { verifMap[v.pr_item_id] = v; });

      const stockMap: Record<string, any> = {};
      (stockRes.data || []).forEach((s: any) => { stockMap[s.code.trim().toUpperCase()] = s; });

      const rfqsData = rfqsRes.data || [];
      const provIds = Array.from(new Set(rfqsData.map((r: any) => r.proveedor_id).filter(Boolean)));
      const tempIds = Array.from(new Set(rfqsData.map((r: any) => r.proveedor_temp_id).filter(Boolean)));

      const [provsRes, tempsRes] = await Promise.all([
        provIds.length > 0 ? supabase.from("proveedores").select("id, vendor_name").in("id", provIds) : Promise.resolve({ data: [] }),
        tempIds.length > 0 ? supabase.from("proveedores_temporales").select("id, vendor_name").in("id", tempIds) : Promise.resolve({ data: [] }),
      ]);

      const provMap: Record<number, string> = {};
      (provsRes.data || []).forEach((p: any) => { provMap[p.id] = p.vendor_name; });

      const tempMap: Record<number, string> = {};
      (tempsRes.data || []).forEach((t: any) => { tempMap[t.id] = t.vendor_name; });

      const rfqsPorItem: Record<number, string[]> = {};
      const asignadosPorItem: Record<number, boolean> = {};

      rfqsData.forEach((r: any) => {
        if (!rfqsPorItem[r.pr_item_id]) rfqsPorItem[r.pr_item_id] = [];
        const nombre =
          (r.proveedor_id ? provMap[r.proveedor_id] : null) ||
          (r.proveedor_temp_id ? tempMap[r.proveedor_temp_id] : null) ||
          "Proveedor desconocido";
        asignadosPorItem[r.pr_item_id] = true;
        if (!rfqsPorItem[r.pr_item_id].includes(nombre)) {
          rfqsPorItem[r.pr_item_id].push(nombre);
        }
      });

      return dataFiltrada.map((item) => ({
        ...item,
        verificacion_stock: verifMap[item.id] || null,
        stock_almacen: stockMap[item.item_code?.trim().toUpperCase() || ""] || null,
        rfqs: rfqsPorItem[item.id] || [],
        tieneAsignacion:
          !!asignadosPorItem[item.id] ||
          (!!item.vendor_name && item.vendor_name !== "EMPTY" && item.vendor_name !== "N/A"),
      })) as PRItem[];
    },
  });

  const cargar = () => queryClient.invalidateQueries({ queryKey: ["compras_prs_erp"] });

  function toggleSeleccion(id: number) {
    const nuevo = new Set(seleccionados);
    if (nuevo.has(id)) nuevo.delete(id);
    else nuevo.add(id);
    setSeleccionados(nuevo);
  }

  function toggleTodos() {
    const todosEnPagina = itemsPaginados.length > 0 && itemsPaginados.every((i) => seleccionados.has(i.id));
    const nuevo = new Set(seleccionados);
    if (todosEnPagina) {
      itemsPaginados.forEach((i) => nuevo.delete(i.id));
    } else {
      itemsPaginados.forEach((i) => nuevo.add(i.id));
    }
    setSeleccionados(nuevo);
  }

  function limpiarFiltros() {
    setBusqueda("");
    setFiltroEstatus("todos");
    setPagina(1);
  }

  // --- FUNCIÓN PARA ORDENAR ---
  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  // --- LÓGICA DE FILTRADO Y ORDENAMIENTO ---
  let itemsFiltrados = items.filter(item => {
    
    // Filtro por pestaña (Pendientes / Asignados / Todos)
    if (tabActiva === "pendientes" && (item as any).tieneAsignacion) return false;
    if (tabActiva === "asignados") {
      const tieneAsignacion = (item as any).tieneAsignacion;
      const yaTieneProveedorOficial = item.vendor_name && item.vendor_name !== "EMPTY" && item.vendor_name !== "N/A";
      if (!tieneAsignacion || yaTieneProveedorOficial) return false;
    }

    // 🔥 NUEVO: Filtro de "Solo con Stock"
    if (soloConStock) {
      const stockFisico = (item as any).stock_almacen?.quantity;
      // Si no hay stock o es 0, lo ocultamos
      if (!stockFisico || Number(stockFisico) <= 0) return false;
    }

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

    if (filtroOrgCode !== "todos" && (item as any).org_code !== filtroOrgCode) return false;
    if (filtroFecha !== "todas") {
      if (!item.req_date) return false;
      const fechaItem = new Date(item.req_date + "T00:00:00");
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
        if (fechaDesde && fechaItem < new Date(fechaDesde + "T00:00:00")) return false;
        if (fechaHasta && fechaItem > new Date(fechaHasta + "T00:00:00")) return false;
      }
    }

    return true;
  });

  // Aplicar ordenamiento
  if (sortKey) {
    itemsFiltrados.sort((a, b) => {
      let valA: any = "";
      let valB: any = "";

      if (sortKey === "org_code") {
        valA = (a as any).org_code || "";
        valB = (b as any).org_code || "";
      } else if (sortKey === "pr_item") {
        valA = `${a.pr?.req_no || ""} ${a.item_code || ""}`;
        valB = `${b.pr?.req_no || ""} ${b.item_code || ""}`;
      } else if (sortKey === "descripcion") {
        valA = a.descripcion || "";
        valB = b.descripcion || "";
      } else if (sortKey === "cantidad") {
        valA = Number(a.cantidad) || 0;
        valB = Number(b.cantidad) || 0;
      } else if (sortKey === "req_date") {
        valA = a.req_date ? new Date(a.req_date).getTime() : 0;
        valB = b.req_date ? new Date(b.req_date).getTime() : 0;
      } else if (sortKey === "proveedor") {
        valA = a.proveedor?.vendor_name || "";
        valB = b.proveedor?.vendor_name || "";
      } else if (sortKey === "estatus") {
        valA = a.req_status || "";
        valB = b.req_status || "";
      }

      if (typeof valA === "string" && typeof valB === "string") {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      } else {
        return sortAsc ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
      }
    });
  }

  const exportarComprasExcel = () => {
    if (itemsFiltrados.length === 0) {
      toast.warning("No hay items para exportar con los filtros actuales.");
      return;
    }
    const filas = itemsFiltrados.map((item: any) => ({
      "Org Code": item.org_code || "",
      "PR": item.pr?.req_no || "",
      "Código Item": item.item_code || "",
      "Descripción": item.descripcion || "",
      "Solicitante": item.requestor || "",
      "Cantidad": item.cantidad ?? 0,
      "UOM": item.uom || "",
      "Fecha PR": item.req_date ? formatFecha(item.req_date) : "",
      "Proveedor Asignado": item.proveedor?.vendor_name || "Sin asignar",
      "Proveedores Cotizados": (item.rfqs || []).join(", "),
      "Stock Almacén": item.stock_almacen?.quantity ?? 0,
      "Ubicación": item.stock_almacen?.locator || "",
      "Estatus": item.req_status || "",
    }));

    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Compras_PRs");
    XLSX.writeFile(wb, `Compras_PRs_${tabActiva}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success(`Exportados ${filas.length} items a Excel.`);
  };

  const totalFiltrado = itemsFiltrados.length;
  const totalPaginas = Math.max(1, Math.ceil(totalFiltrado / POR_PAGINA));
  const itemsPaginados = itemsFiltrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const hayFiltrosActivos = busqueda || filtroEstatus !== "todos" || filtroFecha !== "todas" || filtroOrgCode !== "todos";

  // Renderizador de encabezados con flechas
  const SortableTh = ({ label, column }: { label: string, column: SortKey }) => (
    <th className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition" onClick={() => handleSort(column)}>
      <div className="flex items-center gap-1">
        {label}
        <ArrowUpDown className={cn("w-3 h-3", sortKey === column ? "text-brand" : "text-slate-400")} />
      </div>
    </th>
  );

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
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportarComprasExcel}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Exportar Excel
          </button>
          <button
            onClick={() => cargar()}
            title="Actualizar lista"
            className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
          >
            <RefreshCw className={cn("w-4 h-4", (cargando || isFetching) && "animate-spin")} />
          </button>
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
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Buscar</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por código, descripción, PR, PO o proveedor..."
                value={busqueda}
                onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }}
                className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
            </div>
          </div>
          
          {/* Pestañas */}
          <div className="md:col-span-1 flex items-end">
            <div className="flex bg-slate-100 p-1 rounded-lg w-full">
              <button
                onClick={() => { setTabActiva("pendientes"); setPagina(1); }}
                className={`flex-1 py-1.5 text-sm font-semibold rounded-md transition-colors ${tabActiva === "pendientes" ? "bg-white shadow-sm text-brand" : "text-slate-500 hover:text-slate-700"}`}
              >
                Pendientes ({items.filter(i => !(i as any).tieneAsignacion).length})
              </button>
              <button
                onClick={() => { setTabActiva("asignados"); setPagina(1); }}
                className={`flex-1 py-1.5 text-sm font-semibold rounded-md transition-colors ${tabActiva === "asignados" ? "bg-white shadow-sm text-green-600" : "text-slate-500 hover:text-slate-700"}`}
              >
                Asignados ({items.filter(i => (i as any).tieneAsignacion && !(i.vendor_name && i.vendor_name !== "EMPTY" && i.vendor_name !== "N/A")).length})
              </button>
              <button
                onClick={() => { setTabActiva("todos"); setPagina(1); }}
                className={`flex-1 py-1.5 text-sm font-semibold rounded-md transition-colors ${tabActiva === "todos" ? "bg-white shadow-sm text-slate-800" : "text-slate-500 hover:text-slate-700"}`}
              >
                Todos
              </button>
            </div>
          </div>

          {/* 🔥 NUEVO BOTÓN DE FILTRO DE STOCK */}
          <div className="md:col-span-1 flex items-end">
            <button
              onClick={() => { setSoloConStock(!soloConStock); setPagina(1); }}
              className={cn(
                "flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg border font-semibold text-sm transition-colors",
                soloConStock 
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700" 
                  : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
              )}
            >
              <Filter className={cn("w-4 h-4", soloConStock ? "text-emerald-600" : "text-slate-400")} />
              {soloConStock ? "Mostrando Solo Stock" : "Filtrar por Stock"}
            </button>
          </div>
        </div>
      </div>

      {/* Lista */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {cargando ? (
          <div className="p-12 flex items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin" /> Cargando items...
          </div>
        ) : itemsFiltrados.length === 0 ? (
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
                    <input type="checkbox" checked={itemsPaginados.length > 0 && itemsPaginados.every((i) => seleccionados.has(i.id))} onChange={toggleTodos} className="w-4 h-4 rounded border-slate-300 text-brand focus:ring-brand cursor-pointer" />
                  </th>
                  <SortableTh label="Org Code" column="org_code" />
                  <SortableTh label="PR / Item" column="pr_item" />
                  <SortableTh label="Descripción" column="descripcion" />
                  <th className="px-4 py-3 text-xs uppercase tracking-wide">Solicitante</th>
                  <SortableTh label="Cantidad" column="cantidad" />
                  <SortableTh label="Fecha PR" column="req_date" />
                  <SortableTh label="Proveedor" column="proveedor" />
                  <SortableTh label="Proveedores Cotizados" column={null} />
                  <th className="px-4 py-3 text-xs uppercase tracking-wide">Stock Almacén</th>
                  <SortableTh label="Estatus" column="estatus" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {itemsPaginados.map((item) => (
                  <tr key={item.id} className={cn("hover:bg-slate-50/50 cursor-pointer", seleccionados.has(item.id) && "bg-brand/5")} onClick={() => toggleSeleccion(item.id)}>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={seleccionados.has(item.id)} onChange={() => toggleSeleccion(item.id)} className="w-4 h-4 rounded border-slate-300 text-brand focus:ring-brand cursor-pointer" />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{(item as any).org_code || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-brand">{item.pr?.req_no}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5"><Hash className="w-3 h-3" />{item.item_code}</div>
                    </td>
                    <td className="px-4 py-3 min-w-[200px] max-w-sm whitespace-normal break-words">
                      {item.descripcion}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {(item as any).requestor || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{item.cantidad} {item.uom}</td>
                    <td className="px-4 py-3">
                      {item.req_date ? <span className="text-xs text-slate-600">{formatFecha(item.req_date)}</span> : <span className="text-xs text-slate-400">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      {item.proveedor ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-100 text-green-700 text-xs font-semibold">{item.proveedor.vendor_name}</span>
                      ) : (
                        <span className="text-slate-400 italic text-xs">Sin asignar</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {(item as any).rfqs && (item as any).rfqs.length > 0 ? (
                        <div className="space-y-1">
                          {(item as any).rfqs.map((nombre: string, idx: number) => (
                            <div key={idx} className="whitespace-normal break-words" title={nombre}>• {nombre}</div>
                          ))}
                        </div>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {(item as any).verificacion_stock ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setVerifSeleccionada({
                              item,
                              verif: (item as any).verificacion_stock,
                            });
                          }}
                          className="flex flex-col items-start gap-0.5 hover:opacity-80 text-left"
                          title="Ver foto y comentarios de verificación"
                        >
                          <span className="inline-flex items-center gap-1 font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verificado ({(item as any).verificacion_stock.cantidad_fisica})
                          </span>
                          <span className="text-[10px] text-slate-500 underline">Ver foto y comentarios</span>
                        </button>                  ) : (item as any).stock_almacen && Number((item as any).stock_almacen.quantity) > 0 ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {(item as any).stock_almacen.quantity} {item.uom}
                          </span>
                          <span className="text-[10px] text-slate-500">Loc: {(item as any).stock_almacen.locator}</span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400 italic">
                          <AlertCircle className="w-3.5 h-3.5" /> Sin stock
                        </span>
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

        {!cargando && totalFiltrado > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 text-sm bg-slate-50">
            <div className="text-slate-500 text-xs">Mostrando {((pagina - 1) * POR_PAGINA) + 1} - {Math.min(pagina * POR_PAGINA, totalFiltrado)} de {totalFiltrado.toLocaleString()}</div>
            <div className="flex items-center gap-2">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={pagina === 1} className="p-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed"><ChevronLeft className="w-4 h-4" /></button>
              <span className="text-xs font-medium">Página {pagina} de {totalPaginas}</span>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={pagina >= totalPaginas} className="p-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </div>

      {/* Barra flotante de selección */}
      {seleccionados.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40">
          <div className="bg-slate-900 text-white rounded-2xl shadow-2xl px-6 py-3 flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-sm font-bold">{seleccionados.size}</div>
              <span className="text-sm">{seleccionados.size === 1 ? "item seleccionado" : "items seleccionados"}</span>
            </div>
            <div className="w-px h-6 bg-slate-700" />
            <button onClick={() => setModalAsignar(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark transition font-semibold text-sm">
              <Users className="w-4 h-4" /> Asignar proveedor
            </button>
            <button onClick={() => setSeleccionados(new Set())} className="p-1.5 rounded-lg hover:bg-slate-800 transition" title="Limpiar selección"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {verifSeleccionada && (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={() => setVerifSeleccionada(null)}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-700">
              <CheckCircle2 className="w-3.5 h-3.5" /> Verificado
            </span>
            <h3 className="font-bold text-base text-slate-900 mt-1">
              {verifSeleccionada.item?.pr?.req_no || "PR"} · {verifSeleccionada.item?.item_code || ""}
            </h3>
            <p className="text-xs text-slate-500 line-clamp-2">
              {verifSeleccionada.item?.descripcion || ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setVerifSeleccionada(null)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            title="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div>
            <span className="text-slate-500 block">Cantidad física verificada</span>
            <span className="font-bold text-slate-900 text-sm">
              {verifSeleccionada.verif?.cantidad_fisica ?? 0} {verifSeleccionada.item?.uom || ""}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Verificado por</span>
            <span className="font-semibold text-slate-800">
              {verifSeleccionada.verif?.verificado_por || "Almacén"}
            </span>
          </div>
        </div>

        {Array.isArray(verifSeleccionada.verif?.fotos_urls) && verifSeleccionada.verif.fotos_urls.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase text-slate-500">Evidencia fotográfica</p>
            <div className="grid grid-cols-1 gap-2">
              {verifSeleccionada.verif.fotos_urls.map((url: string, idx: number) => (
                <a
                  key={idx}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-xl overflow-hidden border border-slate-200 bg-slate-50"
                  title="Abrir imagen en pestaña nueva"
                >
                  <img
                    src={url}
                    alt={"Evidencia verificación " + (idx + 1)}
                    className="w-full max-h-72 object-contain mx-auto"
                  />
                </a>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400 italic">Sin foto registrada.</p>
        )}

        <div>
          <p className="text-xs font-bold uppercase text-slate-500 mb-1">Comentarios</p>
          <div className="text-sm text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-200 whitespace-pre-wrap">
            {verifSeleccionada.verif?.comentarios?.trim()
              ? verifSeleccionada.verif.comentarios
              : "Sin comentarios"}
          </div>
        </div>
      </div>
    </div>
  )}

  {modalAsignar && (
        <ModalAsignarProveedor
          itemsSeleccionados={Array.from(seleccionados).map(id => { const enPagina = items.find(i => i.id === id); return enPagina ? enPagina : ({ id } as any); })}
          onClose={() => setModalAsignar(false)}
          onGuardado={() => { setModalAsignar(false); setSeleccionados(new Set()); cargar(); }}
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