import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowUpDown,
  Camera,
  CheckSquare,
  Clock,
  Download,
  FileText,
  Loader2,
  Pencil,
  Printer,
  Save,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../utils/gasClient";
import {
  consultarHistorialEnSupabase,
  consultarHistorialPorRangoEnSupabase,
  descargarHistorialCSV,
  actualizarEntradaEnSupabase,
  eliminarEntradaEnSupabase,
  type CambiosHistorialSupabase,
} from "../utils/entradasSupabaseService";
import { compressImageFile } from "../utils/fotoUtils";
import { generarEtiquetaPDF, abrirPDFBase64, type EtiquetaItem } from "../utils/generarEtiquetaPDF";
import { useDebounce } from "../hooks/useDebounce";

const COL_OPTIONS = [
  { v: "0", l: "FECHA" },
  { v: "1", l: "PR" },
  { v: "2", l: "PO" },
  { v: "3", l: "SUPPLIER" },
  { v: "4", l: "FACTURA" },
  { v: "6", l: "CODE" },
  { v: "7", l: "DESCRIPTION" },
  { v: "10", l: "GATE ENTRY" },
  { v: "11", l: "GIN" },
  { v: "12", l: "BUYER" },
  { v: "13", l: "USER" },
  { v: "14", l: "LOCATION" },
  { v: "16", l: "ELABORADO POR" },
  { v: "17", l: "RGP." },
];

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";
const LBL = "block text-xs font-semibold text-slate-500 mb-0.5";

interface Cambios {
  gateEntry: string;
  gin: string;
  ubicacion: string;
  comentarios: string;
  elaboradoPor: string;
}
interface QueueItem {
  entryId: string;
  rowIndex: number;
  cambios: Cambios;
  photoBase64: string | null;
  label: string;
}
interface EditMeta {
  entryId: string;
  rowIndex: number;
  photoBase64: string | null;
  code: string;
  po: string;
  desc: string;
  qty: string;
  factura: string;
}

export function ConsultaHistorial() {
  const [col, setCol] = useState("");
  const [term, setTerm] = useState("");
  const debouncedTerm = useDebounce(term, 350);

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
  const [editForm, setEditForm] = useState<Cambios>({
    gateEntry: "",
    gin: "",
    ubicacion: "",
    comentarios: "",
    elaboradoPor: "",
  });
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);

  const [deleteState, setDeleteState] = useState<{ entryId: string; rowIndex: number } | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const [reimprOpen, setReimprOpen] = useState(false);
  const [reimprCount, setReimprCount] = useState(0);
  const [pdfFiles, setPdfFiles] = useState<Record<string, string> | null>(null);
  const [imprimiendo, setImprimiendo] = useState(false);

  const cameraEditRef = useRef<HTMLInputElement>(null);
  const sortAscRef = useRef(true);
  const hasSearchedOnceRef = useRef(false);

  useEffect(() => {
    api<{ success: boolean; opciones?: string[] }>("getElaboradoPorOpciones", {})
      .then((r) => {
        if (r.success && r.opciones) setElaboradoPorOpciones(r.opciones);
      })
      .catch(() => undefined);
  }, []);

  const setResults = (h: string[], r: string[][]) => {
    setHeaders(h);
    setRows(r);
    setSelected(new Array(r.length).fill(false));
  };

  const ejecutarConsulta = async (valorTerm: string, valorCol: string, silent = false) => {
    if (!valorCol) {
      if (!silent) toast.error("Selecciona una columna");
      return;
    }
    if (!valorTerm.trim()) {
      if (!silent) toast.error("Ingresa un valor");
      return;
    }
    setBuscando(true);
    try {
      const res = await consultarHistorialEnSupabase(valorTerm, valorCol);
      if (!res.success) {
        if (!silent) toast.error(res.error || "Error consultando Supabase");
        return;
      }
      hasSearchedOnceRef.current = true;
      setResults(res.headers, res.rows);
      if (!silent) toast.success(`${res.rows.length} resultado(s) — Supabase`);
    } catch (e) {
      if (!silent) toast.error((e as Error).message);
    } finally {
      setBuscando(false);
    }
  };

  useEffect(() => {
    if (col && debouncedTerm.trim().length >= 2 && hasSearchedOnceRef.current) {
      void ejecutarConsulta(debouncedTerm, col, true);
    }
  }, [debouncedTerm, col]);

  const runConsulta = async () => {
    await ejecutarConsulta(term, col, false);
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
        toast.error(res.error || "No se pudo consultar el rango de fechas");
        return;
      }
      if (!res.rows.length) {
        toast.info("No hay registros en ese rango de fechas");
        return;
      }
      descargarHistorialCSV(res.headers, res.rows, fechaDesde, fechaHasta);
      toast.success(`CSV descargado (${res.rows.length} registro(s))`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDescargandoCsv(false);
    }
  };

  const getSelIdxs = (): number[] => {
    const out: number[] = [];
    selected.forEach((v, i) => {
      if (v) out.push(i);
    });
    return out;
  };

  const applyEnMemoria = (rowIndex: number, cambios: Cambios) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== rowIndex) return r;
        return r.map((cell, ci) => {
          if (ci === 10) return (cambios.gateEntry || "").toUpperCase();
          if (ci === 11) return (cambios.gin || "").toUpperCase();
          if (ci === 14) return (cambios.ubicacion || "").toUpperCase();
          if (ci === 15) return (cambios.comentarios || "").toUpperCase();
          if (ci === 16) return cambios.elaboradoPor;
          return cell;
        });
      })
    );
  };

  const abrirEdicion = (i: number) => {
    const row = rows[i];
    if (!row) return;
    const eid = row[18] || "";
    if (!eid) {
      toast.error("Registro sin ID");
      return;
    }
    setEditMeta({
      entryId: eid,
      rowIndex: i,
      photoBase64: null,
      code: row[6] || "—",
      po: row[2] || "—",
      desc: row[7] || "—",
      qty: row[8] || "—",
      factura: row[4] || "N/A",
    });
    setEditForm({
      gateEntry: row[10] || "",
      gin: row[11] || "",
      ubicacion: row[14] || "",
      comentarios: row[15] || "",
      elaboradoPor: row[16] || "",
    });
  };

  const cerrarEdicion = () => {
    setEditMeta(null);
    setEditForm({ gateEntry: "", gin: "", ubicacion: "", comentarios: "", elaboradoPor: "" });
  };

  const onPhotoEditChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const res = await compressImageFile(f);
      setEditMeta((prev) => (prev ? { ...prev, photoBase64: res.compressed } : prev));
      toast.success("Foto lista");
    } catch {
      toast.error("Error leyendo imagen");
    }
  };

  const guardarEdicion = async () => {
    if (!editMeta) return;
    setGuardandoEdicion(true);
    try {
      const supa = await actualizarEntradaEnSupabase(editMeta.entryId, editForm as CambiosHistorialSupabase);
      if (!supa.success) {
        toast.error(supa.error || "Error en Supabase");
        return;
      }
      const res = await api<{ success: boolean; message?: string; error?: string }>(
        "actualizarRegistro",
        { entryId: editMeta.entryId, cambios: editForm, imageBase64: editMeta.photoBase64 }
      );
      if (res.success || supa.success) {
        toast.success(res.message || "Registro actualizado");
        applyEnMemoria(editMeta.rowIndex, editForm);
        cerrarEdicion();
      } else {
        toast.error(res.error || "Error");
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const encolarEdicion = () => {
    if (!editMeta) return;
    const row = rows[editMeta.rowIndex] || [];
    const label = `${row[6] || row[2] || "?"} · ${editMeta.entryId.slice(-5)}`;
    const item: QueueItem = {
      entryId: editMeta.entryId,
      rowIndex: editMeta.rowIndex,
      cambios: { ...editForm },
      photoBase64: editMeta.photoBase64,
      label,
    };
    setQueue((prev) => {
      const idx = prev.findIndex((q) => q.entryId === item.entryId);
      if (idx >= 0) {
        const copy = prev.slice();
        copy[idx] = item;
        return copy;
      }
      return prev.concat([item]);
    });
    cerrarEdicion();
    toast.info(`En cola (${queue.length + 1})`);
  };

  const guardarLote = async () => {
    if (!queue.length) return;
    setGuardandoLote(true);
    const snap = queue.slice();
    let ok = 0;
    let err = 0;
    for (const item of snap) {
      try {
        const supa = await actualizarEntradaEnSupabase(item.entryId, item.cambios as CambiosHistorialSupabase);
        if (!supa.success) {
          err++;
          continue;
        }
        const res = await api<{ success: boolean }>(
          "actualizarRegistro",
          { entryId: item.entryId, cambios: item.cambios, imageBase64: item.photoBase64 }
        );
        if (res.success || supa.success) {
          ok++;
          applyEnMemoria(item.rowIndex, item.cambios);
        } else {
          err++;
        }
      } catch {
        err++;
      }
    }
    setQueue([]);
    setGuardandoLote(false);
    toast.success(`Lote: ${ok} OK${err ? ` · ${err} err` : ""}`);
    window.setTimeout(() => void runConsulta(), 1400);
  };

  const confirmarBorrado = async () => {
    if (!deleteState) return;
    setEliminando(true);
    try {
      const supa = await eliminarEntradaEnSupabase(deleteState.entryId);
      if (!supa.success) {
        toast.error(supa.error || "Error al eliminar en Supabase");
        return;
      }
      const res = await api<{ success: boolean; message?: string; error?: string }>(
        "eliminarRegistro",
        { entryId: deleteState.entryId }
      );
      if (res.success || supa.success) {
        toast.success(res.message || "Registro eliminado");
        const idx = deleteState.rowIndex;
        setRows((prev) => prev.filter((_, i) => i !== idx));
        setSelected((prev) => prev.filter((_, i) => i !== idx));
        setDeleteState(null);
      } else {
        toast.error(res.error || "Error");
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEliminando(false);
    }
  };

  const eliminarSeleccionados = async () => {
    const idxs = getSelIdxs();
    if (!idxs.length) {
      toast.error("Selecciona al menos 1 registro");
      return;
    }
    if (!window.confirm(`¿Eliminar ${idxs.length} registro(s)? Esta acción no se puede deshacer.`)) return;
    setEliminando(true);
    const toDelete = idxs
      .map((i) => ({ idx: i, eid: (rows[i] || [])[18] || "" }))
      .filter((x) => x.eid);
    if (!toDelete.length) {
      setEliminando(false);
      toast.error("Sin IDs válidos para eliminar");
      return;
    }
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
      if (res.status === "fulfilled" && res.value.success) {
        ok++;
        deleted.add(toDelete[ri].idx);
      }
    });
    setRows((prev) => prev.filter((_, i) => !deleted.has(i)));
    setSelected((prev) => prev.filter((_, i) => !deleted.has(i)));
    setEliminando(false);
    toast.success(`${ok} eliminado(s)${ok < toDelete.length ? ` · ${toDelete.length - ok} error(es)` : ""}`);
  };

  const abrirReimprimir = () => {
    const idxs = getSelIdxs();
    if (!idxs.length) {
      toast.error("Selecciona al menos 1 registro");
      return;
    }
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
        code: r[6] || "",
        description: r[7] || "",
        qty: r[8] || "",
        ubicacion: r[14] || "",
        location: r[14] || "",
        user: r[13] || "",
        factura: r[4] || "",
        po: r[2] || "",
        gin: r[11] || "",
        elaboradoPor: r[16] || "",
        fechaFactura: r[0] || "",
        imprimir: tipo,
        copies: 1,
      };
    });
    setImprimiendo(true);
    try {
      const archivos = await generarEtiquetaPDF(items);
      if (!Object.keys(archivos).length) {
        toast.error("Sin etiquetas generadas");
        return;
      }
      setPdfFiles(archivos);
    } catch (e) {
      toast.error(`Error PDF: ${(e as Error).message}`);
    } finally {
      setImprimiendo(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-3">
      <input
        ref={cameraEditRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={onPhotoEditChange}
      />

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
          <Search className="w-3.5 h-3.5" />
          <span>Búsqueda</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="md:col-span-4">
            <label className={LBL}>Columna</label>
            <select value={col} onChange={(e) => setCol(e.target.value)} className={INP + " bg-white"}>
              <option value="">Selecciona columna…</option>
              {COL_OPTIONS.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-5">
            <label className={LBL}>Valor</label>
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void runConsulta();
              }}
              placeholder="Escribe aquí…"
              className={INP + " uppercase"}
            />
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              onClick={() => void runConsulta()}
              disabled={buscando}
              className="w-full py-1.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              {buscando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>{buscando ? "Buscando…" : "Buscar"}</span>
            </button>
          </div>
          <div className="md:col-span-4">
            <label className={LBL}>Desde</label>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className={INP}
            />
          </div>
          <div className="md:col-span-4">
            <label className={LBL}>Hasta</label>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className={INP}
            />
          </div>
          <div className="md:col-span-4 flex items-end">
            <button
              type="button"
              onClick={() => void handleDescargarRango()}
              disabled={descargandoCsv}
              className="w-full py-1.5 bg-emerald-600 text-white rounded-lg text-sm font-bold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              {descargandoCsv ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{descargandoCsv ? "Exportando…" : "Descargar CSV"}</span>
            </button>
          </div>
        </div>
      </div>

      {queue.length > 0 && (
        <div className="rounded-xl border-2 border-blue-500 bg-gradient-to-br from-indigo-50 to-sky-50 p-3">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm">Edición Masiva</span>
              <span className="bg-blue-600 text-white text-xs px-2 py-0.5 rounded-full font-bold">
                {queue.length} pendientes
              </span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setQueue([]);
                  toast.info("Cola limpiada");
                }}
                className="px-3 py-1 text-xs font-semibold border border-red-300 text-red-600 rounded-lg bg-white hover:bg-red-50 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar</span>
              </button>
              <button
                onClick={() => void guardarLote()}
                disabled={guardandoLote}
                className="px-3 py-1 text-xs font-bold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-1"
              >
                {guardandoLote ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{guardandoLote ? "Guardando…" : "Guardar Todo"}</span>
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {queue.map((q, i) => (
              <span
                key={q.entryId}
                className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 border border-amber-300 rounded-full px-2 py-0.5 text-xs font-semibold"
              >
                <Clock className="w-3 h-3" />
                <span>{q.label}</span>
                <button
                  onClick={() => setQueue((prev) => prev.filter((_, j) => j !== i))}
                  className="cursor-pointer font-bold"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setSelected(rows.map(() => true))}
            className="px-3 py-1 text-xs font-bold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 inline-flex items-center gap-1"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Todo</span>
          </button>
          <button
            onClick={() => setSelected(rows.map(() => false))}
            className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50"
          >
            Ninguno
          </button>
          <button
            onClick={() => void eliminarSeleccionados()}
            disabled={eliminando}
            className="px-3 py-1 text-xs font-bold border border-red-300 text-red-600 rounded-lg bg-white hover:bg-red-50 disabled:opacity-50 inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Eliminar sel.</span>
          </button>
          <button
            onClick={abrirReimprimir}
            disabled={imprimiendo}
            className="px-3 py-1 text-xs font-bold bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50 inline-flex items-center gap-1"
          >
            {imprimiendo ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Printer className="w-3.5 h-3.5" />
            )}
            <span>{imprimiendo ? "Generando…" : "Reimprimir sel."}</span>
          </button>
        </div>
        <span className="text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full">
          {rows.length} resultados
        </span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full text-xs">
            <thead>
              <tr className="bg-slate-800 text-white">
                <th className="p-2 w-8">
                  <input
                    type="checkbox"
                    checked={selected.length > 0 && selected.every(Boolean)}
                    onChange={(e) => setSelected(rows.map(() => e.target.checked))}
                    className="accent-blue-500"
                  />
                </th>
                <th className="p-2 w-8">#</th>
                <th className="p-2 w-24">Acciones</th>
                {headers.map((hd, i) => (
                  <th
                    key={i}
                    onClick={() => sortRows(i)}
                    className="p-2 text-left cursor-pointer hover:bg-slate-700 whitespace-nowrap"
                    title={"Ordenar por " + hd}
                  >
                    <span className="inline-flex items-center gap-1">
                      <span>{hd}</span>
                      <ArrowUpDown className="w-3 h-3 opacity-75" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={23} className="text-center text-slate-400 py-10">
                    {buscando ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Consultando historial…</span>
                      </span>
                    ) : (
                      "Esperando consulta…"
                    )}
                  </td>
                </tr>
              )}
              {rows.map((row, i) => {
                const eid = row[18] || "";
                const msgId = row[17] || "";
                return (
                  <tr
                    key={i}
                    className={
                      "border-b border-slate-100 hover:bg-blue-50 " +
                      (selected[i] ? "bg-blue-50" : "")
                    }
                  >
                    <td className="p-2 text-center">
                      <input
                        type="checkbox"
                        checked={!!selected[i]}
                        onChange={(e) =>
                          setSelected((prev) => prev.map((v, j) => (j === i ? e.target.checked : v)))
                        }
                        className="accent-blue-600"
                      />
                    </td>
                    <td className="p-2 text-slate-400">{i + 1}</td>
                    <td className="p-2 whitespace-nowrap">
                      {msgId && (
                        <a
                          href={"https://t.me/c/3468740585/" + msgId}
                          target="_blank"
                          rel="noreferrer"
                          title="Ver foto en Telegram"
                          className="inline-flex items-center justify-center p-1.5 mr-1 border border-sky-300 text-sky-600 rounded hover:bg-sky-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        onClick={() => abrirEdicion(i)}
                        title="Editar"
                        className="inline-flex items-center justify-center p-1.5 mr-1 border border-amber-300 text-amber-600 rounded hover:bg-amber-50"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteState({ entryId: eid, rowIndex: i })}
                        disabled={!eid}
                        title="Eliminar"
                        className="inline-flex items-center justify-center p-1.5 border border-red-300 text-red-600 rounded hover:bg-red-50 disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                    {row.map((cell, ci) =>
                      ci === 18 ? (
                        <td key={ci} className="p-2">
                          <span className="font-mono text-[10px] bg-purple-700 text-white px-1.5 py-0.5 rounded">
                            {cell || "—"}
                          </span>
                        </td>
                      ) : ci === 7 ? (
                        <td key={ci} className="p-2">
                          <a
                            href={"https://www.google.com/search?q=" + encodeURIComponent(cell)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 hover:underline inline-flex items-center gap-1"
                          >
                            <Search className="w-3 h-3 shrink-0" />
                            <span>{cell}</span>
                          </a>
                        </td>
                      ) : (
                        <td key={ci} className="p-2 whitespace-nowrap">
                          {cell}
                        </td>
                      )
                    )}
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
            <div
              className="px-5 py-4 rounded-t-2xl text-white font-bold flex justify-between items-center"
              style={{ background: "linear-gradient(135deg,#ff8c00,#ffc107)" }}
            >
              <div>
                <div className="inline-flex items-center gap-1.5">
                  <Pencil className="w-4 h-4" />
                  <span>Editar Registro</span>
                </div>
                <div className="font-mono text-[10px] opacity-90">ID: {editMeta.entryId}</div>
              </div>
              <button onClick={cerrarEdicion} className="text-white/90 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Código</div>
                  <div className="font-bold text-blue-600">{editMeta.code}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">PO</div>
                  <div className="font-bold">{editMeta.po}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Descripción</div>
                  <div>{editMeta.desc}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Cantidad</div>
                  <div className="font-bold">{editMeta.qty}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Factura</div>
                  <div className="font-bold">{editMeta.factura}</div>
                </div>
              </div>
              <div>
                <label className={LBL}>Foto evidencia</label>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => cameraEditRef.current?.click()}
                    className={
                      "w-20 h-20 rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-xs gap-1 " +
                      (editMeta.photoBase64
                        ? "border-teal-500 bg-teal-50"
                        : "border-slate-300 bg-slate-50 text-slate-400 hover:border-blue-400")
                    }
                  >
                    {editMeta.photoBase64 ? (
                      <img
                        src={editMeta.photoBase64}
                        alt="foto"
                        className="w-full h-full object-cover rounded-xl"
                      />
                    ) : (
                      <>
                        <Camera className="w-4 h-4" />
                        <span>Foto</span>
                      </>
                    )}
                  </button>
                  <small className="text-slate-500">
                    Nueva foto → nuevo msg Telegram.
                    <br />
                    Sin foto → edita msg existente.
                  </small>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={LBL}>Gate Entry</label>
                  <input
                    value={editForm.gateEntry}
                    onChange={(e) => setEditForm((p) => ({ ...p, gateEntry: e.target.value }))}
                    placeholder="GE-001"
                    className={INP + " uppercase"}
                  />
                </div>
                <div>
                  <label className={LBL}>GIN</label>
                  <input
                    value={editForm.gin}
                    onChange={(e) => setEditForm((p) => ({ ...p, gin: e.target.value }))}
                    placeholder="GIN-2024"
                    className={INP + " uppercase"}
                  />
                </div>
                <div className="col-span-2">
                  <label className={LBL}>Ubicación</label>
                  <input
                    value={editForm.ubicacion}
                    onChange={(e) => setEditForm((p) => ({ ...p, ubicacion: e.target.value }))}
                    placeholder="ALMACEN-A1"
                    className={INP + " uppercase"}
                  />
                </div>
                <div className="col-span-2">
                  <label className={LBL}>Comentarios</label>
                  <textarea
                    rows={2}
                    value={editForm.comentarios}
                    onChange={(e) => setEditForm((p) => ({ ...p, comentarios: e.target.value }))}
                    className={INP + " uppercase resize-none"}
                  />
                </div>
                <div className="col-span-2">
                  <label className={LBL}>Elaborado Por</label>
                  <select
                    value={editForm.elaboradoPor}
                    onChange={(e) => setEditForm((p) => ({ ...p, elaboradoPor: e.target.value }))}
                    className={INP + " bg-white"}
                  >
                    <option value="">Seleccione…</option>
                    {elaboradoPorOpciones.map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                    {editForm.elaboradoPor && !elaboradoPorOpciones.includes(editForm.elaboradoPor) && (
                      <option value={editForm.elaboradoPor}>{editForm.elaboradoPor}</option>
                    )}
                  </select>
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex gap-2 justify-end flex-wrap">
              <button
                onClick={cerrarEdicion}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                onClick={encolarEdicion}
                className="px-4 py-2 border border-blue-400 text-blue-600 rounded-lg text-sm font-bold hover:bg-blue-50 inline-flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Agregar a cola</span>
              </button>
              <button
                onClick={() => void guardarEdicion()}
                disabled={guardandoEdicion}
                className="px-4 py-2 bg-amber-500 text-white rounded-lg text-sm font-bold hover:bg-amber-600 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {guardandoEdicion ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{guardandoEdicion ? "Guardando…" : "Guardar ahora"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteState && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm">
            <div
              className="px-5 py-4 rounded-t-2xl text-white font-bold flex justify-between items-center"
              style={{ background: "linear-gradient(135deg,#e53e3e,#c53030)" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>Confirmar Eliminación</span>
              </span>
              <button onClick={() => setDeleteState(null)} className="text-white/90 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 text-sm">
              <p className="mb-3">¿Eliminar este registro de forma permanente?</p>
              <div className="font-mono text-xs bg-slate-100 rounded p-2">ID: {deleteState.entryId}</div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex gap-2 justify-end">
              <button
                onClick={() => setDeleteState(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => void confirmarBorrado()}
                disabled={eliminando}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-bold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {eliminando ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{eliminando ? "Eliminando…" : "Eliminar"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {reimprOpen && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm">
            <div
              className="px-5 py-4 rounded-t-2xl text-white font-bold flex justify-between items-center"
              style={{ background: "linear-gradient(135deg,#e53e3e,#c53030)" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Printer className="w-4 h-4" />
                <span>Reimprimir Etiquetas</span>
              </span>
              <button onClick={() => setReimprOpen(false)} className="text-white/90 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2">
              <p className="text-xs text-slate-500 mb-2">
                {reimprCount} registro(s) seleccionado(s). Elige el tipo:
              </p>
              <button
                onClick={() => void ejecutarReimprimir("SENCILLA")}
                className="w-full px-4 py-3 border border-red-400 text-red-600 rounded-xl font-bold hover:bg-red-50 inline-flex items-center justify-center gap-2"
              >
                <FileText className="w-4 h-4" />
                <span>Sencilla (1 por página)</span>
              </button>
              <button
                onClick={() => void ejecutarReimprimir("DOBLE")}
                className="w-full px-4 py-3 border border-amber-400 text-amber-600 rounded-xl font-bold hover:bg-amber-50 inline-flex items-center justify-center gap-2"
              >
                <FileText className="w-4 h-4" />
                <span>Doble (2 por página)</span>
              </button>
              <button
                onClick={() => void ejecutarReimprimir("TRIPLE")}
                className="w-full px-4 py-3 border border-blue-400 text-blue-600 rounded-xl font-bold hover:bg-blue-50 inline-flex items-center justify-center gap-2"
              >
                <FileText className="w-4 h-4" />
                <span>Triple (3 por página)</span>
              </button>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 text-right">
              <button
                onClick={() => setReimprOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {pdfFiles && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden">
            <div
              className="px-5 py-4 text-white font-bold flex justify-between items-center"
              style={{ background: "linear-gradient(135deg,#e53e3e,#c53030)" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                <span>Etiquetas Listas</span>
              </span>
              <button onClick={() => setPdfFiles(null)} className="text-white/90 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid gap-2">
              {Object.entries(pdfFiles).map(([tipo, b64]) => (
                <button
                  key={tipo}
                  onClick={() => abrirPDFBase64(b64)}
                  className="w-full text-left px-4 py-3 border border-red-300 text-red-600 rounded-xl font-bold hover:bg-red-50 inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>Etiquetas {tipo}</span>
                </button>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 text-right">
              <button
                onClick={() => setPdfFiles(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}