import { toast as sonnerToast } from 'sonner';
import { useEffect, useMemo, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { api } from "../utils/apiClient";
import type { ItemInventario, TipoLog, CambioPendiente } from "../utils/typesStock";
import { useAuthStore } from "@/store/authStore";
import { supabase } from "@/lib/supabase";
import * as XLSX from "xlsx";
import { stockSupabaseService } from "../utils/stockSupabaseService";
import { MiInventario } from "./MiInventario";
import { AdminAsignar } from "./AdminAsignar";
import { TablaConFiltros } from "./TablaConFiltros";
import { ReporteDiario } from "./ReporteDiario";
import { PanelHistorial } from "./PanelHistorial";
import { EscanerInteligente } from "./EscanerInteligente";
import { Cuarentena } from "./Cuarentena";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";

export function ControlStock() {
  const [activeTab, setActiveTab] = useState<"global" | "mio" | "admin" | "reporte" | "cuarentena">("global");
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
  const [scanContext, setScanContext] = useState<"search" | "manual" | "transfer">("search");
  const scannerRef = useRef<Html5Qrcode | null>(null);


  const [logsOpen, setLogsOpen] = useState(false);
  const [logsType, setLogsType] = useState<TipoLog>("history");
  const [logsData, setLogsData] = useState<{ headers: string[]; rows: string[][] }>({ headers: [], rows: [] });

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
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" | "info" } | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0); // 🔥 Estado global de refresh
  const toastTimer = useRef<number | undefined>(undefined);

  const { usuario } = useAuthStore();
  const currentUserEmail = usuario?.email || "usuario@flexfilm.com";
  const currentUserId = usuario?.uid || "uid-desconocido";
  // @ts-ignore
  const userRole = (usuario as any)?.rol || "usuario";

  const showToast = (msg: string, type: "success" | "error" | "info" = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  // 🔥 Búsqueda directa en Supabase
  const buscar = async (termOverride?: string) => {
    const term = (termOverride ?? searchTerm).trim();
    if (!term) { setInvData([]); return; }
    setReorderMode(false);
    setLoading(true);
    try {
      const results = await stockSupabaseService.search(term);
      setInvData(results);
      showToast(results.length + " resultado(s)");

      // 🔥 REVISAR SI ESTÁ EN CUARENTENA
      const { data: cuarentena } = await supabase
        .from('cuarentena_stock')
        .select('locator_origen')
        .eq('code', term.toUpperCase())
        .eq('estado', 'CUARENTENA')
        .limit(1);

      if (cuarentena && cuarentena.length > 0) {
        showToast(`⚠️ Este código está en cuarentena en la ubicación ${cuarentena[0].locator_origen}. Revísalo en la pestaña Cuarentena.`, "info");
      }

    } catch (e) {
      showToast((e as Error).message, "error");
    } finally {
      setLoading(false);
    }
  };

  const loadReorder = async () => {
    setLoading(true);
    try {
      const res = await api<{ success: boolean; results?: ItemInventario[]; message?: string }>(
        "getReorderItems", { userEmail: currentUserEmail }
      );
      if (res.success && res.results) { setInvData(res.results); setReorderMode(true); }
      else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setLoading(false); }
  };

  const syncStock = () => {
    sonnerToast("¿Sincronizar Stock?", {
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
      const URL_STOCK = "https://script.google.com/macros/s/AKfycbxQYLVdvRiDvBlPk9eS9qKtyDVaRwQzlsK1imKr60jcYDA73NlpsDb0I6-0hoffgFe0gg/exec";
      const response = await fetch(URL_STOCK, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "sincronizarTodo" }),
      });
      const text = await response.text();
      let res;
      try { res = JSON.parse(text); } catch (err) { throw new Error("El servidor no devolvió JSON. Respuesta: " + text.substring(0, 100)); }
      if (!response.ok) throw new Error("HTTP Error " + response.status);
      if (invData.length && searchTerm.trim()) await buscar(searchTerm);
      showToast(res.message || (res.success ? "Sync OK" : "Error en script"), res.success ? "success" : "error");
      setRefreshTrigger(prev => prev + 1);
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setSyncing(false); }
  };

  const sortInv = (col: number) => {
    const isNum = col === 4;
    const dir = sortDirs[col] ? 1 : -1;
    const copy = invData.slice();
    copy.sort((a, b) => {
      let vA: unknown, vB: unknown;
      if (col === 0) { vA = a.locator; vB = b.locator; }
      else if (col === 1) { vA = a.orgCode; vB = b.orgCode; }
      else if (col === 2) { vA = a.code; vB = b.code; }
      else if (col === 3) { vA = a.descripcion; vB = b.descripcion; }
      else { vA = a.cantidadERP; vB = b.cantidadERP; }
      if (vA === vB) return 0;
      return isNum ? ((vA as number) - (vB as number)) * dir : (vA as string).localeCompare(vB as string) * dir;
    });
    setInvData(copy);
    setSortDirs(prev => prev.map((v, i) => i === col ? !v : v));
  };

  const regInvChange = (rowIndex: number, val: string) => {
    const newQty = val === '' ? null : parseFloat(val);
    const item = invData.find(i => i.rowIndex === rowIndex);
    if (!item) return;
    setPendingUpdates(prev => {
      const copy = { ...prev };
      if (newQty === null) delete copy[rowIndex];
      else copy[rowIndex] = { quantity: newQty, code: item.code, desc: item.descripcion, locator: item.locator, erp: item.cantidadERP, organization_code: item.orgCode };
      return copy;
    });
  };

  const saveInvChanges = async () => {
    const updates = Object.keys(pendingUpdates).map(k => ({
      rowIndex: parseInt(k), quantity: pendingUpdates[parseInt(k)].quantity,
      code: pendingUpdates[parseInt(k)].code,
      desc: pendingUpdates[parseInt(k)].desc,
      locator: pendingUpdates[parseInt(k)].locator,
      erp: pendingUpdates[parseInt(k)].erp,
      org: pendingUpdates[parseInt(k)].organization_code || "",
    }));
    setLoading(true);
    try {
      // 1. Actualizar stock_almacen
      await Promise.all(
        updates.map(u => stockSupabaseService.updateCantidad(u.rowIndex, u.quantity, currentUserEmail))
      );

      // 2. Insertar en historial_stock
      await Promise.all(
        updates.map(u => supabase.from('historial_stock').insert([{
          code: u.code,
          description: u.desc,
          uom: "",
          quantity_erp: u.erp,
          locator: u.locator,
          organization_code: u.org || "",
          cantidad_anterior: u.erp,
          cantidad_nueva: u.quantity,
          responsable: currentUserEmail,
          fecha_cambio: new Date().toISOString(),
        }]))
      );

      // 3. 🔥 SINCRONIZACIÓN COMPLETA (inventario_usuario, tareas_inventario, historial_conteos, cuarentena y motor)
      for (const u of updates) {
        const { data: tareasAsignadas } = await supabase.from('tareas_inventario')
          .select('id, usuario_id, usuario_email')
          .match({ item_code: u.code, locator_sugerido: u.locator, organization_code: u.org })
          .eq('estado', 'PENDIENTE')
          .limit(1);

        const tareaAsignada = tareasAsignadas && tareasAsignadas.length > 0 ? tareasAsignadas[0] : null;
        const targetUserId = tareaAsignada ? tareaAsignada.usuario_id : currentUserId;
        const targetUserEmail = tareaAsignada ? tareaAsignada.usuario_email : currentUserEmail;
        const comentarioExtra = tareaAsignada
          ? `Contado en Stock Global (Tarea de ${targetUserEmail})`
          : "Contado en Stock Global (Sin asignación)";

        // 3a. inventario_usuario
        await supabase.from('inventario_usuario').upsert({
          tarea_id: tareaAsignada?.id || null,
          usuario_id: targetUserId,
          usuario_email: targetUserEmail,
          item_code: u.code,
          item_descripcion: u.desc,
          locator: u.locator,
          organization_code: u.org || "",
          cantidad_fisica: u.quantity,
          cantidad_erp_snapshot: u.erp,
          comentarios: comentarioExtra,
          updated_at: new Date().toISOString()
        }, { onConflict: "usuario_id,item_code,locator,organization_code" });

        // 3b. Completar tarea si existía
        if (tareaAsignada) {
          await supabase.from('tareas_inventario')
            .update({ estado: 'COMPLETADO', updated_at: new Date().toISOString() })
            .eq('id', tareaAsignada.id);
        }

        // 3c. Registrar en historial_conteos para que el motor no lo vuelva a asignar y el dashboard lo cuente
        await supabase.from('historial_conteos').upsert({
          code: u.code,
          locator: u.locator,
          organization_code: u.org || null,
          usuario_id: targetUserId,
          usuario_email: targetUserEmail,
          cantidad_fisica: u.quantity,
          cantidad_erp: u.erp,
          diferencia: u.quantity - u.erp,
          contado_at: new Date().toISOString(),
        }, { onConflict: "code,locator,organization_code" });

        // 3d. Mandar faltante a cuarentena_stock si aplica
        const faltante = Number(u.erp) - Number(u.quantity);
        if (faltante > 0) {
          const { data: existente } = await supabase
            .from('cuarentena_stock')
            .select('id, cantidad_fisica')
            .match({ code: u.code, locator_origen: u.locator, organization_code: u.org || "", estado: 'CUARENTENA' })
            .limit(1);

          if (existente && existente.length > 0) {
            await supabase.from('cuarentena_stock')
              .update({ cantidad_fisica: existente[0].cantidad_fisica + faltante })
              .eq('id', existente[0].id);
          } else {
            await supabase.from('cuarentena_stock').insert([{
              code: u.code,
              description: u.desc,
              locator_origen: u.locator,
              organization_code: u.org || "",
              cantidad_fisica: faltante,
              usuario_id: targetUserId,
              usuario_email: targetUserEmail,
              estado: 'CUARENTENA'
            }]);
          }
        }

        // 3e. Reponer tareas si tenía asignación
        if (tareaAsignada) {
          supabase.functions.invoke("motor-stock", {
            body: { accion: "reponer", usuario_id: targetUserId },
          }).catch(() => {});
        }
      }

      showToast("Cambios guardados y tareas sincronizadas");
      setRefreshTrigger(prev => prev + 1);
      setPendingUpdates({});
      setChangesOpen(false);
      if (searchTerm.trim()) await buscar(searchTerm);
    } catch (e) { 
      console.error(e);
      showToast((e as Error).message, "error"); 
    }
    finally { setLoading(false); }
  };

  const regInvExpiry = async (rowIndex: number, val: string) => {
    const item = invData.find(d => d.rowIndex === rowIndex);
    if (item) setInvData(prev => prev.map(x => x.rowIndex === rowIndex ? { ...x, fechaCaducidad: val || '' } : x));
    try {
      await stockSupabaseService.updateCaducidad(rowIndex, val || null);
      showToast("Caducidad guardada");
      setRefreshTrigger(prev => prev + 1);
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const regInvEstado = async (rowIndex: number, val: string) => {
    const item = invData.find(d => d.rowIndex === rowIndex);
    if (!item) return;
    const prev = item.estado || '';
    if (val === prev) return;
    if (val !== '') {
      setPhotosItem(item);
      setPhotosEstadoNuevo(val);
      setPhotosFiles([]);
      setPhotosOrigen("inspeccion");
      setPhotosOpen(true);
    } else {
      try {
        await stockSupabaseService.updateEstado(rowIndex, '');
        showToast("Estado limpiado");
        setRefreshTrigger(prev => prev + 1);
        setInvData(p => p.map(x => x.rowIndex === rowIndex ? { ...x, estado: '' } : x));
      } catch (e) {
        setInvData(p => p.map(x => x.rowIndex === rowIndex ? { ...x, estado: prev } : x));
        showToast((e as Error).message, "error");
      }
    }
  };

  const regInvComentario = async (rowIndex: number, val: string) => {
    if (invData.find(d => d.rowIndex === rowIndex)) {
      setInvData(prev => prev.map(x => x.rowIndex === rowIndex ? { ...x, comentariosInv: val || '' } : x));
    }
    try {
      await stockSupabaseService.updateComentario(rowIndex, val || '');
      showToast("Comentario guardado");
      setRefreshTrigger(prev => prev + 1);
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const openPhotos = (rowIndex: number, estadoNuevo?: string) => {
    const item = invData.find(d => d.rowIndex === rowIndex);
    if (!item) return;
    setPhotosItem(item);
    setPhotosEstadoNuevo(estadoNuevo || '');
    setPhotosFiles([]);
    setPhotosOrigen("inspeccion");
    setPhotosOpen(true);
  };

  const compressFile = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const b64 = ev.target?.result as string;
      const img = new Image();
      img.src = b64;
      img.onload = () => {
        const MAX = 800;
        let w = img.width, h = img.height;
        if (w > MAX || h > MAX) {
          if (w > h) { h = Math.round((h * MAX) / w); w = MAX; }
          else { w = Math.round((w * MAX) / h); h = MAX; }
        }
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        cv.getContext("2d")!.drawImage(img, 0, 0, w, h);
        let compressed = cv.toDataURL("image/jpeg", 0.45);
        if (Math.round((compressed.length * 0.75) / 1024) > 600) compressed = cv.toDataURL("image/jpeg", 0.3);
        resolve(compressed);
      };
      img.onerror = () => resolve(b64);
    };
    reader.onerror = () => reject(new Error("Error leyendo imagen"));
    reader.readAsDataURL(file);
  });

  const handlePhotosInput = async (files: FileList | null) => {
    if (!files) return;
    const newFiles: typeof photosFiles = [];
    for (const f of Array.from(files)) {
      if (photosFiles.length + newFiles.length >= 4) { showToast("Máximo 4 fotos", "error"); break; }
      try {
        const compressed = await compressFile(f);
        const data = compressed.includes(',') ? compressed.split(',')[1] : compressed;
        newFiles.push({ id: Date.now() + Math.random() + "", name: f.name || "foto.jpg", data, mimeType: "image/jpeg" });
      } catch { /* ignore */ }
    }
    setPhotosFiles(prev => [...prev, ...newFiles]);
  };

  const enviarFotos = async () => {
    if (!photosItem || photosFiles.length === 0) { showToast("Agrega al menos una foto", "error"); return; }
    if (photosFiles.length > 4) { showToast("Máximo 4 fotos", "error"); return; }
    setLoading(true);
    try {
      const payload = {
        rowIndex: photosItem.rowIndex,
        code: photosItem.code, locator: photosItem.locator, orgCode: photosItem.orgCode,
        descripcion: photosItem.descripcion, cantidadERP: photosItem.cantidadERP,
        cantidadFisica: photosItem.cantidadFisica, fechaCaducidad: photosItem.fechaCaducidad || '',
        estado: photosItem.estado || '', estadoNuevo: photosEstadoNuevo || '',
        comentariosInv: photosItem.comentariosInv || '', origen: photosOrigen,
        fotos: photosFiles.map(f => ({ name: f.name, mimeType: f.mimeType, data: f.data })),
        userEmail: currentUserEmail,
      };
      const res = await api<{ success: boolean; message?: string }>("subirFotosInventario", payload);
      if (res.success) {
        showToast(res.message || "Fotos enviadas");
        setRefreshTrigger(prev => prev + 1);
        if (photosEstadoNuevo) {
          setInvData(p => p.map(x => x.rowIndex === photosItem!.rowIndex ? { ...x, estado: photosEstadoNuevo } : x));
        }
        setPhotosOpen(false);
      } else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setLoading(false); }
  };

  const openTransfer = (item: ItemInventario) => {
    setTransferItem(item);
    setTransferForm({ nuevaUbicacion: "", nuevaCantidad: pendingUpdates[item.rowIndex]?.quantity ?? (item.cantidadFisica ?? item.cantidadERP) });
    setTransferOpen(true);
  };

  const submitTransfer = async () => {
    if (!transferItem) return;
    try {
      // 1. Guardar en Supabase (tabla transferencias)
      await stockSupabaseService.addTransferencia({
        code: transferItem.code,
        description: transferItem.descripcion,
        uom: transferItem.unidad,
        quantity: transferItem.cantidadERP,
        locator: transferItem.locator,
        organization_code: transferItem.orgCode,
        ubicacion_nueva: transferForm.nuevaUbicacion,
        cantidad: transferForm.nuevaCantidad,
        responsable: currentUserEmail,
      });

      // 2. Actualizar el stock_almacen en Supabase (parcial vs total)
      const destino = transferForm.nuevaUbicacion.trim().toUpperCase();
      if (!destino || transferForm.nuevaCantidad <= 0) {
        showToast("Ingresa destino y cantidad válidos", "error");
        return;
      }
      const cantidadActualOrigen = Number(transferItem.cantidadFisica ?? transferItem.cantidadERP) || 0;
      const restanteOrigen = cantidadActualOrigen - transferForm.nuevaCantidad;

      if (restanteOrigen <= 0) {
        const { error: stockErr } = await supabase
          .from('stock_almacen')
          .update({
            locator: destino,
            cantidad: transferForm.nuevaCantidad,
            fecha_cambio: new Date().toISOString()
          })
          .eq('id', transferItem.rowIndex);
        if (stockErr) throw stockErr;
      } else {
        const { error: errOrigen } = await supabase
          .from('stock_almacen')
          .update({ cantidad: restanteOrigen, fecha_cambio: new Date().toISOString() })
          .eq('id', transferItem.rowIndex);
        if (errOrigen) throw errOrigen;

        const { data: existenteDestino } = await supabase
          .from('stock_almacen')
          .select('id, cantidad')
          .match({ code: transferItem.code, locator: destino, organization_code: transferItem.orgCode })
          .maybeSingle();

        if (existenteDestino) {
          await supabase.from('stock_almacen')
            .update({ cantidad: (Number(existenteDestino.cantidad) || 0) + transferForm.nuevaCantidad, fecha_cambio: new Date().toISOString() })
            .eq('id', existenteDestino.id);
        } else {
          await supabase.from('stock_almacen').insert([{
            code: transferItem.code,
            description: transferItem.descripcion,
            uom: transferItem.unidad,
            quantity: 0,
            cantidad: transferForm.nuevaCantidad,
            locator: destino,
            organization_code: transferItem.orgCode,
            fecha_cambio: new Date().toISOString()
          }]);
        }
      }

      showToast("✅ Transferencia registrada");
      setRefreshTrigger(prev => prev + 1);
      setTransferOpen(false);
      await buscar();
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const buscarDescripcionCatalogo = async (codigo: string) => {
    const limpio = codigo.trim().toUpperCase();
    if (!limpio) return;
    setBuscandoDesc(true);
    try {
      // 1. Buscar descripción en el catálogo
      const { data } = await supabase
        .from("catalogo_hallazgos")
        .select("description")
        .eq("code", limpio)
        .maybeSingle();
      
      if (data && data.description) {
        setFindingForm(prev => ({ ...prev, description: data.description }));
      }

      // 2. 🔥 REVISAR SI ESTÁ EN CUARENTENA
      const { data: cuarentena } = await supabase
        .from('cuarentena_stock')
        .select('locator_origen')
        .eq('code', limpio)
        .eq('estado', 'CUARENTENA')
        .limit(1);

      if (cuarentena && cuarentena.length > 0) {
        showToast(`⚠️ ¡Ojo! Este código está en cuarentena en ${cuarentena[0].locator_origen}. Ve a la pestaña Cuarentena para recuperarlo.`, "info");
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

      // 🔥 1. Verificar si está en cuarentena antes de guardar
      const { data: enCuarentena } = await supabase
        .from('cuarentena_stock')
        .select('locator_origen')
        .eq('code', codeUpper)
        .eq('estado', 'CUARENTENA')
        .limit(1);

      if (enCuarentena && enCuarentena.length > 0) {
        showToast(`⛔ Este artículo está en cuarentena en ${enCuarentena[0].locator_origen}. Ve a la pestaña "Cuarentena" para recuperarlo.`, "error");
        setFindingOpen(false);
        setFindingForm({ code: "", description: "", quantity: "1", organization: "", location: "" });
        return;
      }

      // 2. Si no está en cuarentena, guardar hallazgo
      await stockSupabaseService.addHallazgoManual({
        codigo: codeUpper,
        descripcion: findingForm.description,
        cantidad: parseFloat(findingForm.quantity) || 0,
        ubicacion: findingForm.location,
        organizacion: findingForm.organization,
        responsable: currentUserEmail,
      });

      showToast("✅ Hallazgo registrado");
      setRefreshTrigger(prev => prev + 1);
      setFindingOpen(false);
      setFindingForm({ code: "", description: "", quantity: "1", organization: "", location: "" });
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const fetchInvLogs = async (type: TipoLog) => {
    setLogsType(type);
    setLogsOpen(true);
    setLogsData({ headers: [], rows: [] });
    try {
      let data: any[] = [];
      let headers: string[] = [];

      if (type === "history") {
        data = await stockSupabaseService.getHistorial();
        headers = ["Código", "Descripción", "UOM", "ERP", "Locator", "Org", "Antes", "Después", "Responsable", "Fecha"];
      } else if (type === "transfers") {
        data = await stockSupabaseService.getTransferencias();
        headers = ["Código", "Descripción", "UOM", "Qty", "Locator", "Org", "Nueva Ubicación", "Cantidad", "Responsable", "Fecha"];
      } else if (type === "manual") {
        data = await stockSupabaseService.getHallazgosManuales();
        headers = ["Código", "Descripción", "Cantidad", "Ubicación", "Org", "Responsable", "Fecha"];
      } else {
        // 🔥 Hallazgos (auto) ahora lee de hallazgos_manuales
        data = await stockSupabaseService.getHallazgosManuales();
        headers = ["Código", "Descripción", "Cantidad", "Ubicación", "Org", "Responsable", "Fecha"];
      }

      const rows = data.map(item => {
        if (type === "history") return [
          item.code || "", item.description || "", item.uom || "",
          item.quantity_erp || 0, item.locator || "", item.organization_code || "",
          item.cantidad_anterior || 0, item.cantidad_nueva || 0,
          item.responsable || "", new Date(item.fecha_cambio || item.created_at).toLocaleString("es-MX"),
        ];
        if (type === "transfers") return [
          item.code || "", item.description || "", item.uom || "",
          item.quantity || 0, item.locator || "", item.organization_code || "",
          item.ubicacion_nueva || "", item.cantidad || 0,
          item.responsable || "", new Date(item.fecha_cambio || item.created_at).toLocaleString("es-MX"),
        ];
        if (type === "manual") return [
          item.codigo || "", item.descripcion || "", item.cantidad || 0,
          item.ubicacion || "", item.organizacion || "",
          item.responsable || "", new Date(item.fecha || item.created_at).toLocaleString("es-MX"),
        ];
                // 🔥 Default para hallazgos
        return [
          item.codigo || "", item.descripcion || "", item.cantidad || 0,
          item.ubicacion || "", item.organizacion || "",
          item.responsable || "", new Date(item.fecha || item.created_at).toLocaleString("es-MX"),
        ];
      });

      setLogsData({ headers, rows });
    } catch (e) {
      setLogsData({ headers: ["Error"], rows: [[(e as Error).message]] });
    }
  };

  const startScanner = (ctx: "search" | "manual" | "transfer") => {
    setScanContext(ctx);
    setScannerOpen(true);
  };

  const stopScanner = () => {
    if (scannerRef.current && scannerRef.current.isScanning) {
      scannerRef.current.stop().then(() => scannerRef.current?.clear()).catch(console.error);
    }
    setScannerOpen(false);
  };

    // 🔥 Bloquear el scroll del body cuando hay un modal abierto
  useEffect(() => {
    const anyModalOpen = historialOpen || transferOpen || findingOpen || photosOpen || changesOpen || scannerOpen;
    if (anyModalOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [historialOpen, transferOpen, findingOpen, photosOpen, changesOpen, scannerOpen]);

  // 🔥 Cuando cualquier pestaña guarde algo, recargar Stock Global
  useEffect(() => {
    if (refreshTrigger > 0 && searchTerm.trim()) {
      void buscar(searchTerm);
    }
  }, [refreshTrigger]);

  const invDataCorregida = useMemo(() => {
    // Primero, creamos un diccionario con la mejor descripción y mejor ERP por cada código
    const mejoresDatos: Record<string, { descripcion: string, erp: number }> = {};
    
    invData.forEach(item => {
      if (!mejoresDatos[item.code]) {
        mejoresDatos[item.code] = { descripcion: "", erp: 0 };
      }
      // Guardamos la descripción más larga que encontremos
      if (item.descripcion && item.descripcion.length > mejoresDatos[item.code].descripcion.length) {
        mejoresDatos[item.code].descripcion = item.descripcion;
      }
      // Guardamos el ERP más alto (o el que no sea 0)
      if (item.cantidadERP > mejoresDatos[item.code].erp) {
        mejoresDatos[item.code].erp = item.cantidadERP;
      }
    });

    // Ahora recorremos la data original y rellenamos los huecos
    return invData.map(item => {
      return {
        ...item,
        descripcion: item.descripcion || mejoresDatos[item.code].descripcion || "",
        cantidadERP: item.cantidadERP !== 0 ? item.cantidadERP : mejoresDatos[item.code].erp
      };
    });
  }, [invData]);

  const orgCodesUnicos = useMemo(() => {
    const codes = invDataCorregida.map(i => i.orgCode).filter(Boolean);
    return Array.from(new Set(codes)).sort();
  }, [invDataCorregida]);

  const itemsFiltrados = useMemo(() => {
    if (filtroOrg === "todos") return invDataCorregida;
    return invDataCorregida.filter(i => i.orgCode === filtroOrg);
  }, [invDataCorregida, filtroOrg]);

    const generarExcel = (datos: ItemInventario[], nombreArchivo: string) => {
    if (datos.length === 0) {
      showToast("No hay datos para exportar", "error");
      return;
    }

    const datosExportar = datos.map(item => ({
      "Ubicación": item.locator,
      "Almacén (Org)": item.orgCode,
      "Código": item.code,
      "Descripción": item.descripcion,
      "Cant. ERP": item.cantidadERP,
      "Cant. Física": item.cantidadFisica ?? "",
      "Diferencia": (item.cantidadFisica ?? 0) - item.cantidadERP,
      "Caducidad": item.fechaCaducidad || "",
      "Estado": item.estado || "",
      "Comentarios": item.comentariosInv || ""
    }));

    const ws = XLSX.utils.json_to_sheet(datosExportar);
    ws["!cols"] = [
      { wch: 15 }, { wch: 12 }, { wch: 15 }, { wch: 40 },
      { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 },
      { wch: 15 }, { wch: 30 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Stock");
    
    const fecha = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `${nombreArchivo}_${fecha}.xlsx`);
    showToast("Excel descargado correctamente", "success");
  };
  const exportarPantalla = () => generarExcel(itemsFiltrados, "Stock_Filtrado");
  
  const exportarTodo = async () => {
    setLoading(true);
    showToast("Descargando TODO el sistema (Stock, Historial, Hallazgos, Transferencias)...", "info");
    try {
      // 1. Traer Stock Global (Paginado)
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
      
      // 2. Traer Historial
      const historialData = await stockSupabaseService.getHistorial();
      
      // 3. Traer Transferencias
      const transferenciasData = await stockSupabaseService.getTransferencias();
      
      // 4. Traer Hallazgos Manuales
      const hallazgosData = await stockSupabaseService.getHallazgosManuales();

      if (allStock.length === 0) {
        showToast("El inventario está vacío.", "error");
        return;
      }

      // Crear el libro de Excel
      const wb = XLSX.utils.book_new();

      // Hoja 1: Stock
      const wsStock = XLSX.utils.json_to_sheet(allStock.map(item => ({
        "Ubicación": item.locator,
        "Almacén (Org)": item.orgCode,
        "Código": item.code,
        "Descripción": item.descripcion,
        "Cant. ERP": item.cantidadERP,
        "Cant. Física": item.cantidadFisica ?? "",
        "Diferencia": (item.cantidadFisica ?? 0) - item.cantidadERP,
        "Caducidad": item.fechaCaducidad || "",
        "Estado": item.estado || "",
        "Comentarios": item.comentariosInv || ""
      })));
      XLSX.utils.book_append_sheet(wb, wsStock, "Stock");

      // Hoja 2: Historial
      if (historialData.length > 0) {
        const wsHistorial = XLSX.utils.json_to_sheet(historialData.map(h => ({
          "Código": h.code,
          "Descripción": h.description,
          "UOM": h.uom,
          "ERP": h.quantity_erp,
          "Locator": h.locator,
          "Org": h.organization_code,
          "Antes": h.cantidad_anterior,
          "Después": h.cantidad_nueva,
          "Responsable": h.responsable,
          "Fecha": new Date(h.fecha_cambio || h.created_at).toLocaleString("es-MX")
        })));
        XLSX.utils.book_append_sheet(wb, wsHistorial, "Historial");
      }

      // Hoja 3: Hallazgos
      if (hallazgosData.length > 0) {
        const wsHallazgos = XLSX.utils.json_to_sheet(hallazgosData.map(h => ({
          "Código": h.codigo,
          "Descripción": h.descripcion,
          "Cantidad": h.cantidad,
          "Ubicación": h.ubicacion,
          "Organización": h.organizacion,
          "Responsable": h.responsable,
          "Fecha": new Date(h.fecha || h.created_at).toLocaleString("es-MX")
        })));
        XLSX.utils.book_append_sheet(wb, wsHallazgos, "Hallazgos");
      }

      // Hoja 4: Transferencias
      if (transferenciasData.length > 0) {
        const wsTransferencias = XLSX.utils.json_to_sheet(transferenciasData.map(t => ({
          "Código": t.code,
          "Descripción": t.description,
          "UOM": t.uom,
          "Qty": t.quantity,
          "Locator Origen": t.locator,
          "Org": t.organization_code,
          "Nueva Ubicación": t.ubicacion_nueva,
          "Cantidad": t.cantidad,
          "Responsable": t.responsable,
          "Fecha": new Date(t.fecha_cambio || t.created_at).toLocaleString("es-MX")
        })));
        XLSX.utils.book_append_sheet(wb, wsTransferencias, "Transferencias");
      }

      const fecha = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `Reporte_Completo_${fecha}.xlsx`);
      
      showToast("Excel completo descargado correctamente", "success");
    } catch (e) {
      showToast("Error al descargar: " + (e as Error).message, "error");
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
          <button onClick={() => setActiveTab("global")} className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${activeTab === "global" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            🌍 Stock Global
          </button>
          <button onClick={() => setActiveTab("mio")} className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${activeTab === "mio" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            📦 Mi Inventario
          </button>
          <button onClick={() => setActiveTab("reporte")} className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${activeTab === "reporte" ? "bg-white text-purple-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            📊 Reporte
          </button>
          <button onClick={() => setActiveTab("cuarentena")} className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${activeTab === "cuarentena" ? "bg-white text-amber-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            📦 Cuarentena
          </button>
          {(userRole === "admin" || userRole === "auditor") && (
            <button onClick={() => setActiveTab("admin")} className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${activeTab === "admin" ? "bg-white text-orange-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
              ⚙️ Asignar Tareas
            </button>
          )}
        </div>
      </div>

      {activeTab === "global" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
            {/* Fila 1: Buscador (ocupa 2) + Selector (ocupa 1) + Escanear (ocupa 1) */}
            <div className="flex gap-2 sm:col-span-2">
              <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") buscar(); }}
                placeholder="Código, ubicación…" className={INP + " uppercase"} />
              <button onClick={() => buscar()} disabled={loading}
                className="px-4 bg-blue-600 text-white rounded-lg font-bold disabled:opacity-50">🔍</button>
            </div>
            
            <select 
              value={filtroOrg} 
              onChange={(e) => setFiltroOrg(e.target.value)}
              className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white outline-none focus:border-blue-500 font-bold text-slate-700"
            >
              <option value="todos">🏢 Todos los almacenes</option>
              {orgCodesUnicos.map(code => (
                <option key={code} value={code}>{code}</option>
              ))}
            </select>
            <button onClick={() => startScanner("search")} className="px-3 py-2 bg-slate-800 text-white rounded-lg font-bold text-sm">📷 Escanear</button>

            {/* Fila 2: Acciones principales */}
            <button onClick={loadReorder} disabled={loading} className="px-3 py-2 bg-amber-500 text-white rounded-lg font-bold text-sm disabled:opacity-50">⚠️ Reorden</button>
            <button onClick={() => setFindingOpen(true)} className="px-3 py-2 bg-cyan-500 text-white rounded-lg font-bold text-sm">➕ Hallazgo</button>
            <div className="flex rounded-lg overflow-hidden">
              <button onClick={exportarPantalla} title="Exportar solo lo que está en pantalla (con filtros)" className="flex-1 px-2 py-2 bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition border-r border-emerald-500">
                📥 Excel Pantalla
              </button>
              <button onClick={exportarTodo} disabled={loading} title="Exportar todo el inventario real (sin filtros)" className="flex-1 px-2 py-2 bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 transition disabled:opacity-50 disabled:cursor-not-allowed">
                🌍 Excel Global
              </button>
            </div>
            
            {/* Fila 3: Sync (ocupa todo el ancho en móvil, 4 columnas en PC) */}
            <button onClick={syncStock} disabled={syncing} title="Cruza archivos de Drive contra el maestro"
              className="px-3 py-2 bg-slate-900 text-white rounded-lg font-bold text-sm disabled:opacity-50 sm:col-span-2 lg:col-span-4">
              {syncing ? "Sincronizando…" : "🔄 Sincronizar todo"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={() => setHistorialOpen(true)} className="px-4 py-2 text-sm font-bold bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition shadow-md">
              📋 Ver Historial Completo
            </button>
          </div>

          {reorderMode && (
            <div className="bg-amber-100 border-2 border-amber-400 rounded-lg p-3 flex justify-between items-center">
              <span className="font-bold text-amber-900">⚠️ VISTA: PUNTO DE REORDEN</span>
              <button onClick={() => setReorderMode(false)} className="text-amber-700 font-bold">✕</button>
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
                      <th onClick={() => sortInv(0)} className="p-2 text-left cursor-pointer hover:bg-slate-700">Ubicación ⇅</th>
                      <th onClick={() => sortInv(1)} className="p-2 text-left cursor-pointer hover:bg-slate-700">Org ⇅</th>
                      <th onClick={() => sortInv(2)} className="p-2 text-left cursor-pointer hover:bg-slate-700">Código ⇅</th>
                      <th onClick={() => sortInv(3)} className="p-2 text-left cursor-pointer hover:bg-slate-700">Descripción ⇅</th>
                      <th onClick={() => sortInv(4)} className="p-2 text-left cursor-pointer hover:bg-slate-700">ERP ⇅</th>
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
                      const pending = pendingUpdates[item.rowIndex]?.quantity ?? (item.cantidadFisica ?? '');
                      const valNum = Number(pending || 0);
                      const diff = valNum - item.cantidadERP;
                      return (
                        <tr key={item.rowIndex} className="border-b border-slate-100 hover:bg-blue-50">
                          <td className="p-2"><span className="bg-slate-800 text-white text-[10px] px-1.5 py-0.5 rounded">{item.locator}</span></td>
                          <td className="p-2 text-slate-500 text-[10px]">{item.orgCode}</td>
                          <td className="p-2 font-bold text-blue-600">{item.code}</td>
                          <td className="p-2 text-[11px]">{item.descripcion}</td>
                          <td className="p-2">{item.cantidadERP}</td>
                          <td className="p-2">
                            <input type="number" defaultValue={String(pending ?? '')}
                              onBlur={e => regInvChange(item.rowIndex, e.target.value)}
                              className="w-20 border border-blue-400 rounded px-2 py-1 text-sm" />
                          </td>
                          <td className="p-2">
                            {diff === 0 ? <span className="text-slate-400 text-xs">0</span>
                              : diff > 0 ? <span className="bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded text-xs">+{diff}</span>
                              : <span className="bg-red-100 text-red-800 font-bold px-2 py-0.5 rounded text-xs">{diff}</span>}
                          </td>
                          <td className="p-2 text-[11px] text-slate-600 font-medium truncate max-w-[130px]" title={item.modificadoPor || ""}>
                            {item.modificadoPor ? item.modificadoPor.split("@")[0] : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="p-2 text-[10px] text-slate-500 whitespace-nowrap">
                            {item.fechaCambio
                              ? new Date(item.fechaCambio).toLocaleString("es-MX", {
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "2-digit",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="p-2">
                            <button onClick={() => openTransfer(item)} title="Transferir"
                              className="px-2 py-1 border border-slate-300 rounded hover:bg-slate-50">🔀</button>
                          </td>
                          <td className="p-2">
                            <input type="date" defaultValue={item.fechaCaducidad || ''}
                              onBlur={e => regInvExpiry(item.rowIndex, e.target.value)}
                              className="w-36 border border-slate-300 rounded px-1 py-1 text-xs" />
                          </td>
                          <td className="p-2">
                            <select defaultValue={item.estado || ''}
                              onChange={e => regInvEstado(item.rowIndex, e.target.value)}
                              className="w-28 border border-slate-300 rounded px-1 py-1 text-xs bg-white">
                              <option value="">—</option>
                              <option value="Excelente">Excelente</option>
                              <option value="Bueno">Bueno</option>
                              <option value="Malo">Malo</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <input type="text" defaultValue={item.comentariosInv || ''}
                              onBlur={e => regInvComentario(item.rowIndex, e.target.value)}
                              placeholder="Comentarios…" className="w-40 border border-slate-300 rounded px-2 py-1 text-xs" />
                          </td>
                          <td className="p-2">
                            <button onClick={() => openPhotos(item.rowIndex)} title="Agregar fotos"
                              className="px-2 py-1 border border-blue-300 text-blue-600 rounded hover:bg-blue-50">📷</button>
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
            <button onClick={() => setChangesOpen(true)}
              className="fixed bottom-6 right-6 bg-green-600 text-white font-bold px-6 py-3 rounded-full shadow-lg hover:bg-green-700 z-40 flex items-center gap-2">
              🛒 Revisar <span className="bg-red-500 rounded-full px-2 py-0.5 text-xs">{pendingCount}</span>
            </button>
          )}
        </>
      )}

      {activeTab === "cuarentena" && (
        <Cuarentena />
      )}

      {activeTab === "reporte" && (
        <ReporteDiario />
      )}

      {activeTab === "mio" && (
        <MiInventario usuarioId={currentUserId} usuarioEmail={currentUserEmail} refreshTrigger={refreshTrigger} onDataChanged={() => setRefreshTrigger(prev => prev + 1)} />
      )}

      {activeTab === "admin" && (userRole === "admin" || userRole === "auditor") && (
        <AdminAsignar adminId={currentUserId} refreshTrigger={refreshTrigger} onDataChanged={() => setRefreshTrigger(prev => prev + 1)} />
      )}

      {/* MODALES */}
      {changesOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-5">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">📋 Cambios Pendientes</h2>
              <button onClick={() => setChangesOpen(false)} className="text-slate-500">✕</button>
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
              <button onClick={saveInvChanges} disabled={loading}
                className="bg-green-600 text-white font-bold py-3 rounded-lg disabled:opacity-50">✅ CONFIRMAR Y GUARDAR</button>
              <button onClick={() => sonnerToast("¿Descartar todos los cambios?", { action: { label: "Descartar", onClick: () => { setPendingUpdates({}); setChangesOpen(false); } } })}
                className="border border-red-300 text-red-600 font-semibold py-2 rounded-lg">🗑️ Descartar Todo</button>
            </div>
          </div>
        </div>
      )}

      {logsOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-slate-800 text-white px-5 py-3 flex justify-between items-center">
              <h3 className="font-bold">📜 {logsType.toUpperCase()}</h3>
              <button onClick={() => setLogsOpen(false)} className="text-white">✕</button>
            </div>
            <div className="flex-1 overflow-hidden flex flex-col">
              {logsData.rows.length === 0 ? (
                <p className="text-slate-400 text-center py-8">Sin registros</p>
              ) : (
                <TablaConFiltros headers={logsData.headers} rows={logsData.rows} />
              )}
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
            <input value={transferForm.nuevaUbicacion} onChange={e => setTransferForm(p => ({ ...p, nuevaUbicacion: e.target.value }))}
              placeholder="Ej: A-02-01" className={INP + " mb-3"} />
            <label className="block text-xs font-semibold mb-1">Cantidad</label>
            <input type="number" value={transferForm.nuevaCantidad} onChange={e => setTransferForm(p => ({ ...p, nuevaCantidad: parseFloat(e.target.value) || 0 }))}
              className={INP + " mb-4"} />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setTransferOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={submitTransfer} className="px-4 py-2 bg-slate-800 text-white rounded-lg font-bold">Confirmar</button>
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
              <button onClick={() => startScanner("manual")} className="px-3 border border-slate-300 rounded">📷</button>
            </div>
            <div className="relative mb-2">
              <input value={findingForm.description} onChange={e => setFindingForm(p => ({ ...p, description: e.target.value }))}
                placeholder="Descripción" className={INP + (buscandoDesc ? " pr-10 bg-slate-50" : "")} />
              {buscandoDesc && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-blue-600">
                  <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  <span className="text-[10px] font-bold uppercase">Buscando</span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input type="number" value={findingForm.quantity} onChange={e => setFindingForm(p => ({ ...p, quantity: e.target.value }))}
                placeholder="Cant" className={INP} />
              <input value={findingForm.organization} onChange={e => setFindingForm(p => ({ ...p, organization: e.target.value }))}
                placeholder="Org" className={INP} />
            </div>
            <input value={findingForm.location} onChange={e => setFindingForm(p => ({ ...p, location: e.target.value }))}
              placeholder="Ubicación" className={INP + " mb-4"} />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setFindingOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={submitManualFinding} className="px-4 py-2 bg-cyan-500 text-white rounded-lg font-bold">Guardar</button>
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
            <select value={photosOrigen} onChange={e => setPhotosOrigen(e.target.value as "inspeccion" | "registro")} className={INP + " mb-3 bg-white"}>
              <option value="inspeccion">🔍 Inspección Visual</option>
              <option value="registro">📦 Registro de Entrada</option>
            </select>
            {photosEstadoNuevo && (
              <div className="bg-amber-50 border border-amber-300 rounded p-2 mb-3 text-xs">
                ⚠️ Cambio de estado a <b>{photosEstadoNuevo}</b>: adjunta de <b>1 a 4 fotos</b> de evidencia.
              </div>
            )}
            <input ref={photosInputRef} type="file" accept="image/*" multiple style={{ display: "none" }}
              onChange={e => { handlePhotosInput(e.target.files); e.target.value = ""; }} />
            <div className="flex gap-2 mb-3">
              <button onClick={() => { photosInputRef.current?.setAttribute("capture", "camera"); photosInputRef.current?.click(); }}
                className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm">📷 Cámara</button>
              <button onClick={() => { photosInputRef.current?.removeAttribute("capture"); photosInputRef.current?.click(); }}
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-semibold text-sm">🖼️ Galería</button>
            </div>
            {photosFiles.length > 0 && (
              <div className="space-y-1 mb-3">
                {photosFiles.map(f => (
                  <div key={f.id} className="flex items-center gap-2 bg-slate-50 p-2 rounded text-xs">
                    <span>📷</span>
                    <span className="flex-1 truncate">{f.name}</span>
                    <button onClick={() => setPhotosFiles(prev => prev.filter(x => x.id !== f.id))} className="text-red-500">✕</button>
                  </div>
                ))}
              </div>
            )}
            <div className="bg-blue-50 border border-blue-200 rounded p-2 text-xs text-blue-700 mb-3">
              ℹ️ Las fotos se enviarán al chat de Telegram de Registro de Entradas y a Drive (N–Q).
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setPhotosOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={enviarFotos} disabled={loading || photosFiles.length === 0}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold disabled:opacity-50">📤 Enviar a Telegram</button>
            </div>
          </div>
        </div>
      )}

      {scannerOpen && (
        <EscanerInteligente 
          onScan={(text) => {
            if (scanContext === "search") {
              setSearchTerm(text);
              setTimeout(() => buscar(text), 150);
            } else if (scanContext === "manual") {
              setFindingForm(prev => ({ ...prev, code: text }));
              buscarDescripcionCatalogo(text);
            }
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

      <PanelHistorial abierto={historialOpen} onCerrar={() => setHistorialOpen(false)} />

      {/* OVERLAY DE CARGA GLOBAL */}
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

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] w-[90%] max-w-[360px] pointer-events-none">
          <div className={"rounded-xl px-4 py-3 font-semibold text-sm flex items-center gap-2 shadow-lg " +
            (toast.type === "success" ? "bg-green-50 text-green-800 border border-green-300"
              : toast.type === "error" ? "bg-red-50 text-red-800 border border-red-300"
              : "bg-blue-50 text-blue-800 border border-blue-300")}>
            <span>{toast.type === "success" ? "✅" : toast.type === "error" ? "⛔" : "ℹ️"}</span>
            <span>{toast.msg}</span>
          </div>
        </div>
      )}
    </div>
  );
}