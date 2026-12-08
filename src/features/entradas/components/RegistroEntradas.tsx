import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowUpDown,
  Camera,
  CheckSquare,
  FileText,
  Lightbulb,
  Loader2,
  MessageSquare,
  Printer,
  Save,
  Search,
  Square,
  X,
} from "lucide-react";
import { api } from "../utils/gasClient";
import { buscarPOEnSupabase } from "../utils/poSupabaseService";
import { guardarEntradasEnSupabase } from "../utils/entradasSupabaseService";
import {
  buscarPOEnCache,
  buscarUbicacionPorCodigo,
  normalizarItem,
  preloadEntradas,
  preloadInventario,
  preloadPOIndex,
} from "../utils/cacheEntradas";
import { resolverNombreUsuarioFirebase, suscribirUsuarioFirebase } from "../utils/authUsuariosEntradas";
import { compressImageFile } from "../utils/fotoUtils";
import { generarEtiquetaPDF, abrirPDFBase64 } from "../utils/generarEtiquetaPDF";
import { useDebounce } from "../hooks/useDebounce";
import type { FilaGuardado, FormatoImpresion, ItemPO } from "../utils/types";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";
const INP_RO = "w-full border border-slate-200 bg-slate-50 text-slate-400 rounded-lg px-2 py-1.5 text-sm";
const LBL = "block text-xs font-semibold text-slate-500 mb-0.5";

export function RegistroEntradas() {
  const [factura, setFactura] = useState("");
  const [fechaFactura, setFechaFactura] = useState(() => new Date().toISOString().split("T")[0]);
  const [gateEntry, setGateEntry] = useState("");
  const [gin, setGin] = useState("");
  const [rgp, setRgp] = useState("");

  const [elaboradoPor, setElaboradoPor] = useState(() => resolverNombreUsuarioFirebase());
  const [buyer, setBuyer] = useState("");
  const [supplier, setSupplier] = useState("");
  const [comentarios, setComentarios] = useState("");

  const [poInput, setPoInput] = useState("");
  const debouncedPoInput = useDebounce(poInput, 350);
  const [curPO, setCurPO] = useState("");
  const [curData, setCurData] = useState<ItemPO[]>([]);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [currency, setCurrency] = useState("MXN");
  const [sortAsc, setSortAsc] = useState(true);

  const [buscandoPO, setBuscandoPO] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [imprimiendo, setImprimiendo] = useState(false);
  const [pdfFiles, setPdfFiles] = useState<Record<string, string> | null>(null);

  const photoIndexRef = useRef<number>(-1);
  const cameraRef = useRef<HTMLInputElement>(null);
  const lastAutoSearchedPoRef = useRef<string>("");

  useEffect(() => {
    preloadPOIndex();
    preloadEntradas();
    preloadInventario();
    return suscribirUsuarioFirebase((nombre) => {
      if (nombre) setElaboradoPor(nombre);
    });
  }, []);

  const totales = useMemo(() => {
    let s = 0;
    curData.forEach((r, i) => {
      if (selected[i]) s += (Number(r.qty) || 0) * (Number(r.unitPrice) || 0);
    });
    return { subtotal: s, total: s * 1.16 };
  }, [curData, selected]);

  const applyPOResult = (
    items: ItemPO[],
    po: string,
    buyerV: string,
    supplierV: string,
    currencyV: string
  ) => {
    const norm = items.map((it) => {
      const loc = buscarUbicacionPorCodigo(it.code) || "";
      return { ...it, locSugerida: loc, ubicacion: it.ubicacion || loc };
    });
    setCurData(norm);
    setSelected(norm.map(() => true));
    setCurPO(po);
    setBuyer(buyerV);
    setSupplier(supplierV);
    setCurrency(currencyV || "MXN");
  };

  const ejecutarBusquedaPO = async (rawPo: string, silentNotFound = false) => {
    const po = rawPo.trim().toUpperCase();
    if (!po) {
      if (!silentNotFound) toast.error("Ingrese número de PO");
      return;
    }

    setBuscandoPO(true);
    try {
      const desdeSupabase = await buscarPOEnSupabase(po);
      if (desdeSupabase && desdeSupabase.items.length > 0) {
        applyPOResult(
          desdeSupabase.items,
          desdeSupabase.po,
          desdeSupabase.buyer,
          desdeSupabase.supplier,
          desdeSupabase.currency
        );
        toast.success(`${desdeSupabase.items.length} item(s) — Supabase gin_po_index`);
        return;
      }

      const local = buscarPOEnCache(po);
      if (local && local.items) {
        applyPOResult(local.items, po, local.buyer || "", local.supplier || "", local.currency || "MXN");
        toast.info(`${local.items.length} items — caché local`);
        return;
      }

      const res = await api<{
        success: boolean;
        message?: string;
        items?: ItemPO[];
        buyer?: string;
        supplier?: string;
        currency?: string;
      }>("getDataByPO", { poNumber: po });

      if (!res.items || !res.items.length) {
        if (!silentNotFound) toast.error(res.message || "PO no encontrada");
        return;
      }

      applyPOResult(
        res.items.map(normalizarItem),
        po,
        res.buyer || "",
        res.supplier || "",
        res.currency || "MXN"
      );
      toast.success(`${res.items.length} items encontrados`);
    } catch (e) {
      if (!silentNotFound) toast.error((e as Error).message);
    } finally {
      setBuscandoPO(false);
    }
  };

  useEffect(() => {
    const clean = debouncedPoInput.trim().toUpperCase();
    if (clean.length >= 4 && clean !== curPO && clean !== lastAutoSearchedPoRef.current) {
      lastAutoSearchedPoRef.current = clean;
      void ejecutarBusquedaPO(clean, true);
    }
  }, [debouncedPoInput, curPO]);

  const searchPO = async () => {
    lastAutoSearchedPoRef.current = poInput.trim().toUpperCase();
    await ejecutarBusquedaPO(poInput, false);
  };

  const updEntry = (i: number, key: "qty" | "ubicacion" | "imprimir" | "copies", value: string) => {
    const item = curData[i];
    if (!item) return;
    const copia = { ...item };
    if (key === "qty") {
      let v = Number(value) || 0;
      const max = copia.originalQty || 0;
      if (v > max) {
        toast.error(`Máximo: ${max}`);
        v = max;
      }
      copia.qty = v;
    } else if (key === "ubicacion") {
      copia.ubicacion = value.toUpperCase();
    } else if (key === "imprimir") {
      copia.imprimir = value as FormatoImpresion;
    } else {
      copia.copies = Math.max(1, Number(value) || 1);
    }
    const next = curData.slice();
    next[i] = copia;
    setCurData(next);
  };

  const toggleItem = (i: number, val: boolean) => {
    setSelected((prev) => prev.map((v, idx) => (idx === i ? val : v)));
  };

  const selAll = (st: boolean) => setSelected(curData.map(() => st));

  const sortEntradas = () => {
    const ordenados = curData.slice().sort((a, b) =>
      sortAsc
        ? a.code.toUpperCase().localeCompare(b.code.toUpperCase())
        : b.code.toUpperCase().localeCompare(a.code.toUpperCase())
    );
    setCurData(ordenados);
    setSelected(ordenados.map(() => true));
    setSortAsc(!sortAsc);
  };

  const triggerCamera = (i: number) => {
    if (!factura) {
      toast.error("Ingrese Factura primero");
      return;
    }
    photoIndexRef.current = i;
    cameraRef.current?.click();
  };

  const onPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const idx = photoIndexRef.current;
    try {
      const res = await compressImageFile(f);
      setCurData((prev) => prev.map((it, j) => (j === idx ? { ...it, photoBase64: res.compressed } : it)));
      toast.success(`Foto capturada (~${res.kb}KB)`);
    } catch {
      toast.error("Error leyendo imagen");
    }
  };

  const getSel = (): FilaGuardado[] | null => {
    const idxs: number[] = [];
    selected.forEach((v, i) => {
      if (v) idxs.push(i);
    });
    if (!idxs.length) return null;
    const facUP = factura.toUpperCase();
    const geUP = gateEntry.toUpperCase();
    const ginUP = gin.toUpperCase();
    const comUP = comentarios.toUpperCase();
    const elabUP = (elaboradoPor || resolverNombreUsuarioFirebase()).toUpperCase();
    if (!facUP || !ginUP || !elabUP) {
      toast.error("Faltan: Factura, GIN o Elaborado por");
      return null;
    }
    return idxs.map((i) => ({
      ...curData[i],
      ubicacion: (curData[i].ubicacion || "").toUpperCase(),
      po: curData[i].po || curPO,
      factura: facUP,
      fechaFactura,
      gateEntry: geUP,
      gin: ginUP,
      rgp: rgp.trim().toUpperCase(),
      elaboradoPor: elabUP,
      comentarios: comUP,
    }));
  };

  const generarYMostrarPDF = async (data: FilaGuardado[], shouldReset: boolean) => {
    const archivos = await generarEtiquetaPDF(data);
    if (!Object.keys(archivos).length) {
      toast.error("Sin etiquetas generadas");
      return;
    }
    setPdfFiles(archivos);
    if (shouldReset) resetEntradas();
  };

  const saveEntrada = async () => {
    const rows = getSel();
    if (!rows) return;
    setGuardando(true);
    try {
      const supaRes = await guardarEntradasEnSupabase(rows, curPO, buyer, supplier);
      if (!supaRes.success) {
        toast.error(`Error Supabase: ${supaRes.error || "No se pudo guardar"}`);
        return;
      }
      const rowsConId = rows.map((r, idx) => ({
        ...r,
        sheetId: supaRes.sheetIds[idx] || "",
      }));
      const res = await api<{ success: boolean; message?: string; dataToPrint?: FilaGuardado[] }>(
        "passDataToSheet",
        { selectedRows: rowsConId, poNumber: curPO, buyer, supplier }
      );
      toast.success(res.message || "Guardado en Supabase y Sheet");
      void preloadEntradas(true);
      if (res.dataToPrint && res.dataToPrint.length) {
        await generarYMostrarPDF(res.dataToPrint, true);
      } else {
        resetEntradas();
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const printLabels = async () => {
    const rows = getSel();
    if (!rows) return;
    const toPrint = rows.filter((r) => r.imprimir !== "NO");
    if (!toPrint.length) {
      toast.error("Sin items para imprimir");
      return;
    }
    setImprimiendo(true);
    try {
      await generarYMostrarPDF(toPrint, false);
    } catch (e) {
      toast.error(`Error PDF: ${(e as Error).message}`);
    } finally {
      setImprimiendo(false);
    }
  };

  const resetEntradas = () => {
    setFactura("");
    setFechaFactura(new Date().toISOString().split("T")[0]);
    setGateEntry("");
    setGin("");
    setRgp("");
    setElaboradoPor((prev) => prev || resolverNombreUsuarioFirebase());
    setComentarios("");
    setBuyer("");
    setSupplier("");
    setPoInput("");
    lastAutoSearchedPoRef.current = "";
    setCurPO("");
    setCurData([]);
    setSelected([]);
    setCurrency("MXN");
    setPdfFiles(null);
  };

  return (
    <div className="max-w-5xl mx-auto p-4 pb-28 space-y-3">
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={onPhotoChange}
      />

      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-800">Registro de Entradas</h1>
      </div>

      <div className="flex gap-2">
        <input
          value={poInput}
          onChange={(e) => setPoInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void searchPO();
          }}
          placeholder="Buscar PO…"
          className={INP + " uppercase"}
        />
        <button
          onClick={() => void searchPO()}
          disabled={buscandoPO}
          className="px-5 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
        >
          {buscandoPO ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>{buscandoPO ? "Buscando…" : "Buscar"}</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" />
          <span>Datos Generales</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div>
            <label className={LBL}>Factura *</label>
            <input
              value={factura}
              onChange={(e) => setFactura(e.target.value)}
              placeholder="F-12345"
              className={INP + " uppercase"}
            />
          </div>
          <div>
            <label className={LBL}>Fecha Factura</label>
            <input
              type="date"
              value={fechaFactura}
              onChange={(e) => setFechaFactura(e.target.value)}
              className={INP}
            />
          </div>
          <div>
            <label className={LBL}>Gate Entry</label>
            <input
              value={gateEntry}
              onChange={(e) => setGateEntry(e.target.value)}
              className={INP + " uppercase"}
            />
          </div>
          <div>
            <label className={LBL}>GIN *</label>
            <input
              value={gin}
              onChange={(e) => setGin(e.target.value)}
              className={INP + " uppercase"}
            />
          </div>
          <div>
            <label className={LBL}>RGP</label>
            <input
              value={rgp}
              onChange={(e) => setRgp(e.target.value)}
              placeholder="Ej. 28531"
              className={INP + " uppercase"}
            />
          </div>
          <div>
            <label className={LBL}>Elaborado por *</label>
            <input value={elaboradoPor} readOnly className={INP_RO + " uppercase"} />
          </div>
          <div>
            <label className={LBL}>Comprador</label>
            <input value={buyer} readOnly className={INP_RO} />
          </div>
          <div>
            <label className={LBL}>Proveedor</label>
            <input value={supplier} readOnly className={INP_RO} />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <button
            onClick={() => selAll(true)}
            className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 inline-flex items-center gap-1"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Todos</span>
          </button>
          <button
            onClick={() => selAll(false)}
            className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 inline-flex items-center gap-1"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Ninguno</span>
          </button>
          <button
            onClick={sortEntradas}
            title="Ordenar A-Z"
            className="px-3 py-1 text-xs font-semibold border border-blue-300 text-blue-600 rounded-lg bg-white hover:bg-blue-50 inline-flex items-center gap-1"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Ordenar</span>
          </button>
        </div>
        <span className="text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full">
          {curData.length} items
        </span>
      </div>

      {curData.length === 0 && (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
          <Search className="w-4 h-4" />
          <span>Busca una PO para cargar los items</span>
        </div>
      )}

      {curData.map((r, i) => (
        <div
          key={i}
          className={
            "bg-white border rounded-xl p-3 " +
            (selected[i] ? "border-blue-500 ring-2 ring-blue-100" : "border-slate-200")
          }
        >
          <div className="flex items-start gap-2 mb-1">
            <input
              type="checkbox"
              checked={!!selected[i]}
              onChange={(e) => toggleItem(i, e.target.checked)}
              className="w-5 h-5 mt-1 accent-blue-600 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="text-[10px] text-slate-400 font-semibold bg-slate-100 rounded px-1.5">
                  #{i + 1}
                </span>
                <span className="font-mono text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                  {r.code}
                </span>
                <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                  PR: {r.pr}
                </span>
                <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                  User: {r.user}
                </span>
                <span className="text-xs bg-green-50 text-green-800 px-2 py-0.5 rounded-full">
                  ${r.unitPrice}
                </span>
              </div>
              <a
                href={"https://www.google.com/search?q=" + encodeURIComponent(r.description)}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-slate-800 leading-snug break-words hover:text-blue-600 inline-flex items-center gap-1"
              >
                <Search className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span>{r.description}</span>
              </a>
            </div>
            <button
              type="button"
              onClick={() => triggerCamera(i)}
              title="Foto evidencia"
              className={
                "w-10 h-10 rounded-full border-2 flex items-center justify-center shrink-0 " +
                (r.photoBase64
                  ? "bg-teal-500 border-teal-500 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-400 hover:border-blue-400")
              }
            >
              <Camera className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-2">
            <div>
              <label className={LBL}>Cantidad</label>
              <input
                type="number"
                min={1}
                value={r.qty}
                onChange={(e) => updEntry(i, "qty", e.target.value)}
                className={INP}
              />
            </div>
            <div>
              <label className={LBL}>UOM</label>
              <input type="text" value={r.uom} readOnly className={INP_RO} />
            </div>
            <div>
              <label className={LBL}>Ubicación</label>
              <input
                type="text"
                value={r.ubicacion}
                placeholder="Loc…"
                onChange={(e) => updEntry(i, "ubicacion", e.target.value)}
                className={INP + " uppercase"}
              />
              {r.locSugerida && (
                <button
                  type="button"
                  onClick={() => updEntry(i, "ubicacion", r.locSugerida)}
                  className="text-[11px] text-blue-600 font-semibold mt-0.5 hover:underline inline-flex items-center gap-1"
                >
                  <Lightbulb className="w-3 h-3" />
                  <span>Sugerida: {r.locSugerida}</span>
                </button>
              )}
            </div>
            <div>
              <label className={LBL}>Imprimir</label>
              <select
                value={r.imprimir}
                onChange={(e) => updEntry(i, "imprimir", e.target.value)}
                className={INP + " bg-white"}
              >
                <option value="SENCILLA">Sencilla</option>
                <option value="DOBLE">Doble</option>
                <option value="TRIPLE">Triple</option>
                <option value="NO">No</option>
              </select>
            </div>
            <div>
              <label className={LBL}>Copias</label>
              <input
                type="number"
                min={1}
                value={r.copies}
                onChange={(e) => updEntry(i, "copies", e.target.value)}
                className={INP}
              />
            </div>
          </div>
        </div>
      ))}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Comentarios</span>
        </div>
        <textarea
          rows={3}
          value={comentarios}
          onChange={(e) => setComentarios(e.target.value)}
          placeholder="Observaciones…"
          className={INP + " uppercase resize-none"}
        />
      </div>

      <div
        className="rounded-xl p-4 text-white flex gap-6 flex-wrap items-center justify-between"
        style={{ background: "linear-gradient(135deg,#0057ff,#0098ff)" }}
      >
        <div>
          <div className="text-[10px] uppercase opacity-75">Moneda</div>
          <div className="text-lg font-bold">{currency}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase opacity-75">Subtotal</div>
          <div className="text-lg font-bold">${totales.subtotal.toFixed(2)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase opacity-75">Total +16%</div>
          <div className="text-lg font-bold">${totales.total.toFixed(2)}</div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur border-t border-slate-200 p-3 flex gap-3 z-40">
        <button
          onClick={() => void printLabels()}
          disabled={!curData.length || imprimiendo}
          className="flex-1 py-3 rounded-xl font-bold text-white bg-orange-500 hover:bg-orange-600 disabled:opacity-50 inline-flex items-center justify-center gap-2"
        >
          {imprimiendo ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Printer className="w-4 h-4" />
          )}
          <span>{imprimiendo ? "Generando PDF…" : "Etiquetas"}</span>
        </button>
        <button
          onClick={() => void saveEntrada()}
          disabled={guardando}
          className="flex-1 py-3 rounded-xl font-bold text-white bg-teal-500 hover:bg-teal-600 disabled:opacity-50 inline-flex items-center justify-center gap-2"
        >
          {guardando ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{guardando ? "Guardando…" : "Guardar"}</span>
        </button>
      </div>

      {pdfFiles && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden">
            <div
              className="px-5 py-4 text-white font-bold flex justify-between items-center"
              style={{ background: "linear-gradient(135deg,#e53e3e,#c53030)" }}
            >
              <span className="inline-flex items-center gap-2">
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