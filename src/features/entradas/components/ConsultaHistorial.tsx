import { useEffect, useRef, useState } from "react";
import { api } from "../utils/gasClient";
import { consultarHistorialEnSupabase, consultarHistorialPorRangoEnSupabase, descargarHistorialCSV, actualizarEntradaEnSupabase, eliminarEntradaEnSupabase, type CambiosHistorialSupabase } from "../utils/entradasSupabaseService";
import { preloadEntradas } from "../utils/cacheEntradas";
import { compressImageFile } from "../utils/fotoUtils";
import { generarEtiquetaPDF, abrirPDFBase64, type EtiquetaItem } from "../utils/generarEtiquetaPDF";

const COL_OPTIONS = [
  { v: "0", l: "FECHA" }, { v: "1", l: "PR" }, { v: "2", l: "PO" }, { v: "3", l: "SUPPLIER" },
  { v: "4", l: "FACTURA" }, { v: "6", l: "CODE" }, { v: "7", l: "DESCRIPTION" },
  { v: "10", l: "GATE ENTRY" }, { v: "11", l: "GIN" }, { v: "12", l: "BUYER" },
  { v: "13", l: "USER" }, { v: "14", l: "LOCATION" }, { v: "16", l: "ELABORADO POR" }, { v: "17", l: "RGP." },
];

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";
const LBL = "block text-xs font-semibold text-slate-500 mb-0.5";

interface Cambios { gateEntry: string; gin: string; ubicacion: string; comentarios: string; elaboradoPor: string; }
interface QueueItem { entryId: string; rowIndex: number; cambios: Cambios; photoBase64: string | null; label: string; }
interface EditMeta { entryId: string; rowIndex: number; photoBase64: string | null; code: string; po: string; desc: string; qty: string; factura: string; }
interface ToastState { msg: string; type: "success" | "error" | "info"; }

export function ConsultaHistorial() {
  const [col, setCol] = useState("");
  const [term, setTerm] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [fechaDesde, setFechaDesde] = useState(() => new Date().toISOString().split("T")[0]);
  const [fechaHasta, setFechaHasta] = useState(() => new Date().toISOString().split("T")[0]);
  const [descargandoCsv, setDescargandoCsv] = useState(false);

  const [elaboradoPorOpciones, setElaboradoPorOpciones] = useState<string[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [guardandoLote, setGuardandoLote] = useState(false);

  const [editMeta, setEditMeta] = useState<EditMeta | null>(null);
  const [editForm, setEditForm] = useState<Cambios>({ gateEntry: "", gin: "", ubicacion: "", comentarios: "", elaboradoPor: "" });
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);

  const [deleteState, setDeleteState] = useState<{ entryId: string; rowIndex: number } | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const [reimprOpen, setReimprOpen] = useState(false);
  const [reimprCount, setReimprCount] = useState(0);
  const [pdfFiles, setPdfFiles] = useState<Record<string, string> | null>(null);
  const [imprimiendo, setImprimiendo] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const cameraEditRef = useRef<HTMLInputElement>(null);
  const sortAscRef = useRef(true);

  const showToast = (msg: string, type: ToastState["type"] = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  useEffect(() => {
    api<{ success: boolean; opciones?: string[] }>("getElaboradoPorOpciones", {})
      .then((r) => { if (r.success && r.opciones) setElaboradoPorOpciones(r.opciones); })
      .catch(() => undefined);
  }, []);

  const setResults = (h: string[], r: string[][]) => {
    setHeaders(h);
    setRows(r);
    setSelected(new Array(r.length).fill(false));
  };

  const desdeServer = async (termV: string, colV: string, background: boolean, localRows: string[][] | null) => {
    if (!background) setBuscando(true);
    try {
      const res = await api<{ success: boolean; headers?: string[]; items?: string[][]; error?: string; elaboradoPorOpciones?: string[] }>(
        "consultarRegistros", { termino: termV, colIndex: colV }
      );
      if (!res.success) { if (!background) showToast(res.error || "Error", "error"); return; }
      if (res.elaboradoPorOpciones) setElaboradoPorOpciones(res.elaboradoPorOpciones);
      if (background && localRows) {
        if (JSON.stringify(localRows) !== JSON.stringify(res.items)) {
          setResults(res.headers || [], res.items || []);
          showToast("Se detectaron cambios. Vista actualizada.", "info");
              }
      } else if (!background) {
        setResults(res.headers || [], res.items || []);
        showToast((res.items || []).length + " resultado(s)");
      }
    } catch (e) {
      if (!background) showToast((e as Error).message, "error");
    } finally {
      if (!background) setBuscando(false);
    }
  };

  const runConsulta = async () => {
    if (!col) { showToast("Selecciona una columna", "error"); return; }
    if (!term.trim()) { showToast("Ingresa un valor", "error"); return; }
    setBuscando(true);
    try {
      const res = await consultarHistorialEnSupabase(term, col);
      if (!res.success) {
        showToast(res.error || "Error consultando Supabase", "error");
        return;
      }
      setResults(res.headers, res.rows);
      showToast(res.rows.length + " resultado(s) — Supabase");
    } catch (e) {
      showToast((e as Error).message, "error");
    } finally {
      setBuscando(false);
    }
  };

  const sortRows = (colIndex: number) => {
    const asc = sortAscRef.current;
    setRows((prev) => {
      const copy = prev.slice();
      copy.sort((a, b) => {
        const vA = (a[colIndex] || "").toString().toUpperCase();
        const vB = (b[colIndex] || "").toString().toUpperCase();
        return asc ? vA.localeCompare(vB) : vB.localeCompare(vA);
      });
      return copy;
    });
    sortAscRef.current = !asc;
  };

  const handleDescargarRango = async () => {
    setDescargandoCsv(true);
    try {
      const res = await consultarHistorialPorRangoEnSupabase(fechaDesde, fechaHasta, term, col);
      if (!res.success) {
        showToast(res.error || "No se pudo consultar el rango de fechas", "error");
        return;
      }
      if (!res.rows.length) {
        showToast("No hay registros en ese rango de fechas", "info");
        return;
      }
      descargarHistorialCSV(res.headers, res.rows, fechaDesde, fechaHasta);
      showToast("CSV descargado (" + res.rows.length + " registro(s))");
    } catch (e) {
      showToast((e as Error).message, "error");
    } finally {
      setDescargandoCsv(false);
    }
  };

  const getSelIdxs = (): number[] => {
    const out: number[] = [];
    selected.forEach((v, i) => { if (v) out.push(i); });
    return out;
  };

  const applyEnMemoria = (rowIndex: number, cambios: Cambios) => {
    setRows((prev) => prev.map((r, i) => {
      if (i !== rowIndex) return r;
      return r.map((cell, ci) => {
        if (ci === 10) return (cambios.gateEntry || "").toUpperCase();
        if (ci === 11) return (cambios.gin || "").toUpperCase();
        if (ci === 14) return (cambios.ubicacion || "").toUpperCase();
        if (ci === 15) return (cambios.comentarios || "").toUpperCase();
        if (ci === 16) return cambios.elaboradoPor;
        return cell;
      });
    }));
  };

  const abrirEdicion = (i: number) => {
    const row = rows[i];
    if (!row) return;
    const eid = row[18] || "";
    if (!eid) { showToast("Registro sin ID", "error"); return; }
    setEditMeta({ entryId: eid, rowIndex: i, photoBase64: null, code: row[6] || "—", po: row[2] || "—", desc: row[7] || "—", qty: row[8] || "—", factura: row[4] || "N/A" });
    setEditForm({ gateEntry: row[10] || "", gin: row[11] || "", ubicacion: row[14] || "", comentarios: row[15] || "", elaboradoPor: row[16] || "" });
  };

  const cerrarEdicion = () => { setEditMeta(null); setEditForm({ gateEntry: "", gin: "", ubicacion: "", comentarios: "", elaboradoPor: "" }); };

  const onPhotoEditChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const res = await compressImageFile(f);
      setEditMeta((prev) => (prev ? { ...prev, photoBase64: res.compressed } : prev));
      showToast("Foto lista");
    } catch { showToast("Error leyendo imagen", "error"); }
  };

  const guardarEdicion = async () => {
    if (!editMeta) return;
    setGuardandoEdicion(true);
    try {
      const supa = await actualizarEntradaEnSupabase(editMeta.entryId, editForm as CambiosHistorialSupabase);
      if (!supa.success) { showToast(supa.error || "Error en Supabase", "error"); return; }
      const res = await api<{ success: boolean; message?: string; error?: string }>(
        "actualizarRegistro", { entryId: editMeta.entryId, cambios: editForm, imageBase64: editMeta.photoBase64 }
      );
      if (res.success || supa.success) {
        showToast(res.message || "✅ Registro actualizado");
        applyEnMemoria(editMeta.rowIndex, editForm);
        cerrarEdicion();
      } else showToast(res.error || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setGuardandoEdicion(false); }
  };

  const encolarEdicion = () => {
    if (!editMeta) return;
    const row = rows[editMeta.rowIndex] || [];
    const label = (row[6] || row[2] || "?") + " ·" + editMeta.entryId.slice(-5);
    const item: QueueItem = { entryId: editMeta.entryId, rowIndex: editMeta.rowIndex, cambios: { ...editForm }, photoBase64: editMeta.photoBase64, label };
    setQueue((prev) => {
      const idx = prev.findIndex((q) => q.entryId === item.entryId);
      if (idx >= 0) { const copy = prev.slice(); copy[idx] = item; return copy; }
      return prev.concat([item]);
    });
    cerrarEdicion();
    showToast("En cola (" + (queue.length + 1) + ")");
  };

  const guardarLote = async () => {
    if (!queue.length) return;
    setGuardandoLote(true);
    const snap = queue.slice();
    let ok = 0, err = 0;
    for (const item of snap) {
      try {
        const supa = await actualizarEntradaEnSupabase(item.entryId, item.cambios as CambiosHistorialSupabase);
        if (!supa.success) { err++; continue; }
        const res = await api<{ success: boolean }>(
          "actualizarRegistro", { entryId: item.entryId, cambios: item.cambios, imageBase64: item.photoBase64 }
        );
        if (res.success || supa.success) { ok++; applyEnMemoria(item.rowIndex, item.cambios); }
        else err++;
      } catch { err++; }
    }
    setQueue([]);
    setGuardandoLote(false);
    showToast("✅ Lote: " + ok + " OK" + (err ? " · " + err + " err" : ""));
    window.setTimeout(() => runConsulta(), 1400);
  };

  const confirmarBorrado = async () => {
    if (!deleteState) return;
    setEliminando(true);
    try {
      const supa = await eliminarEntradaEnSupabase(deleteState.entryId);
      if (!supa.success) { showToast(supa.error || "Error al eliminar en Supabase", "error"); return; }
      const res = await api<{ success: boolean; message?: string; error?: string }>("eliminarRegistro", { entryId: deleteState.entryId });
      if (res.success || supa.success) {
        showToast(res.message || "🗑️ Eliminado");
        const idx = deleteState.rowIndex;
        setRows((prev) => prev.filter((_, i) => i !== idx));
        setSelected((prev) => prev.filter((_, i) => i !== idx));
        setDeleteState(null);
      } else showToast(res.error || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setEliminando(false); }
  };

  const eliminarSeleccionados = async () => {
    const idxs = getSelIdxs();
    if (!idxs.length) { showToast("Selecciona al menos 1 registro", "error"); return; }
    if (!window.confirm("¿Eliminar " + idxs.length + " registro(s)? Esta acción no se puede deshacer.")) return;
    setEliminando(true);
    const toDelete = idxs.map((i) => ({ idx: i, eid: (rows[i] || [])[18] || "" })).filter((x) => x.eid);
    if (!toDelete.length) { setEliminando(false); showToast("Sin IDs válidos para eliminar", "error"); return; }
    const results = await Promise.allSettled(
      toDelete.map(async (x) => {
        const supa = await eliminarEntradaEnSupabase(x.eid);
        if (!supa.success) return { success: false };
        const res = await api<{ success: boolean }>("eliminarRegistro", { entryId: x.eid });
        return { success: !!(res.success || supa.success) };
      })
    );
    let ok = 0;
    const deleted = new Set<number>();
    results.forEach((res, ri) => {
      if (res.status === "fulfilled" && res.value.success) { ok++; deleted.add(toDelete[ri].idx); }
    });
    setRows((prev) => prev.filter((_, i) => !deleted.has(i)));
    setSelected((prev) => prev.filter((_, i) => !deleted.has(i)));
    setEliminando(false);
    showToast("✅ " + ok + " eliminado(s)" + (ok < toDelete.length ? " · " + (toDelete.length - ok) + " error(es)" : ""));
  };

  const abrirReimprimir = () => {
    const idxs = getSelIdxs();
    if (!idxs.length) { showToast("Selecciona al menos 1 registro", "error"); return; }
    setReimprCount(idxs.length);
    setReimprOpen(true);
  };

  const ejecutarReimprimir = async (tipo: "SENCILLA" | "DOBLE" | "TRIPLE") => {
    setReimprOpen(false);
    const idxs = getSelIdxs();
    if (!idxs.length) return;
    const items: EtiquetaItem[] = idxs.map((i) => {
      const r = rows[i] || [];
      return {
        code: r[6] || "", description: r[7] || "", qty: r[8] || "", ubicacion: r[14] || "",
        location: r[14] || "", user: r[13] || "", factura: r[4] || "", po: r[2] || "",
        gin: r[11] || "", elaboradoPor: r[16] || "", fechaFactura: r[0] || "",
        imprimir: tipo, copies: 1,
      };
    });
    setImprimiendo(true);
    try {
      const archivos = await generarEtiquetaPDF(items);
      if (!Object.keys(archivos).length) { showToast("Sin etiquetas generadas", "error"); return; }
      setPdfFiles(archivos);
    } catch (e) { showToast("Error PDF: " + (e as Error).message, "error"); }
    finally { setImprimiendo(false); }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-3">
      <input ref={cameraEditRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={onPhotoEditChange} />

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">🔎 Búsqueda</div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="md:col-span-4">
            <label className={LBL}>Columna</label>
            <select value={col} onChange={(e) => setCol(e.target.value)} className={INP + " bg-white"}>
              <option value="">Selecciona columna…</option>
              {COL_OPTIONS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
            </select>
          </div>
          <div className="md:col-span-5">
            <label className={LBL}>Valor</label>
            <input value={term} onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") runConsulta(); }}
              placeholder="Escribe aquí…" className={INP + " uppercase"} />
          </div>
          <div className="md:col-span-3 flex items-end">
            <button onClick={runConsulta} disabled={buscando}
              className="w-full py-1.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50">
              {buscando ? "…" : "🔍 Buscar"}
            </button>
          </div>
          <div className="md:col-span-4">
            <label className={LBL}>Desde</label>
            <input type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} className={INP} />
          </div>
          <div className="md:col-span-4">
            <label className={LBL}>Hasta</label>
            <input type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} className={INP} />
          </div>
          <div className="md:col-span-4 flex items-end">
            <button type="button" onClick={handleDescargarRango} disabled={descargandoCsv}
              className="w-full py-1.5 bg-emerald-600 text-white rounded-lg text-sm font-bold hover:bg-emerald-700 disabled:opacity-50">
              {descargandoCsv ? "…" : "⬇️ Descargar CSV"}
            </button>
          </div>
        </div>
      </div>

      {queue.length > 0 && (
        <div className="rounded-xl border-2 border-blue-500 bg-gradient-to-br from-indigo-50 to-sky-50 p-3">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm"> Edición Masiva</span>
              <span className="bg-blue-600 text-white text-xs px-2 py-0.5 rounded-full font-bold">{queue.length} pendientes</span>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setQueue([]); showToast("Cola limpiada"); }}
                className="px-3 py-1 text-xs font-semibold border border-red-300 text-red-600 rounded-lg bg-white hover:bg-red-50">🗑️ Limpiar</button>
              <button onClick={guardarLote} disabled={guardandoLote}
                className="px-3 py-1 text-xs font-bold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {guardandoLote ? "…" : "💾 Guardar Todo"}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {queue.map((q, i) => (
              <span key={q.entryId} className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 border border-amber-300 rounded-full px-2 py-0.5 text-xs font-semibold">
                ⏳ {q.label}
                <button onClick={() => setQueue((prev) => prev.filter((_, j) => j !== i))} className="cursor-pointer font-bold">✕</button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setSelected(rows.map(() => true))} className="px-3 py-1 text-xs font-bold border border-slate-300 rounded-lg bg-white hover:bg-slate-50">☑️ Todo</button>
          <button onClick={() => setSelected(rows.map(() => false))} className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50">Ninguno</button>
          <button onClick={eliminarSeleccionados} disabled={eliminando} className="px-3 py-1 text-xs font-bold border border-red-300 text-red-600 rounded-lg bg-white hover:bg-red-50 disabled:opacity-50">🗑️ Eliminar sel.</button>
          <button onClick={abrirReimprimir} disabled={imprimiendo} className="px-3 py-1 text-xs font-bold bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50">🖨️ Reimprimir sel.</button>
        </div>
        <span className="text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full">{rows.length} resultados</span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full text-xs">
            <thead>
              <tr className="bg-slate-800 text-white">
                <th className="p-2 w-8"><input type="checkbox" checked={selected.length > 0 && selected.every(Boolean)} onChange={(e) => setSelected(rows.map(() => e.target.checked))} className="accent-blue-500" /></th>
                <th className="p-2 w-8">#</th>
                <th className="p-2 w-24">Acciones</th>
                {headers.map((hd, i) => (
                  
                  <th key={i} onClick={() => sortRows(i)} className="p-2 text-left cursor-pointer hover:bg-slate-700 whitespace-nowrap" title={"Ordenar por " + hd}>
                    {hd} ⇅
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={23} className="text-center text-slate-400 py-10">Esperando consulta…</td></tr>
              )}
              {rows.map((row, i) => {
                const eid = row[18] || "";
                const msgId = row[17] || "";
                return (
                  <tr key={i} className={"border-b border-slate-100 hover:bg-blue-50 " + (selected[i] ? "bg-blue-50" : "")}>
                    <td className="p-2 text-center"><input type="checkbox" checked={!!selected[i]} onChange={(e) => setSelected((prev) => prev.map((v, j) => (j === i ? e.target.checked : v)))} className="accent-blue-600" /></td>
                    <td className="p-2 text-slate-400">{i + 1}</td>
                    <td className="p-2 whitespace-nowrap">
                      {msgId && (
                        <a href={"https://t.me/c/3468740585/" + msgId} target="_blank" rel="noreferrer" title="Ver foto en Telegram"
                          className="inline-block px-2 py-1 mr-1 border border-sky-300 text-sky-600 rounded hover:bg-sky-50">✈️</a>
                      )}
                      <button onClick={() => abrirEdicion(i)} title="Editar"
                        className="inline-block px-2 py-1 mr-1 border border-amber-300 text-amber-600 rounded hover:bg-amber-50">✏️</button>
                      <button onClick={() => setDeleteState({ entryId: eid, rowIndex: i })} disabled={!eid} title="Eliminar"
                        className="inline-block px-2 py-1 border border-red-300 text-red-600 rounded hover:bg-red-50 disabled:opacity-40">🗑️</button>
                    </td>
                    {row.map((cell, ci) => (
                      
                      ci === 18 ? <td key={ci} className="p-2"><span className="font-mono text-[10px] bg-purple-700 text-white px-1.5 py-0.5 rounded">{cell || "—"}</span></td> :
                      ci === 7 ? <td key={ci} className="p-2"><a href={"https://www.google.com/search?q=" + encodeURIComponent(cell)} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">🔍 {cell}</a></td> :
                      <td key={ci} className="p-2 whitespace-nowrap">{cell}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editMeta && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 rounded-t-2xl text-white font-bold flex justify-between items-center" style={{ background: "linear-gradient(135deg,#ff8c00,#ffc107)" }}>
              <div>
                ✏️ Editar Registro
                <div className="font-mono text-[10px] opacity-90">ID: {editMeta.entryId}</div>
              </div>
              <button onClick={cerrarEdicion} className="text-white/90 hover:text-white">✕</button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><div className="text-[10px] font-bold text-slate-400 uppercase">Código</div><div className="font-bold text-blue-600">{editMeta.code}</div></div>
                <div><div className="text-[10px] font-bold text-slate-400 uppercase">PO</div><div className="font-bold">{editMeta.po}</div></div>
                <div className="col-span-2"><div className="text-[10px] font-bold text-slate-400 uppercase">Descripción</div><div>{editMeta.desc}</div></div>
                <div><div className="text-[10px] font-bold text-slate-400 uppercase">Cantidad</div><div className="font-bold">{editMeta.qty}</div></div>
                <div><div className="text-[10px] font-bold text-slate-400 uppercase">Factura</div><div className="font-bold">{editMeta.factura}</div></div>
              </div>
              <div>
                <label className={LBL}>📷 Foto evidencia</label>
                <div className="flex items-center gap-3">
                  <button onClick={() => cameraEditRef.current?.click()}
                    className={"w-20 h-20 rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-xs " + (editMeta.photoBase64 ? "border-teal-500 bg-teal-50" : "border-slate-300 bg-slate-50 text-slate-400 hover:border-blue-400")}>
                    {editMeta.photoBase64 ? <img src={editMeta.photoBase64} alt="foto" className="w-full h-full object-cover rounded-xl" /> : <>📷<span>Foto</span></>}
                  </button>
                  <small className="text-slate-500">Nueva foto → nuevo msg Telegram.<br />Sin foto → edita msg existente.</small>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className={LBL}>Gate Entry</label><input value={editForm.gateEntry} onChange={(e) => setEditForm((p) => ({ ...p, gateEntry: e.target.value }))} placeholder="GE-001" className={INP + " uppercase"} /></div>
                <div><label className={LBL}>GIN</label><input value={editForm.gin} onChange={(e) => setEditForm((p) => ({ ...p, gin: e.target.value }))} placeholder="GIN-2024" className={INP + " uppercase"} /></div>
                <div className="col-span-2"><label className={LBL}>Ubicación</label><input value={editForm.ubicacion} onChange={(e) => setEditForm((p) => ({ ...p, ubicacion: e.target.value }))} placeholder="ALMACEN-A1" className={INP + " uppercase"} /></div>
                <div className="col-span-2"><label className={LBL}>Comentarios</label><textarea rows={2} value={editForm.comentarios} onChange={(e) => setEditForm((p) => ({ ...p, comentarios: e.target.value }))} className={INP + " uppercase resize-none"} /></div>
                <div className="col-span-2"><label className={LBL}>Elaborado Por</label>
                  <select value={editForm.elaboradoPor} onChange={(e) => setEditForm((p) => ({ ...p, elaboradoPor: e.target.value }))} className={INP + " bg-white"}>
                    <option value="">Seleccione…</option>
                    {elaboradoPorOpciones.map((op) => <option key={op} value={op}>{op}</option>)}
                    {editForm.elaboradoPor && !elaboradoPorOpciones.includes(editForm.elaboradoPor) && <option value={editForm.elaboradoPor}>{editForm.elaboradoPor}</option>}
                  </select>
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex gap-2 justify-end flex-wrap">
              <button onClick={cerrarEdicion} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50">Cancelar</button>
              <button onClick={encolarEdicion} className="px-4 py-2 border border-blue-400 text-blue-600 rounded-lg text-sm font-bold hover:bg-blue-50">⏳ Agregar a cola</button>
              <button onClick={guardarEdicion} disabled={guardandoEdicion} className="px-4 py-2 bg-amber-500 text-white rounded-lg text-sm font-bold hover:bg-amber-600 disabled:opacity-50">
                {guardandoEdicion ? "…" : "💾 Guardar ahora"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteState && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm">
            <div className="px-5 py-4 rounded-t-2xl text-white font-bold flex justify-between items-center" style={{ background: "linear-gradient(135deg,#e53e3e,#c53030)" }}>
              ⚠️ Confirmar Eliminación
              <button onClick={() => setDeleteState(null)} className="text-white/90 hover:text-white">✕</button>
            </div>
            <div className="p-5 text-sm">
              <p className="mb-3">¿Eliminar este registro de forma permanente?</p>
              <div className="font-mono text-xs bg-slate-100 rounded p-2">ID: {deleteState.entryId}</div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex gap-2 justify-end">
              <button onClick={() => setDeleteState(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50">Cancelar</button>
              <button onClick={confirmarBorrado} disabled={eliminando} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-bold hover:bg-red-700 disabled:opacity-50">
                {eliminando ? "…" : "🗑️ Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {reimprOpen && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm">
            <div className="px-5 py-4 rounded-t-2xl text-white font-bold flex justify-between items-center" style={{ background: "linear-gradient(135deg,#e53e3e,#c53030)" }}>
              🖨️ Reimprimir Etiquetas
              <button onClick={() => setReimprOpen(false)} className="text-white/90 hover:text-white">✕</button>
            </div>
            <div className="p-5 space-y-2">
              <p className="text-xs text-slate-500 mb-2">{reimprCount} registro(s) seleccionado(s). Elige el tipo:</p>
              <button onClick={() => ejecutarReimprimir("SENCILLA")} className="w-full px-4 py-3 border border-red-400 text-red-600 rounded-xl font-bold hover:bg-red-50">📄 Sencilla (1 por página)</button>
              <button onClick={() => ejecutarReimprimir("DOBLE")} className="w-full px-4 py-3 border border-amber-400 text-amber-600 rounded-xl font-bold hover:bg-amber-50">📄 Doble (2 por página)</button>
              <button onClick={() => ejecutarReimprimir("TRIPLE")} className="w-full px-4 py-3 border border-blue-400 text-blue-600 rounded-xl font-bold hover:bg-blue-50">📄 Triple (3 por página)</button>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 text-right">
              <button onClick={() => setReimprOpen(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {pdfFiles && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 text-white font-bold flex justify-between items-center" style={{ background: "linear-gradient(135deg,#e53e3e,#c53030)" }}>
              📄 Etiquetas Listas
              <button onClick={() => setPdfFiles(null)} className="text-white/90 hover:text-white">✕</button>
            </div>
            <div className="p-5 grid gap-2">
              {Object.entries(pdfFiles).map(([tipo, b64]) => (
                <button key={tipo} onClick={() => abrirPDFBase64(b64)}
                  className="w-full text-left px-4 py-3 border border-red-300 text-red-600 rounded-xl font-bold hover:bg-red-50">
                  📄 Etiquetas {tipo}
                </button>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 text-right">
              <button onClick={() => setPdfFiles(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50">Cerrar</button>
            </div>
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