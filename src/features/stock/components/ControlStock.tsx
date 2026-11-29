import { toast } from "sonner";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../utils/apiClient";
import type { ItemInventario, CambioPendiente } from "../utils/typesStock";
import { useAuthStore } from "@/store/authStore";
import { supabase } from "@/lib/supabase";
import * as XLSX from "xlsx";
import { stockSupabaseService } from "../utils/stockSupabaseService";
import { inventarioService } from "../utils/inventarioService";
import { compressImageFile } from "../utils/fotoStock";
import { MiInventario } from "./MiInventario";
import { AdminAsignar } from "./AdminAsignar";
import { ReporteDiario } from "./ReporteDiario";
import { PanelHistorial } from "./PanelHistorial";
import { EscanerInteligente } from "./EscanerInteligente";
import { Cuarentena } from "./Cuarentena";
import { ModalDetalleCodigo } from "./ModalDetalleCodigo";
import { MaterialConsignacion } from "./MaterialConsignacion";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";

export function ControlStock() {
  const [activeTab, setActiveTab] = useState<"global" | "mio" | "admin" | "reporte" | "cuarentena" | "consignacion">("global");
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroOrg, setFiltroOrg] = useState<string>("todos");
  const [invData, setInvData] = useState<ItemInventario[]>([]);
  const [pendingUpdates, setPendingUpdates] = useState<Record<number, CambioPendiente>>({});
  const [sortDirs, setSortDirs] = useState<boolean[]>([true, true, true, true, true]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [historialOpen, setHistorialOpen] = useState(false);
  const [scanContext, setScanContext] = useState<"search" | "manual">("search");

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferItem, setTransferItem] = useState<ItemInventario | null>(null);
  const [transferForm, setTransferForm] = useState({ nuevaUbicacion: "", nuevaCantidad: 0 });

  const [findingOpen, setFindingOpen] = useState(false);
  const [findingForm, setFindingForm] = useState({ code: "", description: "", quantity: "1", organization: "", location: "" });
  const [buscandoDesc, setBuscandoDesc] = useState(false);

  const [photosOpen, setPhotosOpen] = useState(false);
  const [photosItem, setPhotosItem] = useState<ItemInventario | null>(null);
  const [photosEstadoNuevo, setPhotosEstadoNuevo] = useState<string>("");
  const [photosFiles, setPhotosFiles] = useState<{ id: string; name: string; data: string; mimeType: string }[]>([]);
  const [photosOrigen, setPhotosOrigen] = useState<"inspeccion" | "registro">("inspeccion");
  const photosInputRef = useRef<HTMLInputElement>(null);

  const [changesOpen, setChangesOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [detalleCodigo, setDetalleCodigo] = useState<string | null>(null);
  const [alertasSync, setAlertasSync] = useState<ItemInventario[]>([]);
  const [modoBandeja, setModoBandeja] = useState<"ninguno" | "conciliar" | "movimientos_erp">("ninguno");
  const [filtroTipoAjuste, setFiltroTipoAjuste] = useState<"todos" | "altas" | "bajas">("todos");
  const [hallazgosProtegidos, setHallazgosProtegidos] = useState<any[]>([]);
  const [transferenciasPendientesErp, setTransferenciasPendientesErp] = useState<any[]>([]);
  const [codigosEnCuarentena, setCodigosEnCuarentena] = useState<Record<string, number>>({});
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const { usuario } = useAuthStore();
  const currentUserEmail = usuario?.email || "usuario@flexfilm.com";
  const currentUserId = usuario?.uid || "uid-desconocido";
  const userRole = (usuario as { rol?: string } | null)?.rol || "usuario";
  const esAdminUnico =
    userRole === "admin" ||
    currentUserEmail.toLowerCase().includes("alejandro.orozco") ||
    (usuario?.nombre || "").toLowerCase().includes("alejandro orozco");

  const buscar = async (termOverride?: string, silencioso = false) => {
    const term = (termOverride ?? searchTerm).trim();
    if (!term) {
      setInvData([]);
      return;
    }
    setReorderMode(false);
    setModoBandeja("ninguno");
    if (!silencioso) setLoading(true);
    try {
      const results = await stockSupabaseService.search(term);
      setInvData(results);
      if (!silencioso) {
        toast.success(results.length + " resultado(s)");

        const { data: cuarentena } = await supabase
          .from("cuarentena_stock")
          .select("locator_origen")
          .eq("code", term.toUpperCase())
          .eq("estado", "CUARENTENA")
          .limit(1);

        if (cuarentena && cuarentena.length > 0) {
          toast.info(`⚠️ Este código está en cuarentena en la ubicación ${cuarentena[0].locator_origen}. Revísalo en la pestaña Cuarentena.`);
        }
      }
    } catch (e) {
      if (!silencioso) toast.error((e as Error).message);
    } finally {
      if (!silencioso) setLoading(false);
    }
  };

  // 🔥 SUSCRIPCIÓN REALTIME: mantiene todo el módulo sincronizado entre pestañas y usuarios
  useEffect(() => {
    void cargarCuarentenaActiva();
    void cargarHallazgosProtegidos();
    void cargarTransferenciasPendientesErp();
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel("stock-modulo-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "stock_almacen" }, () => {
        setRefreshTrigger(prev => prev + 1);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "tareas_inventario" }, () => {
        setRefreshTrigger(prev => prev + 1);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  // Refrescar búsqueda activa en Stock Global cuando haya cambios externos o en otras pestañas
  const cargarAlertasSync = async () => {
    try {
      const { data } = await supabase
        .from("stock_almacen")
        .select("*")
        .not("alerta_sync", "is", null)
        .neq("alerta_sync", "")
        .limit(50);
      if (data) {
        setAlertasSync(
          data.map((r: any) => ({
            rowIndex: r.id,
            code: r.code || "",
            descripcion: r.description || "",
            unidad: r.uom || "",
            cantidadERP: Number(r.quantity) || 0,
            locator: r.locator || "",
            orgCode: r.organization_code || "",
            cantidadFisica: r.cantidad === null ? null : Number(r.cantidad),
            fechaCaducidad: r.fecha_caducidad || "",
            estado: r.estado || "",
            comentariosInv: r.comentarios || "",
            modificadoPor: r.modificado_por || "",
            fechaCambio: r.fecha_cambio || "",
            ajusteAplicadoErp: Number(r.ajuste_aplicado_erp) || 0,
            estadoAjuste: r.estado_ajuste || "",
            alertaSync: r.alerta_sync || "",
          }))
        );
      }
    } catch (e) {
      console.warn("No se pudieron cargar alertas de sync:", e);
    }
  };

  useEffect(() => {
    void cargarCuarentenaActiva();
    void cargarHallazgosProtegidos();
    void cargarTransferenciasPendientesErp();
  }, []);

  useEffect(() => {
    void cargarAlertasSync();
    if (refreshTrigger > 0 && activeTab === "global" && searchTerm.trim()) {
      void buscar(searchTerm, true);
    }
  }, [refreshTrigger]);

  const registrarAjusteInventario = async (item: ItemInventario, diff: number) => { if (!esAdminUnico) return;
    if (diff === 0) return;
    if (item.estadoAjuste === "AJUSTADO_ESPERANDO_SYNC") {
      toast.info("Este ajuste ya fue registrado y está esperando el sync de mañana.");
      return;
    }
    try {
      const ahora = new Date().toISOString();
      const { error: errStock } = await supabase
        .from("stock_almacen")
        .update({
          ajuste_aplicado_erp: diff,
          estado_ajuste: "AJUSTADO_ESPERANDO_SYNC",
          fecha_ajuste_erp: ahora,
          ajustado_por: currentUserEmail,
        })
        .eq("id", item.rowIndex);
      if (errStock) throw errStock;

      await supabase.from("ajustes_inventario_log").insert([
        {
          stock_id: item.rowIndex,
          code: item.code,
          locator: item.locator,
          organization_code: item.orgCode,
          erp_al_ajustar: item.cantidadERP,
          fisico_al_ajustar: Number(item.cantidadFisica ?? item.cantidadERP),
          diferencia_ajustada: diff,
          usuario_id: currentUserId,
          usuario_email: currentUserEmail,
          estado: "ESPERANDO_SYNC",
        },
      ]);

      setInvData(prev =>
        prev.map(x =>
          x.rowIndex === item.rowIndex
            ? { ...x, ajusteAplicadoErp: diff, estadoAjuste: "AJUSTADO_ESPERANDO_SYNC", ajustadoPor: currentUserEmail }
            : x
        )
      );
      toast.success(`✅ Ajuste por inventario (${diff > 0 ? "+" + diff : diff}) registrado. Bloqueado contra doble descuento hasta mañana.`);
    } catch (e) {
      toast.error("Error al registrar ajuste: " + (e as Error).message);
    }
  };

  const cancelarAjusteInventario = async (item: ItemInventario) => {
    try {
      const { error } = await supabase
        .from("stock_almacen")
        .update({
          ajuste_aplicado_erp: 0,
          estado_ajuste: "PENDIENTE_AJUSTE",
          fecha_ajuste_erp: null,
          ajustado_por: null,
        })
        .eq("id", item.rowIndex);
      if (error) throw error;

      setInvData(prev =>
        prev.map(x =>
          x.rowIndex === item.rowIndex
            ? { ...x, ajusteAplicadoErp: 0, estadoAjuste: "PENDIENTE_AJUSTE" }
            : x
        )
      );
      toast.info("Marca de ajuste cancelada");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const cargarCuarentenaActiva = async () => {
    try {
      const { data } = await supabase
        .from("cuarentena_stock")
        .select("code, locator_origen, cantidad_fisica")
        .eq("estado", "CUARENTENA");
      const mapa: Record<string, number> = {};
      (data || []).forEach((q: any) => {
        const k = `${String(q.code || "").toUpperCase()}|${String(q.locator_origen || "").toUpperCase()}`;
        mapa[k] = (mapa[k] || 0) + (Number(q.cantidad_fisica) || 0);
      });
      setCodigosEnCuarentena(mapa);
    } catch (_) {}
  };

  const cargarTransferenciasPendientesErp = async () => {
    try {
      const { data } = await supabase
        .from("transferencias")
        .select("*")
        .eq("aplicado_erp", false)
        .order("fecha_cambio", { ascending: false })
        .limit(200);
      setTransferenciasPendientesErp(data || []);
    } catch (_) {}
  };

  const confirmarTransferenciaErp = async (id: number) => {
    if (!esAdminUnico) return;
    try {
      const { error } = await supabase
        .from("transferencias")
        .update({
          aplicado_erp: true,
          aplicado_erp_por: currentUserEmail,
          aplicado_erp_en: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
      setTransferenciasPendientesErp(prev => prev.filter(t => t.id !== id));
      toast.success("✅ Transferencia marcada como aplicada en Oracle");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const cargarHallazgosProtegidos = async () => {
    try {
      const { data } = await supabase
        .from("hallazgos_stock")
        .select("*")
        .eq("estatus", "PENDIENTE")
        .order("actualizado_en", { ascending: false })
        .limit(200);
      setHallazgosProtegidos(data || []);
    } catch (_) {}
  };

  const abrirBandejaConciliacion = async () => { if (!esAdminUnico) return;
    setModoBandeja("conciliar");
    setLoading(true);
    try {
      await Promise.all([cargarCuarentenaActiva(), cargarHallazgosProtegidos(), cargarTransferenciasPendientesErp(), cargarAlertasSync()]);
      const { data, error } = await supabase
        .from("stock_almacen")
        .select("*")
        .not("cantidad", "is", null)
        .order("fecha_ultimo_mov_erp", { ascending: false })
        .limit(1000);
      if (error) throw error;

      const pendientes = (data || [])
        .map((r: any): ItemInventario => ({
          rowIndex: r.id,
          code: r.code || "",
          descripcion: r.description || "",
          unidad: r.uom || "",
          cantidadERP: Number(r.quantity) || 0,
          locator: r.locator || "",
          orgCode: r.organization_code || "",
          cantidadFisica: r.cantidad === null ? null : Number(r.cantidad),
          fechaCaducidad: r.fecha_caducidad || "",
          estado: r.estado || "",
          comentariosInv: r.comentarios || "",
          modificadoPor: r.modificado_por || "",
          fechaCambio: r.fecha_cambio || "",
          ajusteAplicadoErp: Number(r.ajuste_aplicado_erp) || 0,
          estadoAjuste: r.estado_ajuste || "",
          alertaSync: r.alerta_sync || "",
          origenSync: r.origen_sync || "",
          ultimaVariacionErp: Number(r.ultima_variacion_erp) || 0,
          fechaUltimoMovErp: r.fecha_ultimo_mov_erp || "",
        }))
        .filter(item => {
          const dif = Number(((item.cantidadFisica ?? 0) - item.cantidadERP).toFixed(4));
          return dif !== 0 || item.estadoAjuste === "AJUSTADO_ESPERANDO_SYNC" || Boolean(item.alertaSync);
        });

      setInvData(pendientes);
      toast.info(`🎯 ${pendientes.length} ítems en bandeja de conciliación`);
    } catch (e) {
      toast.error("Error cargando bandeja: " + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const abrirMovimientosErpHoy = async () => { if (!esAdminUnico) return;
    setModoBandeja("movimientos_erp");
    setLoading(true);
    try {
      await cargarCuarentenaActiva();
      const { data, error } = await supabase
        .from("stock_almacen")
        .select("*")
        .in("origen_sync", ["NUEVO_CODIGO", "NUEVA_UBICACION", "MODIFICADO_ERP"])
        .order("fecha_ultimo_mov_erp", { ascending: false })
        .limit(300);
      if (error) throw error;

      setInvData(
        (data || []).map((r: any): ItemInventario => ({
          rowIndex: r.id,
          code: r.code || "",
          descripcion: r.description || "",
          unidad: r.uom || "",
          cantidadERP: Number(r.quantity) || 0,
          locator: r.locator || "",
          orgCode: r.organization_code || "",
          cantidadFisica: r.cantidad === null ? null : Number(r.cantidad),
          fechaCaducidad: r.fecha_caducidad || "",
          estado: r.estado || "",
          comentariosInv: r.comentarios || "",
          modificadoPor: r.modificado_por || "",
          fechaCambio: r.fecha_cambio || "",
          ajusteAplicadoErp: Number(r.ajuste_aplicado_erp) || 0,
          estadoAjuste: r.estado_ajuste || "",
          alertaSync: r.alerta_sync || "",
          origenSync: r.origen_sync || "",
          ultimaVariacionErp: Number(r.ultima_variacion_erp) || 0,
          fechaUltimoMovErp: r.fecha_ultimo_mov_erp || "",
        }))
      );
    } catch (e) {
      toast.error("Error cargando movimientos ERP: " + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const resolverHallazgoProtegido = async (id: number, nuevoEstatus: "INGRESADO_ERP" | "DESCARTADO") => { if (!esAdminUnico) return;
    try {
      const { error } = await supabase
        .from("hallazgos_stock")
        .update({
          estatus: nuevoEstatus,
          resuelto_por: currentUserEmail,
          resuelto_en: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
      setHallazgosProtegidos(prev => prev.filter(h => h.id !== id));
      toast.success(nuevoEstatus === "INGRESADO_ERP" ? "✅ Hallazgo marcado como ingresado en ERP" : "Hallazgo descartado");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const cuadrarHallazgoConCuarentena = async (h: any) => {
    if (!esAdminUnico) return;
    const codeUpper = String(h.code || "").trim().toUpperCase();
    const sobrante = Number(h.cantidad_sobrante || 0);
    if (!codeUpper || sobrante <= 0) return;

    try {
      // Buscar registros activos en cuarentena usando las columnas reales: cantidad_fisica y estado
      const { data: qRows, error: qErr } = await supabase
        .from("cuarentena_stock")
        .select("id, code, cantidad_fisica, estado")
        .ilike("code", codeUpper)
        .gt("cantidad_fisica", 0)
        .not("estado", "in", '("LIBERADO","LIBERADO_TRASPASO","DESCARTADO","CERRADO")');

      if (qErr) throw qErr;

      const registros = (qRows || []).filter((r: any) => Number(r.cantidad_fisica || 0) > 0);
      const totalCuarentena = registros.reduce((acc: number, r: any) => acc + Number(r.cantidad_fisica || 0), 0);

      if (totalCuarentena <= 0) {
        toast.error("No se encontraron piezas activas en cuarentena para este código.");
        await cargarCuarentenaActiva();
        return;
      }

      const usadoDeCuarentena = Math.min(sobrante, totalCuarentena);
      let porDescontar = usadoDeCuarentena;

      for (const reg of registros) {
        if (porDescontar <= 0) break;
        const cantActual = Number(reg.cantidad_fisica || 0);
        const descontarAqui = Math.min(cantActual, porDescontar);
        const restanteReg = Number((cantActual - descontarAqui).toFixed(4));
        porDescontar = Number((porDescontar - descontarAqui).toFixed(4));

        if (restanteReg <= 0) {
          const { error: updErr } = await supabase
            .from("cuarentena_stock")
            .update({
              cantidad_fisica: 0,
              estado: "LIBERADO_TRASPASO",
            })
            .eq("id", reg.id);
          if (updErr) throw updErr;
        } else {
          const { error: updErr } = await supabase
            .from("cuarentena_stock")
            .update({
              cantidad_fisica: restanteReg,
            })
            .eq("id", reg.id);
          if (updErr) throw updErr;
        }
      }

      const sobranteRestante = Number((sobrante - usadoDeCuarentena).toFixed(4));

      if (sobranteRestante <= 0) {
        const { error: hErr } = await supabase
          .from("hallazgos_stock")
          .update({
            estatus: "CUADRADO_CON_CUARENTENA",
            resuelto_en: new Date().toISOString(),
            resuelto_por: `${currentUserEmail} (Traspaso Cuarentena: ${usadoDeCuarentena})`,
          })
          .eq("id", h.id);
        if (hErr) throw hErr;

        setHallazgosProtegidos(prev => prev.filter(item => item.id !== h.id));
        toast.success(`🔄 Cuadrado al 100% con Cuarentena (${usadoDeCuarentena} pzas traspasadas en ERP).`);
      } else {
        const { error: hErr } = await supabase
          .from("hallazgos_stock")
          .update({
            cantidad_sobrante: sobranteRestante,
            actualizado_en: new Date().toISOString(),
          })
          .eq("id", h.id);
        if (hErr) throw hErr;

        setHallazgosProtegidos(prev =>
          prev.map(item => (item.id === h.id ? { ...item, cantidad_sobrante: sobranteRestante } : item))
        );
        toast.success(`🔄 Se tomaron ${usadoDeCuarentena} pzas de Cuarentena. Quedan +${sobranteRestante} por dar de alta en ERP.`);
      }

      await cargarCuarentenaActiva();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const limpiarAlertaSync = async (rowIndex: number) => {
    try {
      await supabase.from("stock_almacen").update({ alerta_sync: null }).eq("id", rowIndex);
      setAlertasSync(prev => prev.filter(a => a.rowIndex !== rowIndex));
      setInvData(prev => prev.map(x => (x.rowIndex === rowIndex ? { ...x, alertaSync: "" } : x)));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const loadReorder = async () => {
    setLoading(true);
    try {
      const res = await api<{ success: boolean; results?: ItemInventario[]; message?: string }>("getReorderItems", {
        userEmail: currentUserEmail,
      });
      if (res.success && res.results) {
        setInvData(res.results);
        setReorderMode(true);
      } else toast.error(res.message || "Error");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const syncStock = () => {
    toast("¿Sincronizar Stock?", {
      description: "Cruza los archivos de Drive contra el maestro.",
      action: {
        label: "Sincronizar",
        onClick: () => void syncStockConfirmado(),
      },
    });
  };

  const syncStockConfirmado = async () => {
    setSyncing(true);
    try {
      const URL_STOCK =
        "https://script.google.com/macros/s/AKfycbxQYLVdvRiDvBlPk9eS9qKtyDVaRwQzlsK1imKr60jcYDA73NlpsDb0I6-0hoffgFe0gg/exec";
      const response = await fetch(URL_STOCK, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "sincronizarTodo" }),
      });
      const text = await response.text();
      let res;
      try {
        res = JSON.parse(text);
      } catch {
        throw new Error("El servidor no devolvió JSON. Respuesta: " + text.substring(0, 100));
      }
      if (!response.ok) throw new Error("HTTP Error " + response.status);
      if (invData.length && searchTerm.trim()) await buscar(searchTerm, true);
      if (res.success) toast.success(res.message || "Sync OK");
      else toast.error(res.message || "Error en script");
      setRefreshTrigger(prev => prev + 1);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const sortInv = (col: number) => {
    const isNum = col === 4;
    const dir = sortDirs[col] ? 1 : -1;
    const copy = invData.slice();
    copy.sort((a, b) => {
      let vA: unknown, vB: unknown;
      if (col === 0) {
        vA = a.locator;
        vB = b.locator;
      } else if (col === 1) {
        vA = a.orgCode;
        vB = b.orgCode;
      } else if (col === 2) {
        vA = a.code;
        vB = b.code;
      } else if (col === 3) {
        vA = a.descripcion;
        vB = b.descripcion;
      } else {
        vA = a.cantidadERP;
        vB = b.cantidadERP;
      }
      if (vA === vB) return 0;
      return isNum ? ((vA as number) - (vB as number)) * dir : (vA as string).localeCompare(vB as string) * dir;
    });
    setInvData(copy);
    setSortDirs(prev => prev.map((v, i) => (i === col ? !v : v)));
  };

  const regInvChange = (rowIndex: number, val: string) => {
    const newQty = val === "" ? null : parseFloat(val);
    const item = invData.find(i => i.rowIndex === rowIndex);
    if (!item) return;
    setPendingUpdates(prev => {
      const copy = { ...prev };
      if (newQty === null || isNaN(newQty)) delete copy[rowIndex];
      else
        copy[rowIndex] = {
          quantity: newQty,
          code: item.code,
          desc: item.descripcion,
          locator: item.locator,
          erp: item.cantidadERP,
          organization_code: item.orgCode,
        };
      return copy;
    });
  };

  const saveInvChanges = async () => {
    const updates = Object.keys(pendingUpdates).map(k => ({
      rowIndex: parseInt(k),
      quantity: pendingUpdates[parseInt(k)].quantity,
      code: pendingUpdates[parseInt(k)].code,
      desc: pendingUpdates[parseInt(k)].desc,
      locator: pendingUpdates[parseInt(k)].locator,
      erp: pendingUpdates[parseInt(k)].erp,
      org: pendingUpdates[parseInt(k)].organization_code || "",
    }));
    setLoading(true);
    try {
      await Promise.all(
        updates.map(u =>
          inventarioService.registrarConteoUnificado({
            stock_id: u.rowIndex,
            usuario_id: currentUserId,
            usuario_email: currentUserEmail,
            item_code: u.code,
            item_descripcion: u.desc,
            locator: u.locator,
            organization_code: u.org,
            cantidad_fisica: u.quantity,
            cantidad_erp_snapshot: u.erp,
            origen: "STOCK_GLOBAL",
          })
        )
      );

      toast.success("Cambios guardados y sincronizados en todo el sistema");
      setPendingUpdates({});
      setChangesOpen(false);
      setRefreshTrigger(prev => prev + 1);
    } catch (e) {
      console.error(e);
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const regInvExpiry = async (rowIndex: number, val: string) => {
    const item = invData.find(d => d.rowIndex === rowIndex);
    if (item) setInvData(prev => prev.map(x => (x.rowIndex === rowIndex ? { ...x, fechaCaducidad: val || "" } : x)));
    try {
      await stockSupabaseService.updateCaducidad(rowIndex, val || null);
      toast.success("Caducidad guardada");
      setRefreshTrigger(prev => prev + 1);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const regInvEstado = async (rowIndex: number, val: string) => {
    const item = invData.find(d => d.rowIndex === rowIndex);
    if (!item) return;
    const prev = item.estado || "";
    if (val === prev) return;
    if (val !== "") {
      setPhotosItem(item);
      setPhotosEstadoNuevo(val);
      setPhotosFiles([]);
      setPhotosOrigen("inspeccion");
      setPhotosOpen(true);
    } else {
      try {
        await stockSupabaseService.updateEstado(rowIndex, "");
        toast.success("Estado limpiado");
        setRefreshTrigger(prev => prev + 1);
        setInvData(p => p.map(x => (x.rowIndex === rowIndex ? { ...x, estado: "" } : x)));
      } catch (e) {
        setInvData(p => p.map(x => (x.rowIndex === rowIndex ? { ...x, estado: prev } : x)));
        toast.error((e as Error).message);
      }
    }
  };

  const regInvComentario = async (rowIndex: number, val: string) => {
    if (invData.find(d => d.rowIndex === rowIndex)) {
      setInvData(prev => prev.map(x => (x.rowIndex === rowIndex ? { ...x, comentariosInv: val || "" } : x)));
    }
    try {
      await stockSupabaseService.updateComentario(rowIndex, val || "");
      toast.success("Comentario guardado");
      setRefreshTrigger(prev => prev + 1);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const openPhotos = (rowIndex: number, estadoNuevo?: string) => {
    const item = invData.find(d => d.rowIndex === rowIndex);
    if (!item) return;
    setPhotosItem(item);
    setPhotosEstadoNuevo(estadoNuevo || "");
    setPhotosFiles([]);
    setPhotosOrigen("inspeccion");
    setPhotosOpen(true);
  };

  const handlePhotosInput = async (files: FileList | null) => {
    if (!files) return;
    const newFiles: typeof photosFiles = [];
    for (const f of Array.from(files)) {
      if (photosFiles.length + newFiles.length >= 4) {
        toast.error("Máximo 4 fotos");
        break;
      }
      try {
        const { compressed } = await compressImageFile(f);
        const data = compressed.includes(",") ? compressed.split(",")[1] : compressed;
        newFiles.push({ id: Date.now() + Math.random() + "", name: f.name || "foto.jpg", data, mimeType: "image/jpeg" });
      } catch {
        /* ignore */
      }
    }
    setPhotosFiles(prev => [...prev, ...newFiles]);
  };

  const enviarFotos = async () => {
    if (!photosItem || photosFiles.length === 0) {
      toast.error("Agrega al menos una foto");
      return;
    }
    if (photosFiles.length > 4) {
      toast.error("Máximo 4 fotos");
      return;
    }
    setLoading(true);
    try {
      const payload = {
        rowIndex: photosItem.rowIndex,
        code: photosItem.code,
        locator: photosItem.locator,
        orgCode: photosItem.orgCode,
        descripcion: photosItem.descripcion,
        cantidadERP: photosItem.cantidadERP,
        cantidadFisica: photosItem.cantidadFisica,
        fechaCaducidad: photosItem.fechaCaducidad || "",
        estado: photosItem.estado || "",
        estadoNuevo: photosEstadoNuevo || "",
        comentariosInv: photosItem.comentariosInv || "",
        origen: photosOrigen,
        fotos: photosFiles.map(f => ({ name: f.name, mimeType: f.mimeType, data: f.data })),
        userEmail: currentUserEmail,
      };
      const res = await api<{ success: boolean; message?: string }>("subirFotosInventario", payload);
      if (res.success) {
        toast.success(res.message || "Fotos enviadas");
        if (photosEstadoNuevo) {
          await stockSupabaseService.updateEstado(photosItem.rowIndex, photosEstadoNuevo);
          setInvData(p => p.map(x => (x.rowIndex === photosItem!.rowIndex ? { ...x, estado: photosEstadoNuevo } : x)));
        }
        setRefreshTrigger(prev => prev + 1);
        setPhotosOpen(false);
      } else toast.error(res.message || "Error");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const openTransfer = (item: ItemInventario) => {
    setTransferItem(item);
    setTransferForm({
      nuevaUbicacion: "",
      nuevaCantidad: pendingUpdates[item.rowIndex]?.quantity ?? (item.cantidadFisica ?? item.cantidadERP),
    });
    setTransferOpen(true);
  };

  const submitTransfer = async () => {
    if (!transferItem) return;
    try {
      const cantidadActualOrigen = Number(transferItem.cantidadFisica ?? transferItem.cantidadERP) || 0;
      await inventarioService.registrarTransferenciaUnificada({
        stock_id: transferItem.rowIndex,
        usuario_id: currentUserId,
        usuario_email: currentUserEmail,
        item_code: transferItem.code,
        item_descripcion: transferItem.descripcion,
        unidad: transferItem.unidad,
        locator_origen: transferItem.locator,
        locator_destino: transferForm.nuevaUbicacion,
        organization_code: transferItem.orgCode,
        cantidad_transferir: Number(transferForm.nuevaCantidad) || 0,
        cantidad_actual_origen: cantidadActualOrigen,
        cantidad_erp: transferItem.cantidadERP,
      });

      toast.success("✅ Transferencia registrada y sincronizada");
      setTransferOpen(false);
      setRefreshTrigger(prev => prev + 1);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const buscarDescripcionCatalogo = async (codigo: string) => {
    const limpio = codigo.trim().toUpperCase();
    if (!limpio) return;
    setBuscandoDesc(true);
    try {
      const { data } = await supabase.from("catalogo_hallazgos").select("description").eq("code", limpio).maybeSingle();

      if (data && data.description) {
        setFindingForm(prev => ({ ...prev, description: data.description }));
      }

      const { data: cuarentena } = await supabase
        .from("cuarentena_stock")
        .select("locator_origen")
        .eq("code", limpio)
        .eq("estado", "CUARENTENA")
        .limit(1);

      if (cuarentena && cuarentena.length > 0) {
        toast.info(`⚠️ ¡Ojo! Este código está en cuarentena en ${cuarentena[0].locator_origen}. Ve a la pestaña Cuarentena para recuperarlo.`);
      }
    } catch (e) {
      console.warn("No se encontró en catálogo", e);
    } finally {
      setBuscandoDesc(false);
    }
  };

  const submitManualFinding = async () => {
    try {
      const codeUpper = findingForm.code.trim().toUpperCase();
      if (!codeUpper) return toast.error("Ingresa un código");

      const { data: enCuarentena } = await supabase
        .from("cuarentena_stock")
        .select("locator_origen")
        .eq("code", codeUpper)
        .eq("estado", "CUARENTENA")
        .limit(1);

      if (enCuarentena && enCuarentena.length > 0) {
        toast.error(`⛔ Este artículo está en cuarentena en ${enCuarentena[0].locator_origen}. Ve a la pestaña "Cuarentena" para recuperarlo.`);
        setFindingOpen(false);
        setFindingForm({ code: "", description: "", quantity: "1", organization: "", location: "" });
        return;
      }

      await stockSupabaseService.addHallazgoManual({
        codigo: codeUpper,
        descripcion: findingForm.description,
        cantidad: parseFloat(findingForm.quantity) || 0,
        ubicacion: findingForm.location.trim().toUpperCase(),
        organizacion: findingForm.organization.trim().toUpperCase(),
        responsable: currentUserEmail,
      });

      toast.success("✅ Hallazgo registrado");
      setRefreshTrigger(prev => prev + 1);
      setFindingOpen(false);
      setFindingForm({ code: "", description: "", quantity: "1", organization: "", location: "" });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const startScanner = (ctx: "search" | "manual") => {
    setScanContext(ctx);
    setScannerOpen(true);
  };

  useEffect(() => {
    void cargarCuarentenaActiva();
    void cargarHallazgosProtegidos();
    void cargarTransferenciasPendientesErp();
  }, []);

  useEffect(() => {
    const anyModalOpen = historialOpen || transferOpen || findingOpen || photosOpen || changesOpen || scannerOpen;
    if (anyModalOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [historialOpen, transferOpen, findingOpen, photosOpen, changesOpen, scannerOpen]);

  const invDataCorregida = useMemo(() => {
    const mejoresDatos: Record<string, { descripcion: string; erp: number }> = {};

    invData.forEach(item => {
      if (!mejoresDatos[item.code]) {
        mejoresDatos[item.code] = { descripcion: "", erp: 0 };
      }
      if (item.descripcion && item.descripcion.length > mejoresDatos[item.code].descripcion.length) {
        mejoresDatos[item.code].descripcion = item.descripcion;
      }
    });

    return invData.map(item => ({
      ...item,
      descripcion: item.descripcion || mejoresDatos[item.code].descripcion || "",
    }));
  }, [invData]);

  const orgCodesUnicos = useMemo(() => {
    const codesStock = invDataCorregida.map(i => i.orgCode).filter(Boolean);
    const codesHallazgos = modoBandeja === "conciliar"
      ? hallazgosProtegidos.map((h: any) => String(h.organization_code || "").trim()).filter(Boolean)
      : [];
    const codesTransf = modoBandeja === "conciliar"
      ? transferenciasPendientesErp.map((t: any) => String(t.organization_code || "").trim()).filter(Boolean)
      : [];
    return Array.from(new Set([...codesStock, ...codesHallazgos, ...codesTransf])).sort();
  }, [invDataCorregida, hallazgosProtegidos, transferenciasPendientesErp, modoBandeja]);

  const transferenciasFiltradas = useMemo(() => {
    if (filtroOrg === "todos") return transferenciasPendientesErp;
    return transferenciasPendientesErp.filter((t: any) => String(t.organization_code || "").trim() === filtroOrg);
  }, [transferenciasPendientesErp, filtroOrg]);

  // Mapa de compensaciones espejo: detecta si un código tiene sobrante en un pasillo y faltante en otro dentro de la misma Org
  const mapaCompensacionEspejo = useMemo(() => {
    const porCodigoOrg: Record<string, { locator: string; diff: number; rowIndex: number }[]> = {};
    invDataCorregida.forEach(item => {
      const val = pendingUpdates[item.rowIndex]?.quantity ?? item.cantidadFisica;
      if (val === null || val === undefined || String(val) === "") return;
      const dif = Number((Number(val) - item.cantidadERP).toFixed(4));
      if (dif === 0) return;
      const key = `${item.code.toUpperCase()}|${item.orgCode.toUpperCase()}`;
      if (!porCodigoOrg[key]) porCodigoOrg[key] = [];
      porCodigoOrg[key].push({ locator: item.locator, diff: dif, rowIndex: item.rowIndex });
    });

    const alertasEspejo: Record<number, string> = {};
    Object.values(porCodigoOrg).forEach(lista => {
      if (lista.length < 2) return;
      const tienePositivo = lista.some(x => x.diff > 0);
      const tieneNegativo = lista.some(x => x.diff < 0);
      if (tienePositivo && tieneNegativo) {
        lista.forEach(actual => {
          const opuestos = lista
            .filter(otro => otro.rowIndex !== actual.rowIndex && Math.sign(otro.diff) !== Math.sign(actual.diff))
            .map(otro => `${otro.locator} (${otro.diff > 0 ? "+" + otro.diff : otro.diff})`);
          if (opuestos.length > 0) {
            alertasEspejo[actual.rowIndex] = `Posible transf. con ${opuestos.join(", ")}`;
          }
        });
      }
    });
    return alertasEspejo;
  }, [invDataCorregida, pendingUpdates]);

  const cuarentenaPorCodigo = useMemo(() => {
    const mapa: Record<string, number> = {};
    Object.entries(codigosEnCuarentena).forEach(([key, qty]) => {
      const codeOnly = key.split("|")[0];
      if (codeOnly) mapa[codeOnly] = (mapa[codeOnly] || 0) + Number(qty || 0);
    });
    return mapa;
  }, [codigosEnCuarentena]);

  const hallazgosFiltrados = useMemo(() => {
    if (modoBandeja === "conciliar" && filtroTipoAjuste === "bajas") return [];
    if (filtroOrg === "todos") return hallazgosProtegidos;
    return hallazgosProtegidos.filter((h: any) => String(h.organization_code || "").trim() === filtroOrg);
  }, [hallazgosProtegidos, filtroOrg, modoBandeja, filtroTipoAjuste]);

  const itemsFiltrados = useMemo(() => {
    let base = filtroOrg === "todos" ? invDataCorregida : invDataCorregida.filter(i => i.orgCode === filtroOrg);
    if (modoBandeja === "conciliar" && filtroTipoAjuste !== "todos") {
      base = base.filter(i => {
        const val = pendingUpdates[i.rowIndex]?.quantity ?? i.cantidadFisica;
        if (val === null || val === undefined || String(val) === "") return false;
        const dif = Number(val) - i.cantidadERP;
        return filtroTipoAjuste === "altas" ? dif > 0 : dif < 0;
      });
    }
    return base;
  }, [invDataCorregida, filtroOrg, modoBandeja, filtroTipoAjuste, pendingUpdates]);

  const generarExcel = (datos: ItemInventario[], nombreArchivo: string) => {
    if (datos.length === 0) {
      toast.error("No hay datos para exportar");
      return;
    }

    const datosExportar = datos.map(item => ({
      Ubicación: item.locator,
      "Almacén (Org)": item.orgCode,
      Código: item.code,
      Descripción: item.descripcion,
      "Cant. ERP": item.cantidadERP,
      "Cant. Física": item.cantidadFisica ?? "",
      Diferencia: (item.cantidadFisica ?? 0) - item.cantidadERP,
      Caducidad: item.fechaCaducidad || "",
      Estado: item.estado || "",
      Comentarios: item.comentariosInv || "",
    }));

    const ws = XLSX.utils.json_to_sheet(datosExportar);
    ws["!cols"] = [
      { wch: 15 },
      { wch: 12 },
      { wch: 15 },
      { wch: 40 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 12 },
      { wch: 15 },
      { wch: 30 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Stock");

    const fecha = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `${nombreArchivo}_${fecha}.xlsx`);
    toast.success("Excel descargado correctamente");
  };

  const exportarPantalla = () => generarExcel(itemsFiltrados, "Stock_Filtrado");

  const exportarTodo = async () => {
    setLoading(true);
    toast.info("Descargando TODO el sistema (Stock, Historial, Hallazgos, Transferencias)...");
    try {
      const PAGE_SIZE = 1000;
      let allStock: ItemInventario[] = [];
      let from = 0;
      let hasMore = true;
      while (hasMore) {
        const items = await stockSupabaseService.getRange(from, PAGE_SIZE);
        allStock = [...allStock, ...items];
        hasMore = items.length === PAGE_SIZE;
        from += PAGE_SIZE;
      }

      const historialData = await stockSupabaseService.getHistorial();
      const transferenciasData = await stockSupabaseService.getTransferencias();
      const hallazgosData = await stockSupabaseService.getHallazgosManuales();

      if (allStock.length === 0) {
        toast.error("El inventario está vacío.");
        return;
      }

      const wb = XLSX.utils.book_new();

      const wsStock = XLSX.utils.json_to_sheet(
        allStock.map(item => ({
          Ubicación: item.locator,
          "Almacén (Org)": item.orgCode,
          Código: item.code,
          Descripción: item.descripcion,
          "Cant. ERP": item.cantidadERP,
          "Cant. Física": item.cantidadFisica ?? "",
          Diferencia: (item.cantidadFisica ?? 0) - item.cantidadERP,
          Caducidad: item.fechaCaducidad || "",
          Estado: item.estado || "",
          Comentarios: item.comentariosInv || "",
        }))
      );
      XLSX.utils.book_append_sheet(wb, wsStock, "Stock");

      if (historialData.length > 0) {
        const wsHistorial = XLSX.utils.json_to_sheet(
          historialData.map(h => ({
            Código: h.code,
            Descripción: h.description,
            UOM: h.uom,
            ERP: h.quantity_erp,
            Locator: h.locator,
            Org: h.organization_code,
            Antes: h.cantidad_anterior,
            Después: h.cantidad_nueva,
            Responsable: h.responsable,
            Fecha: new Date(h.fecha_cambio || h.created_at).toLocaleString("es-MX"),
          }))
        );
        XLSX.utils.book_append_sheet(wb, wsHistorial, "Historial");
      }

      if (hallazgosData.length > 0) {
        const wsHallazgos = XLSX.utils.json_to_sheet(
          hallazgosData.map(h => ({
            Código: h.codigo,
            Descripción: h.descripcion,
            Cantidad: h.cantidad,
            Ubicación: h.ubicacion,
            Organización: h.organizacion,
            Responsable: h.responsable,
            Fecha: new Date(h.fecha || h.created_at).toLocaleString("es-MX"),
          }))
        );
        XLSX.utils.book_append_sheet(wb, wsHallazgos, "Hallazgos");
      }

      if (transferenciasData.length > 0) {
        const wsTransferencias = XLSX.utils.json_to_sheet(
          transferenciasData.map(t => ({
            Código: t.code,
            Descripción: t.description,
            UOM: t.uom,
            Qty: t.quantity,
            "Locator Origen": t.locator,
            Org: t.organization_code,
            "Nueva Ubicación": t.ubicacion_nueva,
            Cantidad: t.cantidad,
            Responsable: t.responsable,
            Fecha: new Date(t.fecha_cambio || t.created_at).toLocaleString("es-MX"),
          }))
        );
        XLSX.utils.book_append_sheet(wb, wsTransferencias, "Transferencias");
      }

      const fecha = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `Reporte_Completo_${fecha}.xlsx`);

      toast.success("Excel completo descargado correctamente");
    } catch (e) {
      toast.error("Error al descargar: " + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const pendingCount = Object.keys(pendingUpdates).length;

  return (
    <div className="max-w-7xl mx-auto p-4 pb-24 space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-slate-800">Control de Stock</h1>
        </div>

        <div className="flex bg-slate-200 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab("global")}
            className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${
              activeTab === "global" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🌍 Stock Global
          </button>
          <button
            onClick={() => setActiveTab("mio")}
            className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${
              activeTab === "mio" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            📦 Mi Inventario
          </button>
          <button
            onClick={() => setActiveTab("reporte")}
            className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${
              activeTab === "reporte" ? "bg-white text-purple-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            📊 Reporte
          </button>
          <button
            onClick={() => setActiveTab("cuarentena")}
            className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${
              activeTab === "cuarentena" ? "bg-white text-amber-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            📦 Cuarentena
          </button>
          <button
            onClick={() => setActiveTab("consignacion")}
            className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${
              activeTab === "consignacion" ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            📋 Consignación
          </button>
          {esAdminUnico && (
            <button
              onClick={() => setActiveTab("admin")}
              className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${
                activeTab === "admin" ? "bg-white text-orange-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              ⚙️ Asignar Tareas
            </button>
          )}
        </div>
      </div>

      {activeTab === "global" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
            <div className="flex gap-2 sm:col-span-2">
              <input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") buscar();
                }}
                placeholder="Código, ubicación…"
                className={INP + " uppercase"}
              />
              <button onClick={() => buscar()} disabled={loading} className="px-4 bg-blue-600 text-white rounded-lg font-bold disabled:opacity-50">
                🔍
              </button>
            </div>

            <select
              value={filtroOrg}
              onChange={e => setFiltroOrg(e.target.value)}
              className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white outline-none focus:border-blue-500 font-bold text-slate-700"
            >
              <option value="todos">🏢 Todos los almacenes</option>
              {orgCodesUnicos.map(code => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <button onClick={() => startScanner("search")} className="px-3 py-2 bg-slate-800 text-white rounded-lg font-bold text-sm">
              📷 Escanear
            </button>

            <button onClick={loadReorder} disabled={loading} className="px-3 py-2 bg-amber-500 text-white rounded-lg font-bold text-sm disabled:opacity-50">
              ⚠️ Reorden
            </button>
            <button onClick={() => setFindingOpen(true)} className="px-3 py-2 bg-cyan-500 text-white rounded-lg font-bold text-sm">
              ➕ Hallazgo
            </button>
            <div className="flex rounded-lg overflow-hidden">
              <button
                onClick={() => { if (itemsFiltrados.length === 0) { toast.error("No hay datos en pantalla"); return; } setShareModalOpen(true); }}
                title="Exportar solo lo que está en pantalla (con filtros)"
                className="flex-1 px-2 py-2 bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition border-r border-emerald-500"
              >
                📥 Excel Pantalla
              </button>
              <button
                onClick={exportarTodo}
                disabled={loading}
                title="Exportar todo el inventario real (sin filtros)"
                className="flex-1 px-2 py-2 bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                🌍 Excel Global
              </button>
            </div>

            <button
              onClick={syncStock}
              disabled={syncing}
              title="Cruza archivos de Drive contra el maestro"
              className="px-3 py-2 bg-slate-900 text-white rounded-lg font-bold text-sm disabled:opacity-50 sm:col-span-2 lg:col-span-4"
            >
              {syncing ? "Sincronizando…" : "🔄 Sincronizar todo"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setHistorialOpen(true)}
              className="px-4 py-2 text-sm font-bold bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition shadow-md"
            >
              📋 Ver Historial Completo
            </button>

            {esAdminUnico && (
              <>
                <button
              type="button"
              onClick={() => {
                if (modoBandeja === "conciliar") {
                  setModoBandeja("ninguno");
                  setInvData([]);
                } else {
                  void abrirBandejaConciliacion();
                }
              }}
              className={`px-4 py-2 rounded-lg font-bold text-sm transition shadow-md ${
                modoBandeja === "conciliar"
                  ? "bg-amber-600 text-white ring-2 ring-amber-300"
                  : "bg-amber-100 text-amber-900 border border-amber-400 hover:bg-amber-200"
              }`}
            >
              🎯 Bandeja Conciliación {(hallazgosProtegidos.length + transferenciasPendientesErp.length) > 0 ? `(${hallazgosProtegidos.length} sobr. / ${transferenciasPendientesErp.length} transf.)` : ""}
            </button>

            <button
              type="button"
              onClick={() => {
                if (modoBandeja === "movimientos_erp") {
                  setModoBandeja("ninguno");
                  setInvData([]);
                } else {
                  void abrirMovimientosErpHoy();
                }
              }}
              className={`px-4 py-2 rounded-lg font-bold text-sm transition shadow-md ${
                modoBandeja === "movimientos_erp"
                  ? "bg-sky-700 text-white ring-2 ring-sky-300"
                  : "bg-sky-100 text-sky-900 border border-sky-400 hover:bg-sky-200"
              }`}
            >
              🆕 Movimientos ERP
            </button>
              </>
            )}
          </div>

          {esAdminUnico && alertasSync.length > 0 && (
            <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-900 text-sm">
                  🔔 Alertas de Conciliación con Oracle ({alertasSync.length} movimientos detectados en el último sync)
                </span>
                <button
                  onClick={async () => {
                    const ids = alertasSync.map(a => a.rowIndex);
                    await supabase.from("stock_almacen").update({ alerta_sync: null }).in("id", ids);
                    setAlertasSync([]);
                    toast.success("Alertas marcadas como revisadas");
                  }}
                  className="text-xs px-2.5 py-1 bg-amber-600 text-white rounded-lg font-bold hover:bg-amber-700"
                >
                  Marcar todas vistas
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto divide-y divide-amber-200 text-xs">
                {alertasSync.map(a => (
                  <div key={a.rowIndex} className="py-1.5 flex items-center justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm(a.code);
                          void buscar(a.code);
                        }}
                        className="font-mono font-bold text-blue-700 hover:underline mr-2"
                      >
                        {a.code}
                      </button>
                      <span className="bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded mr-2">{a.locator}</span>
                      <span className="text-amber-900">{a.alertaSync}</span>
                    </div>
                    <button
                      onClick={() => limpiarAlertaSync(a.rowIndex)}
                      className="text-amber-700 hover:text-amber-950 font-bold px-2"
                      title="Descartar alerta"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {esAdminUnico && modoBandeja === "conciliar" && (
            <div className="bg-slate-900 text-white rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase text-amber-400 mr-1">Pantalla ERP:</span>
                <button
                  type="button"
                  onClick={() => setFiltroTipoAjuste("todos")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    filtroTipoAjuste === "todos" ? "bg-white text-slate-900" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  📋 Todos
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroTipoAjuste("altas")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    filtroTipoAjuste === "altas" ? "bg-emerald-500 text-white" : "bg-slate-800 text-emerald-300 hover:bg-slate-700"
                  }`}
                >
                  📈 Solo Altas / Sobrantes (+)
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroTipoAjuste("bajas")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    filtroTipoAjuste === "bajas" ? "bg-rose-500 text-white" : "bg-slate-800 text-rose-300 hover:bg-slate-700"
                  }`}
                >
                  📉 Solo Bajas / Faltantes (-)
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Almacén:</span>
                <select
                  value={filtroOrg}
                  onChange={e => setFiltroOrg(e.target.value)}
                  className="bg-slate-800 text-white border border-slate-600 rounded-lg px-2.5 py-1.5 font-bold outline-none focus:border-amber-400"
                >
                  <option value="todos">Todos ({orgCodesUnicos.length})</option>
                  {orgCodesUnicos.map(code => (
                    <option key={code} value={code}>{code}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {esAdminUnico && modoBandeja === "conciliar" && transferenciasFiltradas.length > 0 && (
            <div className="bg-indigo-50 border-2 border-indigo-300 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-indigo-950 text-sm">
                  🔀 Transferencias entre Ubicaciones Pendientes de Capturar en Oracle ({transferenciasFiltradas.length}) — Hazlas antes de ajustar
                </span>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-indigo-200 text-xs">
                {transferenciasFiltradas.map((t: any) => (
                  <div key={t.id} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(t.code);
                          toast.success(`📋 Código ${t.code} copiado`);
                        }}
                        title="Clic para copiar código"
                        className="font-mono font-bold text-indigo-900 hover:underline cursor-pointer"
                      >
                        {t.code} 📋
                      </button>
                      <span className="text-slate-600 font-semibold">{t.organization_code}</span>
                      <span className="bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded font-mono">{t.locator}</span>
                      <span className="font-bold text-indigo-700">→</span>
                      <span className="bg-indigo-700 text-white text-[10px] px-1.5 py-0.5 rounded font-mono">{t.ubicacion_nueva}</span>
                      <span className="bg-indigo-100 text-indigo-900 font-bold px-2 py-0.5 rounded">
                        Cant: {t.cantidad}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        por {t.responsable ? String(t.responsable).split("@")[0] : "operador"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => confirmarTransferenciaErp(t.id)}
                      className="px-2.5 py-1 bg-indigo-600 text-white rounded font-bold hover:bg-indigo-700 text-[11px] shrink-0"
                    >
                      ✅ Ya transferí en ERP
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {esAdminUnico && modoBandeja === "conciliar" && hallazgosFiltrados.length > 0 && (
            <div className="bg-purple-50 border-2 border-purple-300 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-purple-950 text-sm">
                  📦 Sobrantes y Hallazgos Protegidos ({hallazgosFiltrados.length}) — Respaldados aunque ERP llegue a 0
                </span>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-purple-200 text-xs">
                {hallazgosFiltrados.map((h: any) => (
                  <div key={h.id} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                                            <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(h.code);
                          toast.success(`📋 Código ${h.code} copiado`);
                        }}
                        title="Clic para copiar código"
                        className="font-mono font-bold text-purple-900 hover:underline cursor-pointer"
                      >
                        {h.code} 📋
                      </button>
                      <span className="bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded">{h.locator}</span>
                      <span className="text-slate-600">{h.organization_code}</span>
                      <span className="bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded">
                        Sobrante: +{h.cantidad_sobrante} {h.uom || ""}
                      </span>
                      <span className="text-[10px] text-purple-700 font-semibold">
                        ({h.origen === "BORRADO_ERP_CON_SOBRANTE" ? "⚠️ ERP bajó a 0 y se borró del reporte" : "Sobrante en conteo"})
                      </span>
                    </div>
                    {esAdminUnico && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => resolverHallazgoProtegido(h.id, "INGRESADO_ERP")}
                          className="px-2 py-1 bg-emerald-600 text-white rounded font-bold hover:bg-emerald-700 text-[11px]"
                        >
                          ✅ Ya ingresé en ERP
                        </button>
                        <button
                          type="button"
                          onClick={() => resolverHallazgoProtegido(h.id, "DESCARTADO")}
                          className="px-2 py-1 bg-slate-200 text-slate-700 rounded font-bold hover:bg-slate-300 text-[11px]"
                        >
                          Descartar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            
              {hallazgosFiltrados.some((h: any) => cuarentenaPorCodigo[String(h.code || "").toUpperCase()] > 0) && (
                <div className="bg-rose-50 border border-rose-300 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold">⚠️ Revisar en Cuarentena antes de ajustar:</span>
                    {hallazgosFiltrados
                      .filter((h: any) => cuarentenaPorCodigo[String(h.code || "").toUpperCase()] > 0)
                      .map((h: any) => (
                        <span key={`q-${h.id}`} className="bg-rose-200/80 text-rose-950 font-mono font-bold px-1.5 py-0.5 rounded text-[11px]">
                          {h.code} ({cuarentenaPorCodigo[String(h.code || "").toUpperCase()]})
                        </span>
                      ))}
                  </div>
                  <span className="text-[11px] text-rose-800 font-medium">
                    Verifica si el sobrante físico corresponde a material retenido en cuarentena.
                  </span>
                </div>
              )}
            </div>
          )}

          {reorderMode && (
            <div className="bg-amber-100 border-2 border-amber-400 rounded-lg p-3 flex justify-between items-center">
              <span className="font-bold text-amber-900">⚠️ VISTA: PUNTO DE REORDEN</span>
              <button onClick={() => setReorderMode(false)} className="text-amber-700 font-bold">
                ✕
              </button>
            </div>
          )}
          {itemsFiltrados.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-slate-400 text-sm">
              {loading ? "Cargando…" : "🔍 Usa el buscador o escanea un código"}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-[1180px] w-full text-xs">
                  <thead className="bg-slate-800 text-white">
                    <tr>
                      <th onClick={() => sortInv(0)} className="p-2 text-left cursor-pointer hover:bg-slate-700">
                        Ubicación ⇅
                      </th>
                      <th onClick={() => sortInv(1)} className="p-2 text-left cursor-pointer hover:bg-slate-700">
                        Org ⇅
                      </th>
                      <th onClick={() => sortInv(2)} className="p-2 text-left cursor-pointer hover:bg-slate-700">
                        Código ⇅
                      </th>
                      <th onClick={() => sortInv(3)} className="p-2 text-left cursor-pointer hover:bg-slate-700">
                        Descripción ⇅
                      </th>
                      <th onClick={() => sortInv(4)} className="p-2 text-left cursor-pointer hover:bg-slate-700">
                        ERP ⇅
                      </th>
                      <th className="p-2 text-left min-w-[90px]">Físico</th>
                      <th className="p-2 text-left">Dif</th>
                      <th className="p-2 text-left min-w-[120px]">Modificado por</th>
                      <th className="p-2 text-left min-w-[115px]">Fecha / Hora</th>
                      <th className="p-2 text-left">Acción</th>
                      <th className="p-2 text-left min-w-[150px]">Caducidad</th>
                      <th className="p-2 text-left min-w-[135px]">Estado</th>
                      <th className="p-2 text-left min-w-[170px]">Comentarios</th>
                      <th className="p-2 text-left">Fotos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemsFiltrados.map(item => {
                      const pending = pendingUpdates[item.rowIndex]?.quantity ?? (item.cantidadFisica ?? "");
                      const sinValor = pending === null || pending === undefined || String(pending) === "";
                      const diff = sinValor ? 0 : Number(pending) - item.cantidadERP;
                      return (
                        <tr key={item.rowIndex} className="border-b border-slate-100 hover:bg-blue-50">
                          <td className="p-2">
                            <span className="bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded">{item.locator}</span>
                          </td>
                          <td className="p-2 text-slate-500 text-[10px]">{item.orgCode}</td>
                          <td className="p-2 font-bold text-blue-600"><button type="button" onClick={() => setDetalleCodigo(item.code)} title="Ver ubicaciones, responsables e historial" className="hover:underline hover:text-blue-800 cursor-pointer text-left">{item.code}</button></td>
                          <td className="p-2 text-[11px]">{item.descripcion}</td>
                          <td className="p-2">{item.cantidadERP}</td>
                          <td className="p-2">
                            <input
                              key={`qty-${item.rowIndex}-${item.cantidadFisica ?? "empty"}-${item.fechaCambio ?? ""}`}
                              type="number"
                              defaultValue={String(pending ?? "")}
                              onBlur={e => regInvChange(item.rowIndex, e.target.value)}
                              className="w-20 border border-blue-400 rounded px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="p-2">
                            <div className="flex flex-col items-start gap-1">
                              {sinValor ? (
                                <span className="text-slate-300 text-xs">—</span>
                              ) : diff === 0 ? (
                                <span className="text-slate-400 text-xs font-semibold">0 ✓</span>
                              ) : diff > 0 ? (
                                <span className="bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded text-xs">+{diff}</span>
                              ) : (
                                <span className="bg-red-100 text-red-800 font-bold px-2 py-0.5 rounded text-xs">{diff}</span>
                              )}

                              {!sinValor && item.estadoAjuste === "AJUSTADO_ESPERANDO_SYNC" && (
                                <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-800 border border-blue-300 text-[10px] font-bold px-1.5 py-0.5 rounded">
                                  ⏳ Ajustado ({(item.ajusteAplicadoErp ?? 0) > 0 ? `+${item.ajusteAplicadoErp}` : item.ajusteAplicadoErp})
                                  {esAdminUnico && (
                                    <button
                                      type="button"
                                      onClick={() => cancelarAjusteInventario(item)}
                                      title="Cancelar marca de ajuste"
                                      className="text-blue-600 hover:text-red-600 ml-0.5"
                                    >
                                      ✕
                                    </button>
                                  )}
                                </span>
                              )}

                              {!sinValor && diff !== 0 && item.estadoAjuste !== "AJUSTADO_ESPERANDO_SYNC" && esAdminUnico && (
                                <button
                                  type="button"
                                  onClick={() => registrarAjusteInventario(item, diff)}
                                  title="Marcar que ya aplicaste este ajuste por inventario en Oracle"
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white hover:bg-indigo-700 transition whitespace-nowrap"
                                >
                                  🔧 Ajuste x Inv
                                </button>
                              )}

                              {esAdminUnico && mapaCompensacionEspejo[item.rowIndex] && (
                                <span
                                  className="bg-orange-100 text-orange-900 border border-orange-400 text-[10px] font-bold px-1.5 py-0.5 rounded leading-tight"
                                  title="Este código tiene diferencia opuesta en otra ubicación de la misma organización. Verifica si fue transferencia antes de ajustar."
                                >
                                  🔀 {mapaCompensacionEspejo[item.rowIndex]}
                                </span>
                              )}

                              {item.alertaSync && (
                                <span className="text-[10px] text-amber-700 font-semibold leading-tight" title={item.alertaSync}>
                                  🔔 {item.alertaSync}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-2 text-[11px] text-slate-600 font-medium truncate max-w-[130px]" title={item.modificadoPor || ""}>
                            {item.modificadoPor ? item.modificadoPor.split("@")[0] : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="p-2 text-[10px] text-slate-500 whitespace-nowrap">
                            {item.fechaCambio ? (
                              new Date(item.fechaCambio).toLocaleString("es-MX", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "2-digit",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="p-2">
                            <button
                              onClick={() => openTransfer(item)}
                              title="Transferir"
                              className="px-2 py-1 border border-slate-300 rounded hover:bg-slate-50"
                            >
                              🔀
                            </button>
                          </td>
                          <td className="p-2">
                            <input
                              key={`exp-${item.rowIndex}-${item.fechaCaducidad || ""}`}
                              type="date"
                              defaultValue={item.fechaCaducidad || ""}
                              onBlur={e => regInvExpiry(item.rowIndex, e.target.value)}
                              className="w-36 border border-slate-300 rounded px-1 py-1 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              key={`est-${item.rowIndex}-${item.estado || ""}`}
                              defaultValue={item.estado || ""}
                              onChange={e => regInvEstado(item.rowIndex, e.target.value)}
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
                              key={`com-${item.rowIndex}-${item.comentariosInv || ""}`}
                              type="text"
                              defaultValue={item.comentariosInv || ""}
                              onBlur={e => regInvComentario(item.rowIndex, e.target.value)}
                              placeholder="Comentarios…"
                              className="w-40 border border-slate-300 rounded px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <button
                              onClick={() => openPhotos(item.rowIndex)}
                              title="Agregar fotos"
                              className="px-2 py-1 border border-blue-300 text-blue-600 rounded hover:bg-blue-50"
                            >
                              📷
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {pendingCount > 0 && (
            <button
              onClick={() => setChangesOpen(true)}
              className="fixed bottom-20 md:bottom-6 right-4 md:right-6 bg-green-600 text-white font-bold px-6 py-3 rounded-full shadow-lg hover:bg-green-700 z-40 flex items-center gap-2"
            >
              🛒 Revisar <span className="bg-red-500 rounded-full px-2 py-0.5 text-xs">{pendingCount}</span>
            </button>
          )}
        </>
      )}

      {activeTab === "cuarentena" && <Cuarentena refreshTrigger={refreshTrigger} onDataChanged={() => setRefreshTrigger(prev => prev + 1)} />}
      {activeTab === "consignacion" && (
        <MaterialConsignacion
          usuarioId={currentUserId}
          usuarioEmail={currentUserEmail}
          refreshTrigger={refreshTrigger}
          onDataChanged={() => setRefreshTrigger(prev => prev + 1)}
        />
      )}

      {activeTab === "reporte" && <ReporteDiario />}

      {activeTab === "mio" && (
        <MiInventario
          usuarioId={currentUserId}
          usuarioEmail={currentUserEmail}
          refreshTrigger={refreshTrigger}
          onDataChanged={() => setRefreshTrigger(prev => prev + 1)}
        />
      )}

      {activeTab === "admin" && esAdminUnico && (
        <AdminAsignar adminId={currentUserId} refreshTrigger={refreshTrigger} onDataChanged={() => setRefreshTrigger(prev => prev + 1)} />
      )}

      {/* MODALES */}
      {changesOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-5">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">📋 Cambios Pendientes</h2>
              <button onClick={() => setChangesOpen(false)} className="text-slate-500">
                ✕
              </button>
            </div>
            <div className="space-y-2">
              {Object.entries(pendingUpdates).map(([rowIdx, u]) => (
                <div key={rowIdx} className="bg-slate-50 border-l-4 border-blue-500 rounded p-3">
                  <div className="flex justify-between">
                    <strong className="text-blue-600">{u.code}</strong>
                    <span className="text-xs bg-slate-200 px-2 py-0.5 rounded">{u.locator}</span>
                  </div>
                  <div className="flex justify-between mt-1 text-sm">
                    <span className="text-slate-500">ERP: {u.erp}</span>
                    <span className="font-bold text-blue-600">→ {u.quantity}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-2">
              <button
                onClick={saveInvChanges}
                disabled={loading}
                className="bg-green-600 text-white font-bold py-3 rounded-lg disabled:opacity-50"
              >
                ✅ CONFIRMAR Y GUARDAR
              </button>
              <button
                onClick={() =>
                  toast("¿Descartar todos los cambios?", {
                    action: {
                      label: "Descartar",
                      onClick: () => {
                        setPendingUpdates({});
                        setChangesOpen(false);
                      },
                    },
                  })
                }
                className="border border-red-300 text-red-600 font-semibold py-2 rounded-lg"
              >
                🗑️ Descartar Todo
              </button>
            </div>
          </div>
        </div>
      )}

      {transferOpen && transferItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">🔀 Transferir Material</h3>
            <div className="bg-slate-50 p-3 rounded mb-3">
              <div className="font-bold text-blue-600">{transferItem.code}</div>
              <div className="text-xs text-slate-500">{transferItem.descripcion}</div>
              <span className="inline-block mt-1 bg-slate-200 text-xs px-2 py-0.5 rounded">{transferItem.locator}</span>
            </div>
            <label className="block text-xs font-semibold mb-1">Destino</label>
            <input
              value={transferForm.nuevaUbicacion}
              onChange={e => setTransferForm(p => ({ ...p, nuevaUbicacion: e.target.value }))}
              placeholder="Ej: A-02-01"
              className={INP + " mb-3 uppercase"}
            />
            <label className="block text-xs font-semibold mb-1">Cantidad</label>
            <input
              type="number"
              value={transferForm.nuevaCantidad}
              onChange={e => setTransferForm(p => ({ ...p, nuevaCantidad: parseFloat(e.target.value) || 0 }))}
              className={INP + " mb-4"}
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setTransferOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">
                Cancelar
              </button>
              <button onClick={submitTransfer} className="px-4 py-2 bg-slate-800 text-white rounded-lg font-bold">
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {findingOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">🔍 Registrar Hallazgo</h3>
            <div className="flex gap-2 mb-2">
              <input
                value={findingForm.code}
                onChange={e => setFindingForm(p => ({ ...p, code: e.target.value }))}
                onBlur={e => buscarDescripcionCatalogo(e.target.value)}
                placeholder="Código"
                className={INP + " uppercase"}
              />
              <button onClick={() => startScanner("manual")} className="px-3 border border-slate-300 rounded">
                📷
              </button>
            </div>
            <div className="relative mb-2">
              <input
                value={findingForm.description}
                onChange={e => setFindingForm(p => ({ ...p, description: e.target.value }))}
                placeholder="Descripción"
                className={INP + (buscandoDesc ? " pr-10 bg-slate-50" : "")}
              />
              {buscandoDesc && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-blue-600">
                  <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  <span className="text-[10px] font-bold uppercase">Buscando</span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input
                type="number"
                value={findingForm.quantity}
                onChange={e => setFindingForm(p => ({ ...p, quantity: e.target.value }))}
                placeholder="Cant"
                className={INP}
              />
              <input
                value={findingForm.organization}
                onChange={e => setFindingForm(p => ({ ...p, organization: e.target.value }))}
                placeholder="Org"
                className={INP + " uppercase"}
              />
            </div>
            <input
              value={findingForm.location}
              onChange={e => setFindingForm(p => ({ ...p, location: e.target.value }))}
              placeholder="Ubicación"
              className={INP + " mb-4 uppercase"}
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setFindingOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">
                Cancelar
              </button>
              <button onClick={submitManualFinding} className="px-4 py-2 bg-cyan-500 text-white rounded-lg font-bold">
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {photosOpen && photosItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-lg mb-3">📷 Evidencia Fotográfica</h3>
            <div className="bg-slate-50 p-2 rounded mb-3 text-xs">
              <strong className="text-blue-600">{photosItem.code}</strong> · {photosItem.locator}
            </div>
            <label className="block text-xs font-semibold mb-1">Origen del registro</label>
            <select
              value={photosOrigen}
              onChange={e => setPhotosOrigen(e.target.value as "inspeccion" | "registro")}
              className={INP + " mb-3 bg-white"}
            >
              <option value="inspeccion">🔍 Inspección Visual</option>
              <option value="registro">📦 Registro de Entrada</option>
            </select>
            {photosEstadoNuevo && (
              <div className="bg-amber-50 border border-amber-300 rounded p-2 mb-3 text-xs">
                ⚠️ Cambio de estado a <b>{photosEstadoNuevo}</b>: adjunta de <b>1 a 4 fotos</b> de evidencia.
              </div>
            )}
            <input
              ref={photosInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: "none" }}
              onChange={e => {
                handlePhotosInput(e.target.files);
                e.target.value = "";
              }}
            />
            <div className="flex gap-2 mb-3">
              <button
                onClick={() => {
                  photosInputRef.current?.setAttribute("capture", "camera");
                  photosInputRef.current?.click();
                }}
                className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm"
              >
                📷 Cámara
              </button>
              <button
                onClick={() => {
                  photosInputRef.current?.removeAttribute("capture");
                  photosInputRef.current?.click();
                }}
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-semibold text-sm"
              >
                🖼️ Galería
              </button>
            </div>
            {photosFiles.length > 0 && (
              <div className="space-y-1 mb-3">
                {photosFiles.map(f => (
                  <div key={f.id} className="flex items-center gap-2 bg-slate-50 p-2 rounded text-xs">
                    <span>📷</span>
                    <span className="flex-1 truncate">{f.name}</span>
                    <button onClick={() => setPhotosFiles(prev => prev.filter(x => x.id !== f.id))} className="text-red-500">
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="bg-blue-50 border border-blue-200 rounded p-2 text-xs text-blue-700 mb-3">
              ℹ️ Las fotos se enviarán al chat de Telegram de Registro de Entradas y a Drive (N–Q).
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setPhotosOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">
                Cancelar
              </button>
              <button
                onClick={enviarFotos}
                disabled={loading || photosFiles.length === 0}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold disabled:opacity-50"
              >
                📤 Enviar a Telegram
              </button>
            </div>
          </div>
        </div>
      )}

      {scannerOpen && (
        <EscanerInteligente
          onScan={text => {
            if (scanContext === "search") {
              setSearchTerm(text);
              setTimeout(() => buscar(text), 150);
            } else if (scanContext === "manual") {
              setFindingForm(prev => ({ ...prev, code: text }));
              void buscarDescripcionCatalogo(text);
            }
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

            {shareModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3" onClick={() => setShareModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-sm p-4 shadow-2xl border border-slate-200 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-extrabold text-base text-slate-800">📲 Reporte listo para compartir</h3>
              <button onClick={() => setShareModalOpen(false)} className="text-slate-400 hover:text-slate-700 font-bold px-1">✕</button>
            </div>

            <div className="bg-slate-900 text-white rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-emerald-400 font-bold uppercase tracking-wider text-[10px]">Control de Stock</span>
                <span className="text-slate-400 text-[10px]">{new Date().toLocaleDateString("es-MX")}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="bg-slate-800 rounded-lg p-2">
                  <div className="text-[10px] text-slate-400">Ítems</div>
                  <div className="text-base font-extrabold text-white">{itemsFiltrados.length}</div>
                </div>
                <div className="bg-slate-800 rounded-lg p-2">
                  <div className="text-[10px] text-slate-400">Almacén</div>
                  <div className="text-sm font-extrabold text-blue-400 truncate">{filtroOrg === "todos" ? "TODOS" : filtroOrg}</div>
                </div>
                <div className="bg-slate-800 rounded-lg p-2">
                  <div className="text-[10px] text-slate-400">Con Dif.</div>
                  <div className="text-base font-extrabold text-amber-400">
                    {itemsFiltrados.filter(i => ((i.cantidadFisica ?? 0) - i.cantidadERP) !== 0).length}
                  </div>
                </div>
              </div>
              <div className="max-h-32 overflow-y-auto divide-y divide-slate-800 pt-1 text-[11px]">
                {itemsFiltrados.slice(0, 6).map(i => {
                  const dif = (i.cantidadFisica ?? 0) - i.cantidadERP;
                  return (
                    <div key={i.rowIndex} className="py-1 flex justify-between items-center gap-2">
                      <span className="font-mono font-bold text-blue-300">{i.code}</span>
                      <span className="text-slate-400 truncate flex-1">{i.locator}</span>
                      <span className={`font-bold ${dif === 0 ? "text-slate-400" : dif > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                        {i.cantidadFisica ?? i.cantidadERP} ({dif > 0 ? `+${dif}` : dif})
                      </span>
                    </div>
                  );
                })}
                {itemsFiltrados.length > 6 && (
                  <div className="pt-1 text-center text-[10px] text-slate-400">
                    + {itemsFiltrados.length - 6} artículos más incluidos en el Excel
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1">
              <button
                onClick={async () => {
                  const resumenTexto =
                    `📦 *Reporte Stock* (${new Date().toLocaleDateString("es-MX")})\n` +
                    `🏢 Almacén: ${filtroOrg === "todos" ? "Todos" : filtroOrg} | Ítems: ${itemsFiltrados.length}\n\n` +
                    itemsFiltrados.slice(0, 15).map(i => {
                      const fis = i.cantidadFisica ?? i.cantidadERP;
                      const dif = fis - i.cantidadERP;
                      return `• *${i.code}* [${i.locator}]: Fís ${fis} / ERP ${i.cantidadERP} (${dif >= 0 ? "+" + dif : dif})`;
                    }).join("\n") +
                    (itemsFiltrados.length > 15 ? `\n...y ${itemsFiltrados.length - 15} más.` : "");

                  if (navigator.share) {
                    try {
                      await navigator.share({ title: "Reporte de Stock", text: resumenTexto });
                      setShareModalOpen(false);
                      return;
                    } catch { }
                  }
                  window.open(`https://wa.me/?text=${encodeURIComponent(resumenTexto)}`, "_blank");
                  setShareModalOpen(false);
                }}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm shadow flex items-center justify-center gap-2"
              >
                💬 Compartir por WhatsApp
              </button>

              <button
                onClick={() => {
                  exportarPantalla();
                  setShareModalOpen(false);
                }}
                className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs"
              >
                📥 Descargar archivo Excel (.xlsx)
              </button>
            </div>
          </div>
        </div>
      )}

      <PanelHistorial abierto={historialOpen} onCerrar={() => setHistorialOpen(false)} />

      <ModalDetalleCodigo code={detalleCodigo} onClose={() => setDetalleCodigo(null)} />

      {loading && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-white rounded-2xl p-8 flex flex-col items-center gap-4 shadow-2xl max-w-sm text-center">
            <div className="w-16 h-16 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Cargando...</h3>
              <p className="text-sm text-slate-500 mt-1">Procesando la solicitud, por favor espera.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}