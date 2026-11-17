import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { inventarioService, type TareaInventario, type ItemInventarioUsuario } from "../utils/inventarioService";
import { toast } from "sonner";
import { Html5Qrcode } from "html5-qrcode";
import { api } from "../utils/apiClient";
import { stockSupabaseService } from "../utils/stockSupabaseService";
import { EscanerInteligente } from "./EscanerInteligente";

interface Props {
  usuarioId: string;
  usuarioEmail: string;
  refreshTrigger?: number;
  onDataChanged?: () => void;
}

export function MiInventario({ usuarioId, usuarioEmail, refreshTrigger = 0, onDataChanged }: Props) {
  const [tareas, setTareas] = useState<TareaInventario[]>([]);
  const [historial, setHistorial] = useState<ItemInventarioUsuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingIds, setSavingIds] = useState<Set<number>>(new Set());
  
  const [stockIdMap, setStockIdMap] = useState<Record<number, number>>({});
  const [erpRealMap, setErpRealMap] = useState<Record<number, number>>({});
  const [descMap, setDescMap] = useState<Record<number, string>>({});
  
  const [editing, setEditing] = useState<Record<number, any>>({});
  const [pendingUpdates, setPendingUpdates] = useState<Record<number, any>>({});
  const [changesOpen, setChangesOpen] = useState(false);

  // Paginación
  const [pagina, setPagina] = useState(0);
  const LIMITE = 50; 
  const [hasMore, setHasMore] = useState(true);

  // Filtros y Herramientas
  const [filtroUbicacion, setFiltroUbicacion] = useState<string>("");
  const [busqueda, setBusqueda] = useState("");
  
  // Estados de Modales y Scanner
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanContext, setScanContext] = useState<"search" | "hallazgo">("search");
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const [findingOpen, setFindingOpen] = useState(false);
  const [findingForm, setFindingForm] = useState({ code: "", description: "", quantity: "1", organization: "", location: "" });
  const [buscandoDesc, setBuscandoDesc] = useState(false);
  
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferItem, setTransferItem] = useState<TareaInventario | null>(null);
  const [transferForm, setTransferForm] = useState({ nuevaUbicacion: "", nuevaCantidad: 0 });

  // Modal Editar Historial
  const [editHistOpen, setEditHistOpen] = useState(false);
  const [editHistItem, setEditHistItem] = useState<ItemInventarioUsuario | null>(null);
  const [editHistForm, setEditHistForm] = useState({ cantidad: "", comentarios: "" });

  // Fotos y Checkbox
  const [photosOpen, setPhotosOpen] = useState(false);
  const [photosItem, setPhotosItem] = useState<TareaInventario | null>(null);
  const [photosFiles, setPhotosFiles] = useState<{ id: string; name: string; data: string; mimeType: string }[]>([]);
  const [photosOrigen, setPhotosOrigen] = useState<"inspeccion" | "registro">("inspeccion");
  const photosInputRef = useRef<HTMLInputElement>(null);
  const [checkFamiliar, setCheckFamiliar] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (usuarioId && usuarioId !== "uid-desconocido") cargarInicial();
  }, [usuarioId, refreshTrigger]);

  const cargarInicial = async () => {
    setLoading(true);
    try {
      const { data: tareasData } = await supabase
        .from('tareas_inventario')
        .select('*')
        .eq('usuario_id', usuarioId)
        .eq('estado', 'PENDIENTE')
        .order('locator_sugerido', { ascending: true })
        .range(0, LIMITE - 1);

      const { data: histData } = await supabase
        .from('inventario_usuario')
        .select('*')
        .eq('usuario_id', usuarioId)
        .order('updated_at', { ascending: false })
        .limit(20);

      setTareas(tareasData || []);
      setHistorial(histData || []);
      setHasMore((tareasData?.length || 0) === LIMITE);
      setPagina(1);

      if (tareasData) cargarDatosReales(tareasData);
    } catch (error) {
      console.error(error);
      toast.error("Error al cargar");
    } finally {
      setLoading(false);
    }
  };

  const cargarDatosReales = async (lista: TareaInventario[]) => {
    if (lista.length === 0) return;

    const nuevosErp: Record<number, number> = {};
    const nuevosStockId: Record<number, number> = {};
    const nuevasDesc: Record<number, string> = {};

    try {
      const codigosUnicos = Array.from(new Set(lista.map(t => t.item_code).filter(Boolean)));
      if (codigosUnicos.length === 0) return;

      const { data, error } = await supabase
        .from('stock_almacen')
        .select('id, quantity, description, cantidad, code, locator, organization_code')
        .in('code', codigosUnicos);

      if (error) throw error;

      const tareasFantasma: number[] = [];
      const nuevoEditing: Record<number, any> = {};

      lista.forEach(t => {
        const matchExacto = data?.find(d => 
          d.code === t.item_code && 
          d.locator === t.locator_sugerido && 
          d.organization_code === t.organization_code
        );

        const existeCodigoEnStock = data?.some(d => d.code === t.item_code);
        
        if (!existeCodigoEnStock) {
          tareasFantasma.push(t.id);
          return;
        }

        let descReal = matchExacto?.description;
        if (!descReal && data) {
          const matchGlobal = data.find(d => d.code === t.item_code && d.description);
          if (matchGlobal) descReal = matchGlobal.description;
        }

        if (matchExacto) {
          nuevosErp[t.id] = Number(matchExacto.quantity) || 0;
          nuevosStockId[t.id] = matchExacto.id;
          nuevasDesc[t.id] = descReal || t.item_descripcion;
          nuevoEditing[t.id] = { cantidad: String(matchExacto.cantidad ?? matchExacto.quantity ?? 0) };
        } else {
          const matchGlobal = data?.find(d => d.code === t.item_code);
          if (matchGlobal) {
            nuevosErp[t.id] = Number(matchGlobal.quantity) || 0;
            nuevosStockId[t.id] = matchGlobal.id;
            nuevasDesc[t.id] = descReal || t.item_descripcion;
            nuevoEditing[t.id] = { cantidad: String(matchGlobal.cantidad ?? matchGlobal.quantity ?? 0) };
          } else {
            nuevosErp[t.id] = t.cantidad_erp || 0;
            nuevasDesc[t.id] = descReal || t.item_descripcion;
          }
        }
      });

      if (Object.keys(nuevoEditing).length > 0) {
        setEditing(prev => ({ ...prev, ...nuevoEditing }));
      }

      if (tareasFantasma.length > 0) {
        await supabase.from('tareas_inventario').delete().in('id', tareasFantasma);
        setTareas(prev => prev.filter(t => !tareasFantasma.includes(t.id)));
      }

      setErpRealMap(prev => ({ ...prev, ...nuevosErp }));
      setStockIdMap(prev => ({ ...prev, ...nuevosStockId }));
      setDescMap(prev => ({ ...prev, ...nuevasDesc }));

    } catch (e) {
      console.error("Error cargando datos reales:", e);
      lista.forEach(t => {
        nuevosErp[t.id] = t.cantidad_erp || 0;
        nuevasDesc[t.id] = t.item_descripcion;
      });
      setErpRealMap(prev => ({ ...prev, ...nuevosErp }));
      setDescMap(prev => ({ ...prev, ...nuevasDesc }));
    }
  };

  const cargarMas = async () => {
    if (!hasMore || loading) return;
    setLoading(true);
    const from = pagina * LIMITE;
    const { data } = await supabase.from('tareas_inventario').select('*').eq('usuario_id', usuarioId).eq('estado', 'PENDIENTE').order('locator_sugerido', { ascending: true }).range(from, from + LIMITE - 1);
    if (data) {
      setTareas(prev => [...prev, ...data]);
      setHasMore(data.length === LIMITE);
      setPagina(prev => prev + 1);
      cargarDatosReales(data);
    }
    setLoading(false);
  };

  const startScanner = (ctx: "search" | "hallazgo") => {
    setScanContext(ctx);
    setScannerOpen(true);
  };

  const stopScanner = () => setScannerOpen(false);

  const buscarDescripcionCatalogo = async (codigo: string) => {
    const limpio = codigo.trim().toUpperCase();
    if (!limpio) return;
    setBuscandoDesc(true);
    try {
      const { data } = await supabase
        .from("catalogo_hallazgos")
        .select("description")
        .eq("code", limpio)
        .maybeSingle();
      
      if (data && data.description) {
        setFindingForm(prev => ({ ...prev, description: data.description }));
      }

      const { data: cuarentena } = await supabase
        .from('cuarentena_stock')
        .select('locator_origen')
        .eq('code', limpio)
        .eq('estado', 'CUARENTENA')
        .limit(1);

      if (cuarentena && cuarentena.length > 0) {
        toast.info(`⚠️ Este código está en cuarentena en ${cuarentena[0].locator_origen}. Ve a la pestaña Cuarentena para recuperarlo.`);
      }
    } catch (e) {
      console.warn("No se encontró en catálogo", e);
    } finally {
      setBuscandoDesc(false);
    }
  };

  const submitHallazgo = async () => {
    try {
      const codeUpper = findingForm.code.trim().toUpperCase();
      if (!codeUpper) return toast.error("Ingresa un código");

      const { data: enCuarentena } = await supabase
        .from('cuarentena_stock')
        .select('locator_origen')
        .eq('code', codeUpper)
        .eq('estado', 'CUARENTENA')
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
        ubicacion: findingForm.location,
        organizacion: findingForm.organization,
        responsable: usuarioEmail,
      });
      toast.success("✅ Hallazgo registrado");
      setFindingOpen(false);
      setFindingForm({ code: "", description: "", quantity: "1", organization: "", location: "" });
      onDataChanged?.();
    } catch (e) { toast.error("Error al guardar hallazgo"); }
  };

  const cargarReorden = async () => {
    setLoading(true);
    try {
      const res = await api<{ success: boolean; results?: any[] }>("getReorderItems", { userEmail: usuarioEmail });
      if (res.success && res.results) {
        const fakeTareas: TareaInventario[] = res.results.map((r: any, idx: number) => ({
            id: -idx, usuario_id: usuarioId, usuario_email: usuarioEmail,
            item_code: r.code, item_descripcion: r.descripcion, locator_sugerido: r.locator,
            organization_code: r.orgCode, cantidad_erp: r.cantidadERP, estado: "PENDIENTE",
            creado_por: "reorden", created_at: new Date().toISOString(), updated_at: new Date().toISOString()
        }));
        setTareas(fakeTareas);
        setHasMore(false);
        toast.info("Modo Reorden activado");
      }
    } catch (e) { toast.error("Error al cargar reorden"); }
    finally { setLoading(false); }
  };

  const regInvChange = (tareaId: number, val: string) => {
    const newQty = val === '' ? '' : parseFloat(val);
    const tarea = tareas.find(t => t.id === tareaId);
    if (!tarea) return;

    setPendingUpdates(prev => {
      const copy = { ...prev };
      if (newQty === '') delete copy[tareaId];
      else {
        copy[tareaId] = { 
          tarea, 
          cantidad_fisica: newQty,
          form: editing[tareaId] || {} 
        };
      }
      return copy;
    });
  };

  const saveInvChanges = async () => {
    if (Object.keys(pendingUpdates).length === 0) return;
    setLoading(true);
    
    try {
      const promesas = Object.values(pendingUpdates).map(async (update: any) => {
        const { tarea, cantidad_fisica } = update;
        const form = editing[tarea.id] || update.form || {};
        const erpReal = erpRealMap[tarea.id] ?? tarea.cantidad_erp ?? 0;
        const stockId = stockIdMap[tarea.id];
        const descReal = descMap[tarea.id] || tarea.item_descripcion;

        await inventarioService.guardarConteo({
            tarea_id: tarea.id, usuario_id: usuarioId, usuario_email: usuarioEmail,
            item_code: tarea.item_code, item_descripcion: descReal,
            locator: tarea.locator_sugerido, organization_code: tarea.organization_code,
            cantidad_fisica, cantidad_erp_snapshot: erpReal,
            fecha_caducidad: form.fecha || null, estado: form.estado || null, comentarios: form.comentarios || null,
            ordenado_familia: checkFamiliar[tarea.id] || false,
        });

        if (stockId) {
          const updateStock: Record<string, any> = { cantidad: cantidad_fisica, modificado_por: usuarioEmail, fecha_cambio: new Date().toISOString() };
          if (form.fecha) updateStock.fecha_caducidad = form.fecha;
          if (form.estado) updateStock.estado = form.estado;
          if (form.comentarios) updateStock.comentarios = form.comentarios;
          await supabase.from('stock_almacen').update(updateStock).eq('id', stockId);
        }
        
        await supabase.from('historial_stock').insert([{
            code: tarea.item_code, description: descReal, locator: tarea.locator_sugerido,
            organization_code: tarea.organization_code, cantidad_anterior: erpReal,
            cantidad_nueva: cantidad_fisica, responsable: usuarioEmail, fecha_cambio: new Date().toISOString()
        }]);
      });

      await Promise.all(promesas);
      toast.success(`✅ ${promesas.length} tareas guardadas correctamente`);
      
      setTareas(prev => prev.filter(t => !pendingUpdates[t.id]));
      setPendingUpdates({});
      setChangesOpen(false);
      onDataChanged?.();
    } catch (error) {
      console.error(error);
      toast.error("Error al guardar algunas tareas");
    } finally {
      setLoading(false);
    }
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
      if (photosFiles.length + newFiles.length >= 4) { toast.error("Máximo 4 fotos"); break; }
      try {
        const compressed = await compressFile(f);
        const data = compressed.includes(',') ? compressed.split(',')[1] : compressed;
        newFiles.push({ id: Date.now() + Math.random() + "", name: f.name || "foto.jpg", data, mimeType: "image/jpeg" });
      } catch { /* ignore */ }
    }
    setPhotosFiles(prev => [...prev, ...newFiles]);
  };

  const openPhotos = (tarea: TareaInventario) => {
    setPhotosItem(tarea);
    setPhotosFiles([]);
    setPhotosOrigen("inspeccion");
    setPhotosOpen(true);
  };

  const enviarFotos = async () => {
    if (!photosItem || photosFiles.length === 0) { toast.error("Agrega al menos una foto"); return; }
    setLoading(true);
    try {
      const payload = {
        rowIndex: stockIdMap[photosItem.id],
        code: photosItem.item_code, locator: photosItem.locator_sugerido, orgCode: photosItem.organization_code,
        descripcion: descMap[photosItem.id] || photosItem.item_descripcion,
        cantidadERP: erpRealMap[photosItem.id] ?? photosItem.cantidad_erp,
        cantidadFisica: editing[photosItem.id]?.cantidad ?? photosItem.cantidad_erp,
        fechaCaducidad: editing[photosItem.id]?.fecha || '',
        estado: editing[photosItem.id]?.estado || '',
        comentariosInv: editing[photosItem.id]?.comentarios || '', origen: photosOrigen,
        fotos: photosFiles.map(f => ({ name: f.name, mimeType: f.mimeType, data: f.data })),
        userEmail: usuarioEmail,
      };
      const res = await api<{ success: boolean; message?: string }>("subirFotosInventario", payload);
      if (res.success) {
        toast.success(res.message || "Fotos enviadas");
        setPhotosOpen(false);
      } else toast.error(res.message || "Error");
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const guardarTarea = async (tarea: TareaInventario) => {
    if (tarea.id < 0) return toast.error("No se puede guardar en modo Reorden");
    
    const form = editing[tarea.id] || {};
    const erpReal = erpRealMap[tarea.id] ?? tarea.cantidad_erp ?? 0;
    const stockId = stockIdMap[tarea.id];
    const cantidadStr = form.cantidad ?? String(erpReal);
    const descReal = descMap[tarea.id] || tarea.item_descripcion;

    if (cantidadStr === "") return toast.error("Ingresa cantidad");
    
    const nuevoHistorial: any = {
        id: Date.now(), usuario_id: usuarioId, usuario_email: usuarioEmail,
        item_code: tarea.item_code, item_descripcion: descReal,
        locator: tarea.locator_sugerido, organization_code: tarea.organization_code,
        cantidad_fisica: parseFloat(cantidadStr), cantidad_erp_snapshot: erpReal,
        fecha_caducidad: form.fecha || null, estado: form.estado || null,
        comentarios: form.comentarios || null, tarea_id: tarea.id,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };

    setTareas(prev => prev.filter(t => t.id !== tarea.id));
    setHistorial(prev => [nuevoHistorial, ...prev]);
    setSavingIds(prev => new Set(prev).add(tarea.id));

    try {
        await inventarioService.guardarConteo({
            tarea_id: tarea.id, usuario_id: usuarioId, usuario_email: usuarioEmail,
            item_code: tarea.item_code, item_descripcion: descReal,
            locator: tarea.locator_sugerido, organization_code: tarea.organization_code,
            cantidad_fisica: parseFloat(cantidadStr), cantidad_erp_snapshot: erpReal,
            fecha_caducidad: form.fecha || null, estado: form.estado || null, comentarios: form.comentarios || null,
            ordenado_familia: checkFamiliar[tarea.id] || false,
        });

        if (stockId) {
          const updateStock: Record<string, any> = { cantidad: parseFloat(cantidadStr), modificado_por: usuarioEmail, fecha_cambio: new Date().toISOString() };
          if (form.fecha) updateStock.fecha_caducidad = form.fecha;
          if (form.estado) updateStock.estado = form.estado;
          if (form.comentarios) updateStock.comentarios = form.comentarios;
          await supabase.from('stock_almacen').update(updateStock).eq('id', stockId);
        }
        
        await supabase.from('historial_stock').insert([{
            code: tarea.item_code, description: descReal, locator: tarea.locator_sugerido,
            organization_code: tarea.organization_code, cantidad_anterior: erpReal,
            cantidad_nueva: parseFloat(cantidadStr), responsable: usuarioEmail, fecha_cambio: new Date().toISOString()
        }]);

        toast.success(`✅ ${tarea.item_code} guardado`);
        onDataChanged?.();
    } catch (error) {
        console.error(error);
        toast.error("Error en segundo plano");
    } finally {
        setSavingIds(prev => { const n = new Set(prev); n.delete(tarea.id); return n; });
    }
  };

  const openTransfer = (t: TareaInventario) => {
    setTransferItem(t);
    setTransferForm({ nuevaUbicacion: "", nuevaCantidad: erpRealMap[t.id] ?? t.cantidad_erp ?? 0 });
    setTransferOpen(true);
  };

  const submitTransfer = async () => {
    if (!transferItem) return;
    const destino = transferForm.nuevaUbicacion.trim().toUpperCase();
    const cantTransferir = Number(transferForm.nuevaCantidad) || 0;

    if (!destino || cantTransferir <= 0) {
      toast.error("Ingresa destino y cantidad válidos");
      return;
    }

    try {
      const erpOrigen = erpRealMap[transferItem.id] ?? transferItem.cantidad_erp ?? 0;
      const cantidadActualOrigen = editing[transferItem.id]?.cantidad !== undefined
        ? Number(editing[transferItem.id].cantidad)
        : erpOrigen;
      const restanteOrigen = cantidadActualOrigen - cantTransferir;
      const descReal = descMap[transferItem.id] || transferItem.item_descripcion;
      const stockId = stockIdMap[transferItem.id];

      // 1. Registrar en tabla transferencias
      const { error: errTrans } = await supabase.from('transferencias').insert([{
        code: transferItem.item_code,
        description: descReal,
        uom: "",
        quantity: erpOrigen,
        locator: transferItem.locator_sugerido,
        organization_code: transferItem.organization_code,
        ubicacion_nueva: destino,
        cantidad: cantTransferir,
        responsable: usuarioEmail,
        fecha_cambio: new Date().toISOString(),
      }]);
      if (errTrans) throw errTrans;

      // 2. Actualizar stock_almacen (parcial vs total)
      if (restanteOrigen <= 0) {
        if (stockId) {
          const { error: stockErr } = await supabase
            .from('stock_almacen')
            .update({
              locator: destino,
              cantidad: cantTransferir,
              fecha_cambio: new Date().toISOString(),
            })
            .eq('id', stockId);
          if (stockErr) throw stockErr;
        }
      } else {
        if (stockId) {
          const { error: errOrigen } = await supabase
            .from('stock_almacen')
            .update({
              cantidad: restanteOrigen,
              fecha_cambio: new Date().toISOString(),
            })
            .eq('id', stockId);
          if (errOrigen) throw errOrigen;
        }

        const { data: existenteDestino } = await supabase
          .from('stock_almacen')
          .select('id, cantidad')
          .match({
            code: transferItem.item_code,
            locator: destino,
            organization_code: transferItem.organization_code,
          })
          .maybeSingle();

        if (existenteDestino) {
          const { error: errDest } = await supabase
            .from('stock_almacen')
            .update({
              cantidad: (Number(existenteDestino.cantidad) || 0) + cantTransferir,
              fecha_cambio: new Date().toISOString(),
            })
            .eq('id', existenteDestino.id);
          if (errDest) throw errDest;
        } else {
          const { error: errIns } = await supabase.from('stock_almacen').insert([{
            code: transferItem.item_code,
            description: descReal,
            uom: "",
            quantity: 0,
            cantidad: cantTransferir,
            locator: destino,
            organization_code: transferItem.organization_code,
            fecha_cambio: new Date().toISOString(),
          }]);
          if (errIns) throw errIns;
        }
      }

      // 3. Registrar en historial_stock
      await supabase.from('historial_stock').insert([{
        code: transferItem.item_code,
        description: descReal,
        locator: transferItem.locator_sugerido,
        organization_code: transferItem.organization_code,
        cantidad_anterior: cantidadActualOrigen,
        cantidad_nueva: Math.max(0, restanteOrigen),
        responsable: usuarioEmail,
        fecha_cambio: new Date().toISOString(),
      }]);

      // 4. Registrar conteo y completar tarea
      await inventarioService.guardarConteo({
        tarea_id: transferItem.id,
        usuario_id: usuarioId,
        usuario_email: usuarioEmail,
        item_code: transferItem.item_code,
        item_descripcion: descReal,
        locator: restanteOrigen <= 0 ? destino : transferItem.locator_sugerido,
        organization_code: transferItem.organization_code,
        cantidad_fisica: restanteOrigen <= 0 ? cantTransferir : restanteOrigen,
        cantidad_erp_snapshot: erpOrigen,
        comentarios: restanteOrigen <= 0
          ? `Transferencia total (${cantTransferir}) a ${destino}`
          : `Transferencia parcial (${cantTransferir}) a ${destino}; quedan ${restanteOrigen} en ${transferItem.locator_sugerido}`,
        ordenado_familia: checkFamiliar[transferItem.id] || false,
      });

      toast.success("✅ Transferencia registrada");
      setTransferOpen(false);
      setTareas(prev => prev.filter(t => t.id !== transferItem.id));
      onDataChanged?.();
    } catch (e) {
      console.error(e);
      toast.error("Error al transferir: " + (e as Error).message);
    }
  };

  const openEditHist = (item: ItemInventarioUsuario) => {
    setEditHistItem(item);
    setEditHistForm({ cantidad: String(item.cantidad_fisica), comentarios: item.comentarios || "" });
    setEditHistOpen(true);
  };

  const saveEditHist = async () => {
    if (!editHistItem) return;
    try {
        await inventarioService.guardarConteo({
            tarea_id: editHistItem.tarea_id || 0, usuario_id: usuarioId, usuario_email: usuarioEmail,
            item_code: editHistItem.item_code, item_descripcion: editHistItem.item_descripcion,
            locator: editHistItem.locator, organization_code: editHistItem.organization_code,
            cantidad_fisica: parseFloat(editHistForm.cantidad), cantidad_erp_snapshot: editHistItem.cantidad_erp_snapshot,
            comentarios: editHistForm.comentarios,
        });
        setHistorial(prev => prev.map(h => h.id === editHistItem.id ? { ...h, cantidad_fisica: parseFloat(editHistForm.cantidad), comentarios: editHistForm.comentarios, updated_at: new Date().toISOString() } : h));
        toast.success("✅ Historial actualizado");
        setEditHistOpen(false);
        onDataChanged?.();
    } catch (e) { toast.error("Error al actualizar"); }
  };

  const deleteHist = (item: ItemInventarioUsuario) => {
    toast("¿Eliminar este registro?", {
      action: {
        label: "Eliminar",
        onClick: () => void deleteHistConfirmado(item),
      },
    });
  };

  const deleteHistConfirmado = async (item: ItemInventarioUsuario) => {
    try {
        await supabase.from('inventario_usuario').delete().eq('id', item.id);
        setHistorial(prev => prev.filter(h => h.id !== item.id));
        toast.success("Registro eliminado");
        onDataChanged?.();
    } catch (e) { toast.error("Error al eliminar"); }
  };

  const tareasFiltradas = tareas.filter(t => {
    const matchUbicacion = filtroUbicacion ? t.locator_sugerido === filtroUbicacion : true;
    const matchBusqueda = busqueda ? (t.item_code.toLowerCase().includes(busqueda.toLowerCase()) || (descMap[t.id] || t.item_descripcion).toLowerCase().includes(busqueda.toLowerCase())) : true;
    return matchUbicacion && matchBusqueda;
  });

  const ubicaciones = Array.from(new Set(tareas.map(t => t.locator_sugerido))).sort();

  if (loading && tareas.length === 0) return <div className="p-10 text-center">Cargando...</div>;

  return (
    <div className="space-y-4">
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-wrap gap-2 items-center justify-between">
        <div className="flex gap-2 flex-1 min-w-[200px]">
            <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar código o descripción..." className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500" />
            <button onClick={() => startScanner("search")} className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-sm font-bold">📷</button>
        </div>
        <div className="flex gap-2 overflow-x-auto">
             <select value={filtroUbicacion} onChange={e => setFiltroUbicacion(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white font-semibold">
                <option value="">Todas ({tareas.length})</option>
                {ubicaciones.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
            <button onClick={cargarReorden} className="px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-bold whitespace-nowrap">⚠️ Reorden</button>
            <button onClick={() => setFindingOpen(true)} className="px-3 py-1.5 bg-cyan-500 text-white rounded-lg text-sm font-bold whitespace-nowrap">➕ Hallazgo</button>
            <button onClick={() => window.location.reload()} className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-sm font-bold whitespace-nowrap">🔄 Sync</button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
            <table className="min-w-[1200px] w-full text-xs text-left">
                <thead className="bg-slate-800 text-white uppercase">
                    <tr>
                        <th className="p-2">Ubicación</th><th className="p-2">Org</th><th className="p-2">Código</th>
                        <th className="p-2">Descripción</th><th className="p-2 w-20">ERP</th><th className="p-2 w-24">Físico</th>
                        <th className="p-2 w-16">Dif</th><th className="p-2 w-24">Acción</th><th className="p-2 min-w-[120px]">Caducidad</th>
                        <th className="p-2 min-w-[100px]">Estado</th><th className="p-2 min-w-[150px]">Comentarios</th><th className="p-2">Fotos</th>
                    </tr>
                </thead>
                <tbody>
                    {tareasFiltradas.map(t => {
                        const erp = erpRealMap[t.id] ?? t.cantidad_erp ?? 0;
                        const fisico = editing[t.id]?.cantidad !== undefined ? Number(editing[t.id].cantidad) : erp;
                        const diff = fisico - erp;
                        const isSaving = savingIds.has(t.id);
                        const desc = descMap[t.id] || t.item_descripcion;
                        return (
                            <tr key={t.id} className="border-b border-slate-100 hover:bg-blue-50 transition-colors">
                                <td className="p-2 font-bold text-slate-700">{t.locator_sugerido}</td>
                                <td className="p-2 text-slate-500">{t.organization_code}</td>
                                <td className="p-2 font-mono text-blue-600">{t.item_code}</td>
                                <td className="p-2 text-slate-600 max-w-[200px] truncate" title={desc}>{desc}</td>
                                <td className="p-2 text-slate-500">{erp}</td>
                                <td className="p-2">
                                  <input 
                                    type="number" 
                                    value={editing[t.id]?.cantidad ?? String(erp)} 
                                    onChange={e => {
                                      setEditing({...editing, [t.id]: {...editing[t.id], cantidad: e.target.value}});
                                      regInvChange(t.id, e.target.value);
                                    }} 
                                    className="w-full border border-blue-300 rounded px-1 py-0.5 text-sm font-bold text-blue-700" 
                                  />
                                </td>
                                <td className={`p-2 font-bold text-center ${diff === 0 ? 'text-slate-400' : diff > 0 ? 'text-green-600' : 'text-red-600'}`}>{diff > 0 ? `+${diff}` : diff}</td>
                                <td className="p-2 flex gap-1">
                                    <button onClick={() => openTransfer(t)} className="px-2 py-1 border border-slate-300 rounded hover:bg-slate-50 text-xs">🔀</button>
                                    <button onClick={() => guardarTarea(t)} disabled={isSaving} className={`px-2 py-1 rounded text-white font-bold text-xs ${isSaving ? 'bg-slate-400' : 'bg-green-600 hover:bg-green-700'}`}>
                                      {pendingUpdates[t.id] ? '⏳' : (isSaving ? '...' : '💾')}
                                    </button>
                                </td>
                                <td className="p-2"><input type="date" defaultValue={editing[t.id]?.fecha || ""} onBlur={e => setEditing({...editing, [t.id]: {...editing[t.id], fecha: e.target.value}})} className="w-full border border-slate-300 rounded px-1 py-0.5 text-xs" /></td>
                                <td className="p-2">
                                    <select defaultValue={editing[t.id]?.estado || ""} onChange={e => setEditing({...editing, [t.id]: {...editing[t.id], estado: e.target.value}})} className="w-full border border-slate-300 rounded px-1 py-0.5 text-xs bg-white">
                                        <option value="">—</option><option value="Excelente">Excelente</option><option value="Bueno">Bueno</option><option value="Malo">Malo</option>
                                    </select>
                                </td>
                                <td className="p-2"><input type="text" defaultValue={editing[t.id]?.comentarios || ""} onBlur={e => setEditing({...editing, [t.id]: {...editing[t.id], comentarios: e.target.value}})} placeholder="Comentarios..." className="w-full border border-slate-300 rounded px-1 py-0.5 text-xs" /></td>
                                <td className="p-2">
                                    <div className="flex items-center gap-2">
                                        <button onClick={() => openPhotos(t)} className="px-2 py-1 border border-blue-300 text-blue-600 rounded hover:bg-blue-50 text-xs">📷</button>
                                        <label className="flex items-center gap-1 text-[10px] text-slate-500 font-bold cursor-pointer">
                                            <input type="checkbox" checked={checkFamiliar[t.id] || false} onChange={e => setCheckFamiliar({...checkFamiliar, [t.id]: e.target.checked})} className="w-3 h-3" />
                                            Ordenado
                                        </label>
                                    </div>
                                </td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
            {hasMore && (
                <div className="p-4 text-center bg-slate-50 border-t">
                    <button onClick={cargarMas} disabled={loading} className="px-6 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-100">
                        {loading ? 'Cargando...' : 'Cargar más tareas'}
                    </button>
                </div>
            )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <h3 className="font-bold text-slate-700 mb-2 text-sm">✅ Historial Reciente (Sesión)</h3>
        <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-600 uppercase">
                    <tr>
                        <th className="p-2">Código</th><th className="p-2">Descripción</th><th className="p-2">Ubicación</th>
                        <th className="p-2">Físico</th><th className="p-2">Comentarios</th><th className="p-2">Fecha</th><th className="p-2">Acciones</th>
                    </tr>
                </thead>
                <tbody>
                    {historial.slice(0, 10).map(h => (
                        <tr key={h.id} className="border-b border-slate-50 hover:bg-slate-50">
                            <td className="p-2 font-bold text-blue-600">{h.item_code}</td>
                            <td className="p-2 text-slate-600 truncate max-w-[150px]" title={h.item_descripcion}>{h.item_descripcion}</td>
                            <td className="p-2 text-slate-500">{h.locator}</td>
                            <td className="p-2 font-bold">{h.cantidad_fisica}</td>
                            <td className="p-2 text-slate-500 truncate max-w-[100px]">{h.comentarios || "-"}</td>
                            <td className="p-2 text-slate-400">{new Date(h.updated_at).toLocaleDateString()}</td>
                            <td className="p-2 flex gap-1">
                                <button onClick={() => openEditHist(h)} className="text-amber-600 hover:text-amber-800">✏️</button>
                                <button onClick={() => deleteHist(h)} className="text-red-600 hover:text-red-800">🗑️</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
      </div>

      {findingOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">➕ Registrar Hallazgo</h3>
            <div className="flex gap-2 mb-2">
              <input 
                value={findingForm.code} 
                onChange={e => setFindingForm(p => ({ ...p, code: e.target.value }))} 
                onBlur={e => buscarDescripcionCatalogo(e.target.value)}
                placeholder="Código" 
                className="flex-1 border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none uppercase" 
              />
              <button onClick={() => startScanner("hallazgo")} className="px-3 border border-slate-300 rounded">📷</button>
            </div>
            <div className="relative mb-2">
              <input value={findingForm.description} onChange={e => setFindingForm(p => ({ ...p, description: e.target.value }))} 
                placeholder="Descripción" 
                className={"w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none " + (buscandoDesc ? "pr-24 bg-slate-50" : "")} />
              {buscandoDesc && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 text-blue-600">
                  <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  <span className="text-[10px] font-bold uppercase">Buscando</span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input type="number" value={findingForm.quantity} onChange={e => setFindingForm(p => ({ ...p, quantity: e.target.value }))} placeholder="Cant" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none" />
              <input value={findingForm.organization} onChange={e => setFindingForm(p => ({ ...p, organization: e.target.value }))} placeholder="Org" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none" />
            </div>
            <input value={findingForm.location} onChange={e => setFindingForm(p => ({ ...p, location: e.target.value }))} placeholder="Ubicación" className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setFindingOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={submitHallazgo} className="px-4 py-2 bg-cyan-500 text-white rounded-lg font-bold">Guardar</button>
            </div>
          </div>
        </div>
      )}

      {transferOpen && transferItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">🔀 Transferir Material</h3>
            <div className="bg-slate-50 p-3 rounded mb-3">
              <div className="font-bold text-blue-600">{transferItem.item_code}</div>
              <div className="text-xs text-slate-500">{descMap[transferItem.id] || transferItem.item_descripcion}</div>
            </div>
            <label className="block text-xs font-semibold mb-1">Destino</label>
            <input value={transferForm.nuevaUbicacion} onChange={e => setTransferForm(p => ({ ...p, nuevaUbicacion: e.target.value }))} placeholder="Ej: A-02-01" className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3 uppercase" />
            <label className="block text-xs font-semibold mb-1">Cantidad</label>
            <input type="number" value={transferForm.nuevaCantidad} onChange={e => setTransferForm(p => ({ ...p, nuevaCantidad: parseFloat(e.target.value) || 0 }))} className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setTransferOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={submitTransfer} className="px-4 py-2 bg-slate-800 text-white rounded-lg font-bold">Confirmar</button>
            </div>
          </div>
        </div>
      )}

      {editHistOpen && editHistItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <h3 className="font-bold text-lg mb-3">✏️ Editar Conteo</h3>
            <div className="bg-slate-50 p-3 rounded mb-3">
              <div className="font-bold text-blue-600">{editHistItem.item_code}</div>
              <div className="text-xs text-slate-500">{editHistItem.item_descripcion}</div>
            </div>
            <label className="block text-xs font-semibold mb-1">Cantidad Física</label>
            <input type="number" value={editHistForm.cantidad} onChange={e => setEditHistForm(p => ({ ...p, cantidad: e.target.value }))} className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3" />
            <label className="block text-xs font-semibold mb-1">Comentarios</label>
            <input type="text" value={editHistForm.comentarios} onChange={e => setEditHistForm(p => ({ ...p, comentarios: e.target.value }))} className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-4" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setEditHistOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={saveEditHist} className="px-4 py-2 bg-amber-500 text-white rounded-lg font-bold">Guardar Cambios</button>
            </div>
          </div>
        </div>
      )}

      {Object.keys(pendingUpdates).length > 0 && (
        <button onClick={() => setChangesOpen(true)}
          className="fixed bottom-6 right-6 bg-green-600 text-white font-bold px-6 py-3 rounded-full shadow-lg hover:bg-green-700 z-40 flex items-center gap-2">
          🛒 Revisar <span className="bg-red-500 rounded-full px-2 py-0.5 text-xs">{Object.keys(pendingUpdates).length}</span>
        </button>
      )}

      {changesOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-5">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">📋 Cambios Pendientes</h2>
              <button onClick={() => setChangesOpen(false)} className="text-slate-500">✕</button>
            </div>
            <div className="space-y-2">
              {Object.entries(pendingUpdates).map(([id, u]: [string, any]) => (
                <div key={id} className="bg-slate-50 border-l-4 border-blue-500 rounded p-3">
                  <div className="flex justify-between">
                    <strong className="text-blue-600">{u.tarea.item_code}</strong>
                    <span className="text-xs bg-slate-200 px-2 py-0.5 rounded">{u.tarea.locator_sugerido}</span>
                  </div>
                  <div className="flex justify-between mt-1 text-sm">
                    <span className="text-slate-500">ERP: {erpRealMap[u.tarea.id] ?? u.tarea.cantidad_erp}</span>
                    <span className="font-bold text-blue-600">→ {u.cantidad_fisica}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-2">
              <button onClick={saveInvChanges} disabled={loading}
                className="bg-green-600 text-white font-bold py-3 rounded-lg disabled:opacity-50">✅ CONFIRMAR Y GUARDAR</button>
              <button onClick={() => toast("¿Descartar todos los cambios?", { action: { label: "Descartar", onClick: () => { setPendingUpdates({}); setChangesOpen(false); } } })}
                className="border border-red-300 text-red-600 font-semibold py-2 rounded-lg">🗑️ Descartar Todo</button>
            </div>
          </div>
        </div>
      )}

      {photosOpen && photosItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-lg mb-3">📷 Evidencia Fotográfica</h3>
            <div className="bg-slate-50 p-2 rounded mb-3 text-xs">
              <strong className="text-blue-600">{photosItem.item_code}</strong> · {photosItem.locator_sugerido}
            </div>
            <label className="block text-xs font-semibold mb-1">Origen del registro</label>
            <select value={photosOrigen} onChange={e => setPhotosOrigen(e.target.value as "inspeccion" | "registro")} className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none mb-3 bg-white">
              <option value="inspeccion">🔍 Inspección Visual</option>
              <option value="registro">📦 Registro de Entrada</option>
            </select>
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
            <div className="flex gap-2 justify-end">
              <button onClick={() => setPhotosOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg">Cancelar</button>
              <button onClick={enviarFotos} disabled={loading || photosFiles.length === 0}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold disabled:opacity-50">📤 Enviar Fotos</button>
            </div>
          </div>
        </div>
      )}

      {scannerOpen && (
        <EscanerInteligente 
          onScan={(text) => {
            if (scanContext === "search") {
              setBusqueda(text);
            } else if (scanContext === "hallazgo") {
              setFindingForm(prev => ({ ...prev, code: text }));
              buscarDescripcionCatalogo(text);
            }
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}