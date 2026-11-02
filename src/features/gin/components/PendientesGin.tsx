import { useEffect, useRef, useState } from "react";
import { apiGin } from "../utils/ginApi";
import { buscarGINPOEnCache, preloadPOIndexGin, type GinPOItem } from "../utils/ginCache";
import { abrirPdfBase64, generarEtiquetaProvisionalGIN } from "../utils/ginPdf";
import { GinDashboard } from "./GinDashboard";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-violet-500";
const LBL = "block text-xs font-semibold text-slate-500 mb-0.5";

interface GinInitial { buyers: { nombre: string }[]; reasons: string[]; reporters: string[]; }
interface GinPOData { success: boolean; items: GinPOItem[]; vendorName: string; orgCode: string; buyerName: string; }
interface ItemEdit { checked: boolean; qty: string; ubicacion: string; comentarios: string; }
interface ArchivoGin { id: string; file: File; }
interface ArchivoB64 { id: string; name: string; mimeType: string; data: string; }
interface ToastState { msg: string; type: "success" | "error" | "info"; }

export function PendientesGin() {
  const [paso, setPaso] = useState(1);
  const [initial, setInitial] = useState<GinInitial>({ buyers: [], reasons: [], reporters: [] });
  const [poInput, setPoInput] = useState("");
  const [buscandoPO, setBuscandoPO] = useState(false);
  const [poContinue, setPoContinue] = useState(false);
  const [ginPOData, setGinPOData] = useState<GinPOData | null>(null);
  const [itemsEdit, setItemsEdit] = useState<ItemEdit[]>([]);
  const [vendor, setVendor] = useState("");
  const [org, setOrg] = useState("");
  const [invoice, setInvoice] = useState("");
  const [fecha, setFecha] = useState(() => new Date().toISOString().split("T")[0]);
  const [reason, setReason] = useState("");
  const [unit, setUnit] = useState("");
  const [buyer, setBuyer] = useState("");
  const [reporter, setReporter] = useState("");
  const [comments, setComments] = useState("");
  const [facturaFiles, setFacturaFiles] = useState<ArchivoGin[]>([]);
  const [materialFiles, setMaterialFiles] = useState<ArchivoGin[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [successId, setSuccessId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [activeView, setActiveView] = useState<"nuevo" | "dashboard">("nuevo");
  const toastTimer = useRef<number | undefined>(undefined);
  const facturaInputRef = useRef<HTMLInputElement>(null);
  const materialInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string, type: ToastState["type"] = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  useEffect(() => {
    preloadPOIndexGin();
    apiGin<{ success: boolean; buyers?: { nombre: string }[]; reasons?: string[]; reporters?: string[]; message?: string }>("getGINInitialData", {})
      .then((res) => {
        if (res.success) setInitial({ buyers: res.buyers || [], reasons: res.reasons || [], reporters: res.reporters || [] });
        else showToast("Error GIN: " + (res.message || "sin datos"), "error");
      })
      .catch((e) => showToast("Error GIN: " + (e as Error).message, "error"));
  }, []);

  const getSelectedItems = () => {
    if (!ginPOData || !ginPOData.success) return [] as { ITEM_CODE: string; DESCRIPTION: string; QUANTITY: string; UBICACION: string; COMENTARIOS: string }[];
    const out: { ITEM_CODE: string; DESCRIPTION: string; QUANTITY: string; UBICACION: string; COMENTARIOS: string }[] = [];
    ginPOData.items.forEach((it, i) => {
      const ed = itemsEdit[i];
      if (ed && ed.checked) out.push({ ITEM_CODE: it.ITEM_CODE, DESCRIPTION: it.DESCRIPTION, QUANTITY: ed.qty, UBICACION: ed.ubicacion, COMENTARIOS: ed.comentarios });
    });
    return out;
  };

  const applyPO = (data: GinPOData, fromCache: boolean) => {
    setGinPOData(data);
    setPoContinue(false);
    setItemsEdit(data.items.map((it) => ({ checked: false, qty: it.QUANTITY || "0", ubicacion: "", comentarios: "" })));
    setVendor(data.vendorName || "");
    setOrg(data.orgCode || "");
    showToast(data.items.length + " items" + (fromCache ? " — caché local" : ""), fromCache ? "info" : "success");
  };

  const continueSinPO = () => {
    setGinPOData({ success: false, items: [], vendorName: "", orgCode: "", buyerName: "" });
    setPoContinue(false);
    setItemsEdit([]);
    setPaso(2);
  };

  const searchGinPO = async () => {
    const po = poInput.trim();
    if (!po) { showToast("Ingresa una PO", "error"); return; }
    if (po === "0") { continueSinPO(); return; }
    const local = buscarGINPOEnCache(po);
    if (local) { applyPO(local, true); return; }
    setBuscandoPO(true);
    try {
      const res = await apiGin<{ success: boolean; items?: GinPOItem[]; vendorName?: string; orgCode?: string; buyerName?: string; allowContinue?: boolean; message?: string }>("searchGINPO", { poNumber: po });
      if (res.success && res.items) {
        applyPO({ success: true, items: res.items, vendorName: res.vendorName || "", orgCode: res.orgCode || "", buyerName: res.buyerName || "" }, false);
      } else if (res.allowContinue) {
        setPoContinue(true);
        setGinPOData(null);
        setItemsEdit([]);
      } else {
        showToast(res.message || "PO no encontrada", "error");
      }
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setBuscandoPO(false); }
  };

  const updItem = (i: number, patch: Partial<ItemEdit>) => {
    setItemsEdit((prev) => prev.map((ed, j) => (j === i ? { ...ed, ...patch } : ed)));
  };

  const nextTo = (step: number) => {
    if (step === 2) {
      if (!ginPOData) { showToast("Busca una PO primero", "error"); return; }
      if (ginPOData.success && getSelectedItems().length === 0) { showToast("Selecciona al menos un item", "error"); return; }
    }
    if (step === 3) {
      if (!invoice.trim()) { showToast("Factura es obligatoria", "error"); return; }
      if (!fecha) { showToast("Fecha es obligatoria", "error"); return; }
      if (!reason) { showToast("Selecciona un motivo", "error"); return; }
      if (!buyer) { showToast("Selecciona un comprador", "error"); return; }
      if (!reporter) { showToast("Selecciona quien reporta", "error"); return; }
    }
    if (step === 4) {
      if (materialFiles.length === 0) { showToast("Sube al menos una foto del material", "error"); return; }
    }
    setPaso(step);
  };

  const addFiles = (tipo: "factura" | "material", list: FileList | null) => {
    if (!list) return;
    const nuevos = Array.from(list).map((f) => ({ id: Date.now() + Math.random() + "", file: f }));
    if (tipo === "factura") setFacturaFiles((prev) => prev.concat(nuevos));
    else setMaterialFiles((prev) => prev.concat(nuevos));
  };

  const leerArchivos = (lista: ArchivoGin[]): Promise<ArchivoB64[]> =>
    new Promise((resolve) => {
      if (!lista.length) { resolve([]); return; }
      const out: ArchivoB64[] = [];
      let done = 0;
      lista.forEach((fd) => {
        const r = new FileReader();
        r.onload = (e) => {
          const res = (e.target?.result as string) || "";
          out.push({ id: fd.id, name: fd.file.name, mimeType: fd.file.type, data: res.includes(",") ? res.split(",")[1] : res });
          done++;
          if (done === lista.length) resolve(out);
        };
        r.onerror = () => { done++; if (done === lista.length) resolve(out); };
        r.readAsDataURL(fd.file);
      });
    });

  const submitGIN = async () => {
    const itemsSel = getSelectedItems();
    const formData = {
      poNumber: poInput, vendorName: vendor, orgCode: org, invoice,
      invoiceReceivedDate: fecha, reason, unit, buyerExpeditor: buyer,
      reportedBy: reporter, comentarios: comments, items: itemsSel,
    };
    setEnviando(true);
    try {
      const fF = await leerArchivos(facturaFiles);
      const mF = await leerArchivos(materialFiles);
      const res = await apiGin<{ success: boolean; id?: string; message?: string }>("processCompleteForm", { formData, facturaFiles: fF, materialFiles: mF });
      if (res.success && res.id) setSuccessId(res.id);
      else showToast(res.message || "Error", "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setEnviando(false); }
  };

  const printProvisional = () => {
    if (!successId) return;
    try {
      const b64 = generarEtiquetaProvisionalGIN({
        id: successId, po: poInput, proveedor: vendor, factura: invoice, fecha,
        motivo: reason, comprador: buyer, items: getSelectedItems(),
      });
      abrirPdfBase64(b64);
    } catch (e) { showToast("Error generando etiqueta: " + (e as Error).message, "error"); }
  };

  const resetForm = () => {
    setPaso(1); setPoInput(""); setGinPOData(null); setItemsEdit([]); setPoContinue(false);
    setVendor(""); setOrg(""); setInvoice(""); setFecha(new Date().toISOString().split("T")[0]);
    setReason(""); setUnit(""); setBuyer(""); setReporter(""); setComments("");
    setFacturaFiles([]); setMaterialFiles([]);
  };

  const selCount = getSelectedItems().length;

  return (
    <div className="min-h-screen bg-slate-100">
      {/* TABS PRINCIPALES */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto flex">
          <button onClick={() => setActiveView("nuevo")} className={"px-6 py-3 text-sm font-bold border-b-2 transition " + (activeView === "nuevo" ? "border-violet-600 text-violet-600" : "border-transparent text-slate-500 hover:text-slate-700")}>➕ Nuevo Registro</button>
          <button onClick={() => setActiveView("dashboard")} className={"px-6 py-3 text-sm font-bold border-b-2 transition " + (activeView === "dashboard" ? "border-violet-600 text-violet-600" : "border-transparent text-slate-500 hover:text-slate-700")}>📊 Dashboard</button>
        </div>
      </div>

      {activeView === "dashboard" ? <GinDashboard /> : (
      <div className="max-w-5xl mx-auto p-4 space-y-4">
        <h1 className="text-xl font-bold text-slate-800">Pendientes GIN</h1>

      {/* Progreso de pasos */}
      <div className="relative flex justify-between mb-2">
        <div className="absolute top-[18px] left-0 right-0 h-[3px] bg-slate-200 z-0" />
        {["PO", "Detalles", "Documentos", "Confirmar"].map((lb, i) => {
          const s = i + 1;
          return (
            <div key={lb} className="relative z-10 text-center flex-1">
              <div className={"w-9 h-9 rounded-full flex items-center justify-center mx-auto mb-1.5 font-bold text-sm " + (paso > s ? "bg-green-600 text-white" : paso === s ? "bg-violet-600 text-white" : "bg-slate-200 text-slate-500")}>{s}</div>
              <div className={"text-xs " + (paso === s ? "text-violet-600 font-bold" : "text-slate-500")}>{lb}</div>
            </div>
          );
        })}
      </div>

      {/* PASO 1: PO */}
      {paso === 1 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex gap-2">
            <div className="flex-1">
              <label className={LBL}>Número de PO</label>
              <input value={poInput} onChange={(e) => setPoInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") searchGinPO(); }}
                placeholder="En caso de no tener PO, colocar 0" className={INP} />
            </div>
            <div className="flex items-end">
              <button onClick={searchGinPO} disabled={buscandoPO}
                className="px-5 py-1.5 bg-violet-600 text-white rounded-lg font-bold text-sm disabled:opacity-50">
                {buscandoPO ? "…" : "🔍 Buscar"}
              </button>
            </div>
          </div>

          {poContinue && (
            <div className="bg-blue-50 border border-blue-300 rounded-lg p-3 text-sm flex items-center justify-between">
              <span>PO no encontrada. Puedes continuar manualmente.</span>
              <button onClick={continueSinPO} className="px-3 py-1 bg-blue-600 text-white rounded font-bold text-xs">Continuar</button>
            </div>
          )}

          {ginPOData && ginPOData.success && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs min-w-[760px]">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="p-2">Sel.</th><th className="p-2 text-left">Código</th><th className="p-2 text-left">Descripción</th>
                    <th className="p-2 text-left">Cantidad</th><th className="p-2 text-left">PR</th>
                    <th className="p-2 text-left">Ubicación</th><th className="p-2 text-left">Comentarios</th>
                  </tr>
                </thead>
                <tbody>
                  {ginPOData.items.map((it, i) => (
                    <tr key={i} className="border-b border-slate-100 hover:bg-violet-50">
                      <td className="p-2 text-center">
                        <input type="checkbox" checked={!!itemsEdit[i]?.checked}
                          onChange={(e) => updItem(i, { checked: e.target.checked })} className="accent-violet-600 w-4 h-4" />
                      </td>
                      <td className="p-2 font-bold text-violet-600">{it.ITEM_CODE}</td>
                      <td className="p-2">{it.DESCRIPTION}</td>
                      <td className="p-2"><input type="number" value={itemsEdit[i]?.qty || ""} onChange={(e) => updItem(i, { qty: e.target.value })} className="w-20 border border-slate-300 rounded px-1 py-0.5" /></td>
                      <td className="p-2 text-slate-500">{it.REQ_CANCELL}</td>
                      <td className="p-2"><input type="text" value={itemsEdit[i]?.ubicacion || ""} onChange={(e) => updItem(i, { ubicacion: e.target.value.toUpperCase() })} placeholder="Ubicación" className="w-28 border border-slate-300 rounded px-1 py-0.5 uppercase" /></td>
                      <td className="p-2"><input type="text" value={itemsEdit[i]?.comentarios || ""} onChange={(e) => updItem(i, { comentarios: e.target.value })} placeholder="Comentarios" className="w-32 border border-slate-300 rounded px-1 py-0.5" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {ginPOData && (
            <div className="flex justify-end">
              <button onClick={() => nextTo(2)} className="px-5 py-2 bg-violet-600 text-white rounded-lg font-bold text-sm">Siguiente →</button>
            </div>
          )}
        </div>
      )}

      {/* PASO 2: Detalles */}
      {paso === 2 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div><label className={LBL}>Proveedor</label><input value={vendor} onChange={(e) => setVendor(e.target.value)} className={INP} /></div>
            <div><label className={LBL}>Org</label><input value={org} onChange={(e) => setOrg(e.target.value)} className={INP} /></div>
            <div><label className={LBL}>Factura/Invoice *</label><input value={invoice} onChange={(e) => setInvoice(e.target.value)} className={INP} /></div>
            <div><label className={LBL}>Fecha recepción *</label><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INP} /></div>
            <div><label className={LBL}>Motivo *</label>
              <select value={reason} onChange={(e) => setReason(e.target.value)} className={INP + " bg-white"}>
                <option value="">Seleccione…</option>
                {initial.reasons.map((r) => <option key={r} value={r}>{r}</option>)}
              </select></div>
            <div><label className={LBL}>Unidad</label><input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="PZ, KG…" className={INP} /></div>
            <div><label className={LBL}>Comprador/Expeditor *</label>
              <select value={buyer} onChange={(e) => setBuyer(e.target.value)} className={INP + " bg-white"}>
                <option value="">Seleccione…</option>
                {initial.buyers.map((b) => <option key={b.nombre} value={b.nombre}>{b.nombre}</option>)}
              </select></div>
            <div><label className={LBL}>Reportado por *</label>
              <select value={reporter} onChange={(e) => setReporter(e.target.value)} className={INP + " bg-white"}>
                <option value="">Seleccione…</option>
                {initial.reporters.map((r) => <option key={r} value={r}>{r}</option>)}
              </select></div>
            <div className="col-span-2 md:col-span-4"><label className={LBL}>Comentarios</label>
              <textarea rows={2} value={comments} onChange={(e) => setComments(e.target.value)} className={INP + " resize-none"} /></div>
          </div>
          <div className="flex justify-between">
            <button onClick={() => setPaso(1)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold">← Anterior</button>
            <button onClick={() => nextTo(3)} className="px-5 py-2 bg-violet-600 text-white rounded-lg font-bold text-sm">Siguiente →</button>
          </div>
        </div>
      )}

      {/* PASO 3: Documentos */}
      {paso === 3 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <input ref={facturaInputRef} type="file" accept="image/*,.pdf" multiple style={{ display: "none" }}
            onChange={(e) => { addFiles("factura", e.target.files); e.target.value = ""; }} />
          <input ref={materialInputRef} type="file" accept="image/*" multiple style={{ display: "none" }}
            onChange={(e) => { addFiles("material", e.target.files); e.target.value = ""; }} />
          <div className="grid md:grid-cols-2 gap-3">
            <div className="border-l-4 border-green-600 bg-slate-50 rounded-lg p-3">
              <div className="text-xs font-bold text-green-700 uppercase mb-2">Factura / Invoice</div>
              <button onClick={() => facturaInputRef.current?.click()} className="px-3 py-1.5 border border-green-600 text-green-700 rounded text-xs font-bold mb-2">📎 Subir archivos</button>
              {facturaFiles.map((f) => (
                <div key={f.id} className="flex items-center gap-2 bg-white border border-slate-200 rounded px-2 py-1 mb-1 text-xs">
                  <span>📄</span><span className="flex-1 truncate">{f.file.name}</span>
                  <button onClick={() => setFacturaFiles((prev) => prev.filter((x) => x.id !== f.id))} className="text-red-500 font-bold">✕</button>
                </div>
              ))}
            </div>
            <div className="border-l-4 border-amber-500 bg-slate-50 rounded-lg p-3">
              <div className="text-xs font-bold text-amber-600 uppercase mb-2">Foto del Material *</div>
              <button onClick={() => materialInputRef.current?.click()} className="px-3 py-1.5 border border-amber-500 text-amber-600 rounded text-xs font-bold mb-2">📷 Subir fotos</button>
              {materialFiles.map((f) => (
                <div key={f.id} className="flex items-center gap-2 bg-white border border-slate-200 rounded px-2 py-1 mb-1 text-xs">
                  <span>📷</span><span className="flex-1 truncate">{f.file.name}</span>
                  <button onClick={() => setMaterialFiles((prev) => prev.filter((x) => x.id !== f.id))} className="text-red-500 font-bold">✕</button>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded p-2 text-xs text-blue-700">ℹ️ Al menos una foto del material es obligatoria.</div>
          <div className="flex justify-between">
            <button onClick={() => setPaso(2)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold">← Anterior</button>
            <button onClick={() => nextTo(4)} className="px-5 py-2 bg-violet-600 text-white rounded-lg font-bold text-sm">Siguiente →</button>
          </div>
        </div>
      )}

      {/* PASO 4: Confirmar */}
      {paso === 4 && (
        <div className="bg-white rounded-xl border-2 border-violet-500 shadow-sm p-4 space-y-3">
          <div className="text-xs font-bold text-violet-600 uppercase">Resumen del registro</div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div><strong>PO:</strong> {poInput || "—"}</div>
            <div><strong>Proveedor:</strong> {vendor || "—"}</div>
            <div><strong>Factura:</strong> {invoice || "—"}</div>
            <div><strong>Fecha:</strong> {fecha}</div>
            <div><strong>Motivo:</strong> {reason || "—"}</div>
            <div><strong>Comprador:</strong> {buyer || "—"}</div>
            <div className="col-span-2"><strong>Comentarios:</strong> {comments || "Ninguno"}</div>
            <div className="col-span-2"><strong>Items ({selCount}):</strong>
              <ul className="list-disc ml-5 mt-1 text-xs">
                {getSelectedItems().map((it, i) => <li key={i}>{it.ITEM_CODE}: {it.DESCRIPTION} (Cant: {it.QUANTITY})</li>)}
              </ul>
            </div>
            <div className="col-span-2"><strong>Archivos:</strong>
              <ul className="list-disc ml-5 mt-1 text-xs">
                {facturaFiles.concat(materialFiles).map((f) => <li key={f.id}>{f.file.name}</li>)}
              </ul>
            </div>
          </div>
          <div className="flex justify-between">
            <button onClick={() => setPaso(3)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold">← Anterior</button>
            <button onClick={submitGIN} disabled={enviando}
              className="px-6 py-2.5 bg-violet-600 text-white rounded-lg font-bold text-sm disabled:opacity-50">
              {enviando ? "…" : "📨 Enviar Registro"}
            </button>
          </div>
        </div>
      )}

      {/* Modal éxito */}
      {successId && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-4 text-white font-bold flex justify-between items-center" style={{ background: "linear-gradient(135deg,#0f9d58,#34a853)" }}>
              <span>✅ ¡Registro Exitoso!</span>
              <button onClick={() => setSuccessId(null)} className="text-white/90">✕</button>
            </div>
            <div className="p-5 text-center space-y-3">
              <div className="text-4xl">✅</div>
              <h3 className="font-bold">Pendiente registrado</h3>
              <div className="bg-slate-100 rounded p-2 text-sm"><strong>ID:</strong> <span className="font-mono font-bold">{successId}</span></div>
              <p className="text-xs text-slate-500">Se envió correo de confirmación al comprador.</p>
              <button onClick={printProvisional} className="w-full px-4 py-2.5 bg-amber-500 text-white rounded-lg font-bold text-sm">🖨️ Imprimir Etiqueta Provisional</button>
              <button onClick={() => { resetForm(); setSuccessId(null); }} className="w-full px-4 py-2.5 bg-green-600 text-white rounded-lg font-bold text-sm">➕ Nuevo Registro</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast inline */}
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
      )}
    </div>
  );
}