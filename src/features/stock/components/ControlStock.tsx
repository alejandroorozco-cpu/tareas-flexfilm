import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { apiStock } from "../utils/gasStock";
import {
  buscarEnCacheInventario, preloadInventarioStock, updateInvCacheLocal,
  updateInvComentarioCacheLocal, updateInvEstadoCacheLocal, updateInvExpiryCacheLocal,
} from "../utils/stockCache";
import { compressImageFile } from "../utils/fotoStock";
import type { FotoStock, InvItem } from "../utils/stockTypes";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";
const INP_SM = "w-full border border-slate-300 rounded px-2 py-1 text-xs outline-none focus:border-blue-500";

interface ToastState { msg: string; type: "success" | "error" | "info"; }
interface LogsState { title: string; headers: string[]; rows: string[][]; }
interface PhotosState { rowIndex: number; item: InvItem; files: FotoStock[]; pendingEstado: string | null; }
interface TransferState { rowIndex: number; code: string; desc: string; loc: string; }

export function ControlStock({ userEmail }: { userEmail: string }) {
  const [term, setTerm] = useState("");
  const [invData, setInvData] = useState<InvItem[]>([]);
  const [pending, setPending] = useState<Record<number, number | null>>({});
  const [reorderMode, setReorderMode] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [sortDirs, setSortDirs] = useState<boolean[]>([true, true, true, true, true]);

  const [logs, setLogs] = useState<LogsState | null>(null);
  const [transfer, setTransfer] = useState<TransferState | null>(null);
  const [trLoc, setTrLoc] = useState("");
  const [trQty, setTrQty] = useState("");
  const [findingOpen, setFindingOpen] = useState(false);
  const [fCode, setFCode] = useState("");
  const [fDesc, setFDesc] = useState("");
  const [fQty, setFQty] = useState("1");
  const [fOrg, setFOrg] = useState("");
  const [fLoc, setFLoc] = useState("");
  const [photos, setPhotos] = useState<PhotosState | null>(null);
  const [photosOrigen, setPhotosOrigen] = useState("inspeccion");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimer = useRef<number | undefined>(undefined);
  const scanContext = useRef<"search" | "manual">("search");
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string, type: ToastState["type"] = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  useEffect(() => { preloadInventarioStock(); }, []);

  const pendingVal = (item: InvItem): number | null => {
    if (pending[item.rowIndex] !== undefined) return pending[item.rowIndex];
    return item.cantidadFisica;
  };

  const searchWith = (t0?: string) => {
    const t = (t0 ?? term).trim();
    if (!t) { showToast("Escribe código, ubicación o descripción", "error"); return; }
    setReorderMode(false);
    const local = buscarEnCacheInventario(t);
    if (local && local.length) {
      setInvData(local);
      showToast(local.length + " resultado(s) — caché local", "info");
      fromServer(t, true);
      return;
    }
    fromServer(t, false);
  };

  const fromServer = async (t: string, background: boolean) => {
    if (!background) setBuscando(true);
    try {
      const res = await apiStock<{ success: boolean; results?: InvItem[]; message?: string }>(
        "searchInventory", { searchTerm: t, userEmail }
      );
      if (res.success && res.results) {
        setInvData(res.results);
        if (!background) showToast(res.results.length + " resultado(s)");
      } else if (!background) showToast(res.message || "Sin resultados", "error");
    } catch (e) { if (!background) showToast((e as Error).message, "error"); }
    finally { if (!background) setBuscando(false); }
  };

  const loadReorder = async () => {
    setBuscando(true);
    try {
      const res = await apiStock<{ success: boolean; results?: InvItem[]; message?: string }>("getReorderItems", { userEmail });
      if (res.success && res.results) { setInvData(res.results); setReorderMode(true); }
      else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setBuscando(false); }
  };

  const sortInv = (col: number) => {
    const dir = sortDirs[col] ? 1 : -1;
    setInvData((prev) => {
      const c = prev.slice();
      c.sort((a, b) => {
        let vA: string | number = "";
        let vB: string | number = "";
        if (col === 0) { vA = a.locator; vB = b.locator; }
        else if (col === 1) { vA = a.orgCode; vB = b.orgCode; }
        else if (col === 2) { vA = a.code; vB = b.code; }
        else if (col === 3) { vA = a.descripcion; vB = b.descripcion; }
        else { vA = a.cantidadERP; vB = b.cantidadERP; }
        if (vA === vB) return 0;
        const r = typeof vA === "number" && typeof vB === "number"
          ? vA - vB : String(vA).localeCompare(String(vB));
        return r * dir;
      });
      return c;
    });
    setSortDirs((p) => p.map((v, i) => (i === col ? !v : v)));
  };

  const regInvChange = (item: InvItem, raw: string) => {
    const v = raw === "" ? null : parseFloat(raw);
    setPending((p) => {
      const n = { ...p };
      if (v === null) delete n[item.rowIndex];
      else n[item.rowIndex] = v;
      return n;
    });
  };

  const saveChanges = async () => {
    const keys = Object.keys(pending).map(Number);
    if (!keys.length) return;
    const updates = keys.map((k) => {
      const it = invData.find((d) => d.rowIndex === k);
      return { rowIndex: k, quantity: pending[k], expectedCode: it ? it.code : "" };
    });
    setSaving(true);
    try {
      const res = await apiStock<{ success: boolean; message?: string }>("saveInventoryChanges", { updates, userEmail });
      if (res.success) {
        showToast("Cambios guardados");
        keys.forEach((k) => updateInvCacheLocal(k, pending[k]));
        setPending({});
        setReviewOpen(false);
        preloadInventarioStock(true);
      } else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setSaving(false); }
  };

  const regInvExpiry = async (item: InvItem, val: string) => {
    setInvData((prev) => prev.map((d) => (d.rowIndex === item.rowIndex ? { ...d, fechaCaducidad: val } : d)));
    try {
      const res = await apiStock<{ success: boolean; message?: string }>(
        "updateExpiryDate", { rowIndex: item.rowIndex, expiryDate: val, expectedCode: item.code, userEmail }
      );
      if (res.success) { showToast(res.message || "Caducidad guardada"); updateInvExpiryCacheLocal(item.rowIndex, val); }
      else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const regInvEstado = (item: InvItem, val: string) => {
    if (val === (item.estado || "")) return;
    if (val !== "") { setPhotos({ rowIndex: item.rowIndex, item, files: [], pendingEstado: val }); return; }
    setInvData((prev) => prev.map((d) => (d.rowIndex === item.rowIndex ? { ...d, estado: "" } : d)));
    apiStock<{ success: boolean; message?: string }>(
      "updateInvEstado", { rowIndex: item.rowIndex, estado: "", expectedCode: item.code, userEmail }
    ).then((res) => {
      if (res.success) { showToast(res.message || "Estado limpiado"); updateInvEstadoCacheLocal(item.rowIndex, ""); }
      else showToast(res.message || "Error", "error");
    }).catch((e) => showToast((e as Error).message, "error"));
  };

  const regInvComentario = (item: InvItem, val: string) => {
    setInvData((prev) => prev.map((d) => (d.rowIndex === item.rowIndex ? { ...d, comentariosInv: val } : d)));
    apiStock<{ success: boolean; message?: string }>(
      "updateInvComentario", { rowIndex: item.rowIndex, comentariosInv: val, expectedCode: item.code, userEmail }
    ).then((res) => {
      if (res.success) { showToast(res.message || "Comentario guardado"); updateInvComentarioCacheLocal(item.rowIndex, val); }
      else showToast(res.message || "Error", "error");
    }).catch((e) => showToast((e as Error).message, "error"));
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files || !files.length || !photos) return;
    const room = 4 - photos.files.length;
    if (room <= 0) { showToast("Máximo 4 fotos por registro", "error"); return; }
    const arr = Array.from(files).slice(0, room);
    const adds: FotoStock[] = [];
    for (const f of arr) {
      const c = await compressImageFile(f);
      adds.push({
        id: Date.now() + Math.random(), name: f.name || "foto.jpg", mimeType: "image/jpeg",
        data: c.compressed.includes(",") ? c.compressed.split(",")[1] : c.compressed,
      });
    }
    setPhotos((p) => (p ? { ...p, files: p.files.concat(adds) } : p));
  };

  const enviarPhotos = async () => {
    if (!photos) return;
    if (!photos.files.length) { showToast("Agrega al menos una foto", "error"); return; }
    const it = photos.item;
    setSaving(true);
    try {
      const payload = {
        rowIndex: photos.rowIndex, code: it.code, locator: it.locator, orgCode: it.orgCode,
        descripcion: it.descripcion, cantidadERP: it.cantidadERP, cantidadFisica: it.cantidadFisica,
        fechaCaducidad: it.fechaCaducidad || "", estado: it.estado || "",
        estadoNuevo: photos.pendingEstado || "", comentariosInv: it.comentariosInv || "",
        origen: photosOrigen,
        fotos: photos.files.map((f) => ({ name: f.name, mimeType: f.mimeType, data: f.data })),
        userEmail,
      };
      const res = await apiStock<{ success: boolean; message?: string }>("subirFotosInventario", payload);
      if (res.success) {
        if (photos.pendingEstado) {
          const st = photos.pendingEstado;
          setInvData((prev) => prev.map((d) => (d.rowIndex === photos.rowIndex ? { ...d, estado: st } : d)));
          updateInvEstadoCacheLocal(photos.rowIndex, st);
        }
        showToast(res.message || "Fotos enviadas a Drive y Telegram");
        setPhotos(null);
      } else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setSaving(false); }
  };

  const openTransfer = (item: InvItem) => {
    setTransfer({ rowIndex: item.rowIndex, code: item.code, desc: item.descripcion, loc: item.locator });
    setTrLoc("");
    setTrQty(String(pendingVal(item) ?? item.cantidadERP));
  };

  const submitTransfer = async () => {
    if (!transfer) return;
    const data = { rowIndex: transfer.rowIndex, nuevaUbicacion: trLoc, nuevaCantidad: parseFloat(trQty) || 0 };
    try {
      const res = await apiStock<{ success: boolean; message?: string }>("registerTransfer", { data, email: userEmail });
      showToast(res.message || (res.success ? "Transferencia registrada" : "Error"), res.success ? "success" : "error");
      if (res.success) { setTransfer(null); searchWith(); }
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const submitFinding = async () => {
    const data = { code: fCode, description: fDesc, quantity: parseFloat(fQty) || 1, organization: fOrg, location: fLoc };
    try {
      const res = await apiStock<{ success: boolean; message?: string }>("addManualFinding", { data, email: userEmail });
      showToast(res.message || "Hallazgo registrado", res.success ? "success" : "error");
      if (res.success) setFindingOpen(false);
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const fetchLogs = async (type: "history" | "transfers" | "findings" | "manual") => {
    const titles = { history: "Historial", transfers: "Transferencias", findings: "Hallazgos", manual: "Hallazgos Manuales" };
    try {
      const res = await apiStock<{ success: boolean; headers?: string[]; rows?: string[][]; message?: string }>(
        "getInventoryLogs", { type, email: userEmail }
      );
      if (res.success) setLogs({ title: titles[type], headers: res.headers || [], rows: res.rows || [] });
      else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const syncStock = async () => {
    if (!window.confirm("¿Sincronizar Stock?")) return;
    setSyncing(true);
    try {
      const res = await apiStock<{ success: boolean; message?: string }>("ejecutarSincronizacion", {});
      preloadInventarioStock(true);
      showToast(res.message || (res.success ? "Sync OK" : "Error"), res.success ? "success" : "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setSyncing(false); }
  };

  useEffect(() => {
    if (!scannerOpen) return;
    const reader = new BrowserMultiFormatReader();
    let alive = true;
    reader.decodeFromVideoDevice(undefined, videoRef.current ?? undefined, (result) => {
      if (!alive || !result) return;
      const text = result.getText();
      alive = false;
      setScannerOpen(false);
      if (scanContext.current === "search") {
        const nt = term ? term + " " + text : text;
        setTerm(nt);
        searchWith(nt);
      } else {
        setFCode(text);
      }
    }).catch((e) => { showToast("Cámara: " + (e as Error).message, "error"); setScannerOpen(false); });
    return () => { alive = false; try { reader.reset(); } catch { /* stop */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerOpen]);

  const pendingCount = Object.keys(pending).length;

  return (
    <div className="max-w-7xl mx-auto p-4 space-y-3">
      <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: "none" }}
        onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />

      <div className="flex gap-2">
        <input value={term} onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") searchWith(); }}
          placeholder="Código, ubicación…" className={INP} />
        <button onClick={() => searchWith()} disabled={buscando}
          className="px-5 py-1.5 bg-slate-900 text-white rounded-lg text-sm font-bold hover:bg-slate-700 disabled:opacity-50">
          {buscando ? "…" : "🔍"}
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <button onClick={() => { scanContext.current = "search"; setScannerOpen(true); }}
          className="py-2 border border-slate-300 rounded-lg text-sm font-bold bg-white hover:bg-slate-50">📷 Escanear</button>
        <button onClick={loadReorder} disabled={buscando}
          className="py-2 bg-amber-400 text-white rounded-lg text-sm font-bold hover:bg-amber-500 disabled:opacity-50">⚠️ Reorden</button>
        <button onClick={() => setFindingOpen(true)}
          className="py-2 bg-cyan-400 text-white rounded-lg text-sm font-bold hover:bg-cyan-500">➕ Hallazgo</button>
        <details className="relative">
          <summary className="py-2 bg-slate-500 text-white rounded-lg text-sm font-bold hover:bg-slate-600 cursor-pointer list-none text-center">📋 Registros</summary>
          <div className="absolute z-20 mt-1 w-56 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
            <button onClick={() => fetchLogs("history")} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50">🕘 Historial (Actualizaciones)</button>
            <button onClick={() => fetchLogs("transfers")} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50">🔁 Transferencias</button>
            <button onClick={() => fetchLogs("findings")} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50">🔎 Hallazgos</button>
            <button onClick={() => fetchLogs("manual")} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50">➕ Hallazgos Manuales</button>
          </div>
        </details>
        <button onClick={syncStock} disabled={syncing}
          className="py-2 bg-slate-900 text-white rounded-lg text-sm font-bold hover:bg-slate-700 disabled:opacity-50">
          {syncing ? "…" : "🔄 Sync Almacén"}
        </button>
      </div>

      {reorderMode && (
        <div className="bg-amber-50 border border-amber-300 text-amber-800 rounded-lg px-3 py-2 text-sm font-bold flex justify-between items-center">
          <span>⚠️ VISTA: PUNTO DE REORDEN</span>
          <button onClick={() => setReorderMode(false)} className="font-bold">✕</button>
        </div>
      )}

      {invData.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <div className="text-5xl mb-3">🔍</div>
          <p className="text-sm">Usa el buscador para consultar el inventario</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-[1180px] w-full text-xs">
              <thead>
                <tr className="bg-slate-800 text-white">
                  {["Ubicación", "Org", "Código", "Descripción", "ERP"].map((h, i) => (
                    <th key={h} onClick={() => sortInv(i)} className="p-2 text-left cursor-pointer hover:bg-slate-700 whitespace-nowrap">{h} ⇅</th>
                  ))}
                  <th className="p-2 text-left">Físico</th>
                  <th className="p-2 text-left">Dif</th>
                  <th className="p-2 text-left">Acción</th>
                  <th className="p-2 text-left">Caducidad</th>
                  <th className="p-2 text-left">Estado</th>
                  <th className="p-2 text-left">Comentarios</th>
                  <th className="p-2 text-left">Fotos</th>
                </tr>
              </thead>
              <tbody>
                {invData.map((item) => {
                  const val = pendingVal(item);
                  const num = val === null ? 0 : val;
                  const diff = num - item.cantidadERP;
                  return (
                    <tr key={item.rowIndex} className="border-b border-slate-100 hover:bg-blue-50">
                      <td className="p-2"><span className="bg-slate-800 text-white text-[10px] font-bold px-2 py-0.5 rounded">{item.locator}</span></td>
                      <td className="p-2 text-slate-500 font-semibold">{item.orgCode}</td>
                      <td className="p-2 font-bold text-blue-600">{item.code}</td>
                      <td className="p-2">{item.descripcion}</td>
                      <td className="p-2">{item.cantidadERP}</td>
                      <td className="p-2">
                        <input type="number" value={val === null ? "" : val}
                          onChange={(e) => regInvChange(item, e.target.value)}
                          className="w-20 border border-blue-400 rounded px-2 py-1 text-xs outline-none" />
                      </td>
                      <td className="p-2">
                        {diff === 0 ? <span className="text-slate-500">0</span>
                          : diff > 0 ? <span className="bg-green-100 text-green-800 font-bold px-1.5 py-0.5 rounded">+{diff}</span>
                          : <span className="bg-red-100 text-red-800 font-bold px-1.5 py-0.5 rounded">{diff}</span>}
                      </td>
                      <td className="p-2">
                        <button onClick={() => openTransfer(item)} title="Transferir"
                          className="px-2 py-1 border border-slate-300 rounded hover:bg-slate-50">🔁</button>
                      </td>
                      <td className="p-2">
                        <input type="date" value={item.fechaCaducidad || ""}
                          onChange={(e) => regInvExpiry(item, e.target.value)}
                          className="w-36 border border-slate-300 rounded px-2 py-1 text-xs outline-none" />
                      </td>
                      <td className="p-2">
                        <select value={item.estado || ""} onChange={(e) => regInvEstado(item, e.target.value)}
                          className="w-28 border border-slate-300 rounded px-1 py-1 text-xs bg-white outline-none">
                          <option value="">—</option>
                          <option value="Excelente">Excelente</option>
                          <option value="Bueno">Bueno</option>
                          <option value="Malo">Malo</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <input type="text" value={item.comentariosInv || ""} placeholder="Comentarios…"
                          onChange={(e) => regInvComentario(item, e.target.value)}
                          className="w-40 border border-slate-300 rounded px-2 py-1 text-xs outline-none" />
                      </td>
                      <td className="p-2">
                        <button onClick={() => setPhotos({ rowIndex: item.rowIndex, item, files: [], pendingEstado: null })}
                          title="Agregar fotos (máx. 4)"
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
        <button onClick={() => setReviewOpen(true)}
          className="fixed bottom-6 right-6 z-30 bg-green-600 text-white rounded-full px-5 py-3 font-bold shadow-lg hover:bg-green-700">
          🛒 Revisar <span className="bg-red-600 rounded-full px-2 py-0.5 text-xs ml-1">{pendingCount}</span>
        </button>
      )}

      {reviewOpen && (
        <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setReviewOpen(false)}>
          <aside className="absolute right-0 top-0 h-full w-80 bg-white shadow-xl p-4 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-slate-800 mb-3">Cambios Pendientes</h3>
            {Object.keys(pending).map((k) => {
              const it = invData.find((d) => d.rowIndex === Number(k));
              if (!it) return null;
              return (
                <div key={k} className="bg-white border border-slate-200 border-l-4 border-l-blue-600 rounded-lg p-2 mb-2">
                  <div className="flex justify-between"><strong className="text-xs">{it.code}</strong><span className="text-[10px] bg-slate-200 rounded px-1.5">{it.locator}</span></div>
                  <div className="flex justify-between mt-1 text-xs"><span className="text-slate-500">ERP: {it.cantidadERP}</span><span className="font-bold text-blue-600">→ {pending[Number(k)]}</span></div>
                </div>
              );
            })}
            <div className="grid gap-2 mt-4">
              <button onClick={saveChanges} disabled={saving}
                className="py-3 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 disabled:opacity-50">
                {saving ? "…" : "CONFIRMAR Y GUARDAR"}
              </button>
              <button onClick={() => { if (window.confirm("¿Descartar todos los cambios?")) setPending({}); }}
                className="py-2 border border-red-300 text-red-600 rounded-lg font-semibold hover:bg-red-50">Descartar Todo</button>
            </div>
          </aside>
        </div>
      )}

      {transfer && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm">
            <div className="px-5 py-4 rounded-t-2xl bg-amber-400 text-white font-bold flex justify-between">
              🔁 Transferir Material
              <button onClick={() => setTransfer(null)}>✕</button>
            </div>
            <div className="p-5 space-y-3">
              <div className="bg-slate-50 rounded p-2 text-xs"><strong className="text-blue-600">{transfer.code}</strong><br />{transfer.desc}<br /><span className="bg-slate-200 rounded px-1.5">{transfer.loc}</span></div>
              <div><label className="block text-xs font-semibold text-slate-500 mb-0.5">Destino</label>
                <input value={trLoc} onChange={(e) => setTrLoc(e.target.value)} placeholder="Ej: A-02-01" className={INP} /></div>
              <div><label className="block text-xs font-semibold text-slate-500 mb-0.5">Cantidad</label>
                <input type="number" value={trQty} onChange={(e) => setTrQty(e.target.value)} className={INP} /></div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2">
              <button onClick={() => setTransfer(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm">Cancelar</button>
              <button onClick={submitTransfer} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-bold">Confirmar</button>
            </div>
          </div>
        </div>
      )}

      {findingOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm">
            <div className="px-5 py-4 rounded-t-2xl bg-cyan-400 text-white font-bold flex justify-between">
              ➕ Registrar Hallazgo
              <button onClick={() => setFindingOpen(false)}>✕</button>
            </div>
            <div className="p-5 space-y-2">
              <div className="flex gap-2">
                <input value={fCode} onChange={(e) => setFCode(e.target.value)} placeholder="Código" className={INP} />
                <button onClick={() => { scanContext.current = "manual"; setScannerOpen(true); }}
                  className="px-3 border border-slate-300 rounded-lg">📷</button>
              </div>
              <input value={fDesc} onChange={(e) => setFDesc(e.target.value)} placeholder="Descripción" className={INP} />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" value={fQty} onChange={(e) => setFQty(e.target.value)} placeholder="Cant" className={INP} />
                <input value={fOrg} onChange={(e) => setFOrg(e.target.value)} placeholder="Org" className={INP} />
              </div>
              <input value={fLoc} onChange={(e) => setFLoc(e.target.value)} placeholder="Ubicación" className={INP} />
            </div>
            <div className="px-5 py-3 border-t flex justify-end">
              <button onClick={submitFinding} className="w-full py-2 bg-cyan-500 text-white rounded-lg text-sm font-bold">Guardar Hallazgo</button>
            </div>
          </div>
        </div>
      )}

      {photos && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md">
            <div className="px-5 py-4 rounded-t-2xl bg-blue-600 text-white font-bold flex justify-between">
              📷 Evidencia Fotográfica
              <button onClick={() => setPhotos(null)}>✕</button>
            </div>
            <div className="p-5 space-y-3">
              <div className="bg-slate-50 rounded p-2 text-xs"><strong className="text-blue-600">{photos.item.code}</strong> · {photos.item.locator} · {photos.item.orgCode}</div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-0.5">Origen del registro</label>
                <select value={photosOrigen} onChange={(e) => setPhotosOrigen(e.target.value)} className={INP + " bg-white"}>
                  <option value="inspeccion">🔍 Inspección Visual</option>
                  <option value="registro">📦 Registro de Entrada</option>
                </select>
              </div>
              {photos.pendingEstado && (
                <div className="bg-amber-50 border border-amber-300 rounded p-2 text-xs text-amber-800">
                  ⚠️ Cambio de estado a <b>{photos.pendingEstado}</b>: adjunta de 1 a 4 fotos (obligatorio).
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-0.5">Fotos (máx. 4)</label>
                <button onClick={() => fileRef.current?.click()} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold">➕ Agregar fotos</button>
                <div className="mt-2 space-y-1">
                  {photos.files.map((f) => (
                    <div key={f.id} className="flex items-center justify-between bg-slate-50 rounded px-2 py-1 text-xs">
                      <span>🖼️ {f.name}</span>
                      <button onClick={() => setPhotos((p) => (p ? { ...p, files: p.files.filter((x) => x.id !== f.id) } : p))} className="text-red-500 font-bold">✕</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2">
              <button onClick={() => setPhotos(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm">Cancelar</button>
              <button onClick={enviarPhotos} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold disabled:opacity-50">
                {saving ? "…" : "📨 Enviar a Telegram + Drive"}
              </button>
            </div>
          </div>
        </div>
      )}

      {logs && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 rounded-t-2xl bg-slate-900 text-white font-bold flex justify-between">
              📋 {logs.title}
              <button onClick={() => setLogs(null)}>✕</button>
            </div>
            <div className="p-0 overflow-auto">
              <table className="w-full text-xs">
                <thead><tr className="bg-slate-800 text-white">{logs.headers.map((h, i) => <th key={i} className="p-2 text-left whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>
                  {logs.rows.length === 0 && <tr><td colSpan={Math.max(logs.headers.length, 1)} className="p-6 text-center text-slate-400">Sin registros</td></tr>}
                  {logs.rows.map((row, i) => (
                    <tr key={i} className="border-b border-slate-100">{row.map((cell, ci) => <td key={ci} className="p-2 whitespace-nowrap">{cell}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {scannerOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          <div className="p-3 flex justify-between items-center text-white">
            <span className="font-bold">📷 Escanear código</span>
            <button onClick={() => setScannerOpen(false)} className="px-3 py-1 border border-white/40 rounded">✕</button>
          </div>
          <div className="flex-1 relative overflow-hidden">
            <video ref={videoRef} muted autoPlay playsInline className="w-full h-full object-cover" />
            <div className="absolute left-[10%] right-[10%] top-1/2 h-0.5 bg-red-500 opacity-70"></div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] w-[90%] max-w-[360px]">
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