import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { api } from "../utils/apiClient";
import {
  buscarEnCacheInventario, updateInvCacheLocal, updateInvExpiryCacheLocal,
  updateInvEstadoCacheLocal, updateInvComentarioCacheLocal, preloadInventario, hasInvCache,
} from "../utils/cacheStock";
import type { ItemInventario, TipoLog, CambioPendiente } from "../utils/typesStock";
import { useAuthStore } from "@/store/authStore";
import { MiInventario } from "./MiInventario";
import { AdminAsignar } from "./AdminAsignar";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";

export function ControlStock() {
  const [activeTab, setActiveTab] = useState<"global" | "mio" | "admin">("global");
  const [searchTerm, setSearchTerm] = useState("");
  const [invData, setInvData] = useState<ItemInventario[]>([]);
  const [pendingUpdates, setPendingUpdates] = useState<Record<number, CambioPendiente>>({});
  const [sortDirs, setSortDirs] = useState<boolean[]>([true, true, true, true, true]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cacheStatus, setCacheStatus] = useState<"ok" | "loading" | "off">("loading");
  const [reorderMode, setReorderMode] = useState(false);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanContext, setScanContext] = useState<"search" | "manual" | "transfer">("search");
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [logsOpen, setLogsOpen] = useState(false);
  const [logsType, setLogsType] = useState<TipoLog>("history");
  const [logsData, setLogsData] = useState<{ headers: string[]; rows: string[][] }>({ headers: [], rows: [] });

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferItem, setTransferItem] = useState<ItemInventario | null>(null);
  const [transferForm, setTransferForm] = useState({ nuevaUbicacion: "", nuevaCantidad: 0 });

  const [findingOpen, setFindingOpen] = useState(false);
  const [findingForm, setFindingForm] = useState({ code: "", description: "", quantity: "1", organization: "", location: "" });

  const [photosOpen, setPhotosOpen] = useState(false);
  const [photosItem, setPhotosItem] = useState<ItemInventario | null>(null);
  const [photosEstadoNuevo, setPhotosEstadoNuevo] = useState<string>("");
  const [photosFiles, setPhotosFiles] = useState<{ id: string; name: string; data: string; mimeType: string }[]>([]);
  const [photosOrigen, setPhotosOrigen] = useState<"inspeccion" | "registro">("inspeccion");
  const photosInputRef = useRef<HTMLInputElement>(null);

  const [changesOpen, setChangesOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" | "info" } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const { usuario } = useAuthStore(); // @ts-ignore
  const userRole = (usuario as any)?.rol || "usuario";
  const currentUserEmail = usuario?.email || "usuario@flexfilm.com";
  const currentUserId = usuario?.uid || "uid-desconocido";

  const showToast = (msg: string, type: "success" | "error" | "info" = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  const refrescarCache = async () => {
    await preloadInventario(true);
    setCacheStatus(hasInvCache() ? "ok" : "off");
  };

  useEffect(() => {
    let alive = true;
    const intentar = async (n: number) => {
      await preloadInventario(n > 1);
      if (!alive) return;
      if (hasInvCache()) { setCacheStatus("ok"); return; }
      if (n < 3) window.setTimeout(() => { if (alive) void intentar(n + 1); }, 15000);
      else setCacheStatus("off");
    };
    void intentar(1);
    return () => { alive = false; stopScanner(); };
  }, []);

  const buscar = async (termOverride?: string) => {
    const term = (termOverride ?? searchTerm).trim();
    if (!term) { setInvData([]); return; }
    setReorderMode(false);
    const local = buscarEnCacheInventario(term);
    if (local && local.length > 0) {
      setInvData(mapRows(local));
      showToast(local.length + " resultado(s) — caché local", "info");
      searchServer(term, true);
      return;
    }
    searchServer(term, false);
  };

  const mapRows = (rows: (string | number | null)[][]): ItemInventario[] => {
    const mapped = rows.map((r, idx) => ({
      rowIndex: (r[9] as number) || (idx + 2),
      code: r[0]?.toString().trim() || '',
      descripcion: r[1]?.toString().trim() || '',
      unidad: r[2]?.toString().trim() || '',
      cantidadERP: parseFloat((r[3] as string) || "0") || 0,
      locator: r[4]?.toString().trim() || '',
      orgCode: r[5]?.toString().trim() || '',
      cantidadFisica: r[6] === '' || r[6] == null ? null : parseFloat((r[6] as string) || "0"),
      fechaCaducidad: (r[10] as string) || '',
      estado: (r[11] as string) || '',
      comentariosInv: (r[12] as string) || '',
    }));
    mapped.sort((a, b) => a.locator.localeCompare(b.locator));
    return mapped;
  };

  const searchServer = async (term: string, background: boolean) => {
    if (!background) setLoading(true);
    try {
      const res = await api<{ success: boolean; results?: ItemInventario[]; message?: string }>(
        "searchInventory", { searchTerm: term, userEmail: currentUserEmail }
      );
      if (res.success && res.results) {
        setInvData(res.results);
        if (!background) showToast(res.results.length + " resultado(s)");
        if (!hasInvCache()) void refrescarCache();
      } else if (!background) showToast(res.message || "Sin resultados", "error");
    } catch (e) {
      if (!background) showToast((e as Error).message, "error");
    } finally {
      if (!background) setLoading(false);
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

  const syncStock = async () => {
    if (!confirm("¿Sincronizar Stock? (cruza los archivos de Drive contra el maestro)")) return;
    setSyncing(true);
    try {
      const URL_STOCK = "https://script.google.com/macros/s/AKfycbxQYLVdvRiDvBlPk9eS9qKtyDVaRwQzlsK1imKr60jcYDA73NlpsDb0I6-0hoffgFe0gg/exec";
      
      const response = await fetch(URL_STOCK, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        // 🔥 Mandamos la acción "sincronizarTodo"
        body: JSON.stringify({ action: "sincronizarTodo" }),
      });

      const text = await response.text();
      let res;
      try {
        res = JSON.parse(text);
      } catch (err) {
        throw new Error("El servidor no devolvió JSON. Respuesta: " + text.substring(0, 100));
      }
      
      if (!response.ok) throw new Error("HTTP Error " + response.status);

      await refrescarCache();
      if (invData.length && searchTerm.trim()) await buscar(searchTerm);
      
      showToast(res.message || (res.success ? "Sync OK" : "Error en script"), res.success ? "success" : "error");
    } catch (e) { 
      showToast((e as Error).message, "error"); 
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
      else copy[rowIndex] = { quantity: newQty, code: item.code, desc: item.descripcion, locator: item.locator, erp: item.cantidadERP };
      return copy;
    });
  };

  const saveInvChanges = async () => {
    const updates = Object.keys(pendingUpdates).map(k => ({
      rowIndex: parseInt(k), quantity: pendingUpdates[parseInt(k)].quantity,
      expectedCode: pendingUpdates[parseInt(k)].code,
    }));
    setLoading(true);
    try {
      const res = await api<{ success: boolean; message?: string }>(
        "saveInventoryChanges", { updates, userEmail: currentUserEmail }
      );
      if (res.success) {
        showToast("Cambios guardados");
        Object.keys(pendingUpdates).forEach(k => updateInvCacheLocal(parseInt(k), pendingUpdates[parseInt(k)].quantity));
        setPendingUpdates({});
        setChangesOpen(false);
        await refrescarCache();
      } else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setLoading(false); }
  };

  const regInvExpiry = async (rowIndex: number, val: string) => {
    const item = invData.find(d => d.rowIndex === rowIndex);
    const code = item ? item.code : '';
    if (item) setInvData(prev => prev.map(x => x.rowIndex === rowIndex ? { ...x, fechaCaducidad: val || '' } : x));
    try {
      const res = await api<{ success: boolean; message?: string }>(
        "updateExpiryDate", { rowIndex, expiryDate: val || '', expectedCode: code, userEmail: currentUserEmail }
      );
      if (res.success) { showToast(res.message || "Caducidad guardada"); updateInvExpiryCacheLocal(rowIndex, val || ''); }
      else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const regInvEstado = (rowIndex: number, val: string) => {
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
      api<{ success: boolean; message?: string }>("updateInvEstado", {
        rowIndex, estado: '', expectedCode: item.code, userEmail: currentUserEmail
      }).then(res => {
        if (res.success) { showToast(res.message || "Estado limpiado"); updateInvEstadoCacheLocal(rowIndex, ''); setInvData(p => p.map(x => x.rowIndex === rowIndex ? { ...x, estado: '' } : x)); }
        else { setInvData(p => p.map(x => x.rowIndex === rowIndex ? { ...x, estado: prev } : x)); showToast(res.message || "Error", "error"); }
      }).catch(e => { setInvData(p => p.map(x => x.rowIndex === rowIndex ? { ...x, estado: prev } : x)); showToast((e as Error).message, "error"); });
    }
  };

  const regInvComentario = async (rowIndex: number, val: string) => {
    const item = invData.find(d => d.rowIndex === rowIndex);
    const code = item ? item.code : '';
    if (item) setInvData(prev => prev.map(x => x.rowIndex === rowIndex ? { ...x, comentariosInv: val || '' } : x));
    try {
      const res = await api<{ success: boolean; message?: string }>(
        "updateInvComentario", { rowIndex, comentariosInv: val || '', expectedCode: code, userEmail: currentUserEmail }
      );
      if (res.success) { showToast(res.message || "Comentario guardado"); updateInvComentarioCacheLocal(rowIndex, val || ''); }
      else showToast(res.message || "Error", "error");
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
        if (photosEstadoNuevo) {
          updateInvEstadoCacheLocal(photosItem.rowIndex, photosEstadoNuevo);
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
      const res = await api<{ success: boolean; message?: string }>("registerTransfer", {
        data: { rowIndex: transferItem.rowIndex, nuevaUbicacion: transferForm.nuevaUbicacion, nuevaCantidad: transferForm.nuevaCantidad },
        email: currentUserEmail,
      });
      showToast(res.message || "Transferencia registrada", res.success ? "success" : "error");
      if (res.success) { setTransferOpen(false); await buscar(); }
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const submitManualFinding = async () => {
    try {
      const res = await api<{ success: boolean; message?: string }>("addManualFinding", {
        data: findingForm, email: currentUserEmail,
      });
      showToast(res.message || "Hallazgo registrado", res.success ? "success" : "error");
      if (res.success) { setFindingOpen(false); setFindingForm({ code: "", description: "", quantity: "1", organization: "", location: "" }); }
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const fetchInvLogs = async (type: TipoLog) => {
    setLogsType(type);
    setLogsOpen(true);
    setLogsData({ headers: [], rows: [] });
    try {
      const res = await api<{ success: boolean; headers?: string[]; rows?: string[][]; message?: string }>(
        "getInventoryLogs", { type, email: currentUserEmail }
      );
      if (res.success) setLogsData({ headers: res.headers || [], rows: res.rows || [] });
      else setLogsData({ headers: ["Error"], rows: [[res.message || "Error"]] });
    } catch (e) { setLogsData({ headers: ["Error"], rows: [[(e as Error).message]] }); }
  };

  const startScanner = (ctx: "search" | "manual" | "transfer") => {
    setScanContext(ctx);
    setScannerOpen(true);
  };

  useEffect(() => {
    if (scannerOpen && videoRef.current) {
      const reader = new BrowserMultiFormatReader();
      readerRef.current = reader;
      reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
        if (result) {
          stopScanner();
          const text = result.getText();
          if (scanContext === "search") {
            const next = searchTerm ? searchTerm + " " + text : text;
            setSearchTerm(next);
            setTimeout(() => buscar(next), 100);
          } else if (scanContext === "manual") {
            setFindingForm(prev => ({ ...prev, code: text }));
          }
        }
      });
    }
  }, [scannerOpen]);

  const stopScanner = () => {
    if (readerRef.current) {
      try { (readerRef.current as unknown as { reset?: () => void }).reset?.(); } catch { /* noop */ }
      readerRef.current = null;
    }
    setScannerOpen(false);
  };

  const pendingCount = Object.keys(pendingUpdates).length;

  return (
    <div className="max-w-7xl mx-auto p-4 pb-24 space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-slate-800">Control de Stock</h1>
          {cacheStatus !== "off" && (
            <span className={"text-[10px] font-bold px-2 py-0.5 rounded-full " +
              (cacheStatus === "ok" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700")}>
              Inv: {cacheStatus === "ok" ? "✓ Cache" : "⟳ …"}
            </span>
          )}
        </div>
        
        {/* 🔥 Pestañas */}
        <div className="flex bg-slate-200 p-1 rounded-lg">
          <button onClick={() => setActiveTab("global")} className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${activeTab === "global" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            🌍 Stock Global
          </button>
          <button onClick={() => setActiveTab("mio")} className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors ${activeTab === "mio" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            📦 Mi Inventario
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
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
            <div className="flex gap-2 col-span-2">
              <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") buscar(); }}
                placeholder="Código, ubicación…" className={INP + " uppercase"} />
              <button onClick={() => buscar()} disabled={loading}
                className="px-4 bg-blue-600 text-white rounded-lg font-bold disabled:opacity-50">🔍</button>
            </div>
            <button onClick={() => startScanner("search")} className="px-3 py-2 bg-slate-800 text-white rounded-lg font-bold text-sm">📷 Escanear</button>
            <button onClick={loadReorder} disabled={loading} className="px-3 py-2 bg-amber-500 text-white rounded-lg font-bold text-sm disabled:opacity-50">⚠️ Reorden</button>
            <button onClick={() => setFindingOpen(true)} className="px-3 py-2 bg-cyan-500 text-white rounded-lg font-bold text-sm">➕ Hallazgo</button>
            <button onClick={syncStock} disabled={syncing} title="Cruza archivos de Drive contra el maestro"
              className="px-3 py-2 bg-slate-900 text-white rounded-lg font-bold text-sm disabled:opacity-50">
              {syncing ? "…" : "🔄 Sync"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={() => fetchInvLogs("history")} className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50">📜 Historial</button>
            <button onClick={() => fetchInvLogs("transfers")} className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50">🔀 Transferencias</button>
            <button onClick={() => fetchInvLogs("findings")} className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50">🔍 Hallazgos</button>
            <button onClick={() => fetchInvLogs("manual")} className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50">✍️ Hallazgos Manuales</button>
          </div>

          {reorderMode && (
            <div className="bg-amber-100 border-2 border-amber-400 rounded-lg p-3 flex justify-between items-center">
              <span className="font-bold text-amber-900">⚠️ VISTA: PUNTO DE REORDEN</span>
              <button onClick={() => setReorderMode(false)} className="text-amber-700 font-bold">✕</button>
            </div>
          )}

          {invData.length === 0 ? (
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
                      <th className="p-2 text-left">Acción</th>
                      <th className="p-2 text-left min-w-[150px]">Caducidad</th>
                      <th className="p-2 text-left min-w-[135px]">Estado</th>
                      <th className="p-2 text-left min-w-[170px]">Comentarios</th>
                      <th className="p-2 text-left">Fotos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invData.map(item => {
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

            {activeTab === "admin" && (userRole === "admin" || userRole === "auditor") && (
        <AdminAsignar adminId={currentUserId} />
      )}

      {activeTab === "mio" && (
        <MiInventario usuarioId={currentUserId} usuarioEmail={currentUserEmail} />
      )}

      {/* MODALES (Se mantienen igual, independientes de la pestaña) */}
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
              <button onClick={() => { if (confirm("¿Descartar todos los cambios?")) { setPendingUpdates({}); setChangesOpen(false); } }}
                className="border border-red-300 text-red-600 font-semibold py-2 rounded-lg">🗑️ Descartar Todo</button>
            </div>
          </div>
        </div>
      )}

      {logsOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-slate-800 text-white px-5 py-3 flex justify-between items-center">
              <h3 className="font-bold">📜 {logsType.toUpperCase()}</h3>
              <button onClick={() => setLogsOpen(false)} className="text-white">✕</button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {logsData.rows.length === 0 ? <p className="text-slate-400 text-center py-8">Sin registros</p> : (
                <table className="w-full text-xs">
                  <thead className="bg-slate-800 text-white">
                    <tr>{logsData.headers.map((h, i) => <th key={i} className="p-2 text-left">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {logsData.rows.map((row, i) => (
                      <tr key={i} className="border-b hover:bg-slate-50">
                        {row.map((cell, j) => <td key={j} className="p-2">{cell}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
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
              <input value={findingForm.code} onChange={e => setFindingForm(p => ({ ...p, code: e.target.value }))}
                placeholder="Código" className={INP + " uppercase"} />
              <button onClick={() => startScanner("manual")} className="px-3 border border-slate-300 rounded">📷</button>
            </div>
            <input value={findingForm.description} onChange={e => setFindingForm(p => ({ ...p, description: e.target.value }))}
              placeholder="Descripción" className={INP + " mb-2"} />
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
        <div className="fixed inset-0 bg-black z-50 flex items-center justify-center">
          <div className="relative w-full max-w-lg">
            <video ref={videoRef} muted autoPlay playsInline className="w-full rounded-xl" />
            <div className="absolute top-1/2 left-[10%] right-[10%] h-0.5 bg-red-500 shadow-[0_0_4px_red] pointer-events-none" />
            <button onClick={stopScanner}
              className="absolute top-4 right-4 bg-white/90 text-slate-800 rounded-full w-10 h-10 font-bold">✕</button>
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