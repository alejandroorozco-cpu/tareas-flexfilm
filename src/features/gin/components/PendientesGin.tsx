import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { useUsuarios } from "@/hooks/useUsuarios";
import { apiGin } from "../utils/ginApi";
import { type GinPOItem } from "../utils/ginCache";
import { imprimirEtiquetaProvisionalGIN } from "../utils/ginPdf";
import {
  buscarPOSupabaseNormalizada,
  crearPendienteGinSupabase,
  empataCompradorPorNombre,
  obtenerMotivosGinSupabase,
  type GinMotivoConfig,
} from "../services/ginService";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-violet-500";
const LBL = "block text-xs font-semibold text-slate-500 mb-0.5";

interface GinPOData { success: boolean; items: GinPOItem[]; vendorName: string; orgCode: string; buyerName: string; }
interface ItemEdit { checked: boolean; qty: string; ubicacion: string; comentarios: string; }
interface ArchivoGin { id: string; file: File; }

export function PendientesGin({ onRegistrado }: { onRegistrado?: () => void }) {
  const { usuario } = useAuthStore();
  const { usuarios, cargando: cargandoUsuarios } = useUsuarios();

  const compradoresFirebase = useMemo(() => {
    return Object.values(usuarios)
      .filter((u) => u.rol === "comprador" || u.rol === "admin")
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [usuarios]);

  const reporterActual = useMemo(() => {
    if (!usuario) return "";
    return usuario.nombre?.trim() || usuario.email || usuario.uid;
  }, [usuario]);

  const [paso, setPaso] = useState(1);
  const [motivosList, setMotivosList] = useState<GinMotivoConfig[]>([]);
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
  const [buyerUid, setBuyerUid] = useState("");
  const [comments, setComments] = useState("");
  const [facturaFiles, setFacturaFiles] = useState<ArchivoGin[]>([]);
  const [materialFiles, setMaterialFiles] = useState<ArchivoGin[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [successId, setSuccessId] = useState<string | null>(null);
  const facturaInputRef = useRef<HTMLInputElement>(null);
  const materialInputRef = useRef<HTMLInputElement>(null);

  const compradorSeleccionado = useMemo(
    () => compradoresFirebase.find((c) => c.uid === buyerUid) || null,
    [compradoresFirebase, buyerUid]
  );

  const motivoConfigSeleccionado = useMemo(
    () => motivosList.find((m) => m.motivo === reason) || null,
    [motivosList, reason]
  );

  useEffect(() => {
    obtenerMotivosGinSupabase()
      .then((lista) => setMotivosList(lista))
      .catch((e) => toast.error("Error cargando motivos: " + (e as Error).message));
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

    if (data.buyerName && compradoresFirebase.length > 0) {
      const match = empataCompradorPorNombre(data.buyerName, compradoresFirebase);
      if (match) {
        setBuyerUid(match.uid);
      } else {
        setBuyerUid("");
        toast.warning(`Comprador en PO ("${data.buyerName}") no coincide exacto; selecciónalo manualmente.`);
      }
    }

    const msg = data.items.length + " items" + (fromCache ? " — caché local" : "");
    if (fromCache) toast.info(msg);
    else toast.success(msg);
  };

  const continueSinPO = () => {
    setGinPOData({ success: false, items: [], vendorName: "", orgCode: "", buyerName: "" });
    setPoContinue(false);
    setItemsEdit([]);
    setPaso(2);
  };

  const searchGinPO = async () => {
    const po = poInput.trim();
    if (!po) { toast.error("Ingresa una PO"); return; }
    if (po === "0") { continueSinPO(); return; }
    setBuscandoPO(true);
    try {
      const res = await buscarPOSupabaseNormalizada(po);
      if (res.success && res.items.length > 0) {
        applyPO(
          {
            success: true,
            items: res.items,
            vendorName: res.vendorName,
            orgCode: res.orgCode,
            buyerName: res.buyerName,
          },
          false
        );
      } else if (res.allowContinue) {
        setPoContinue(true);
        setGinPOData(null);
        setItemsEdit([]);
      }
    } catch (e) {
      toast.error("Error buscando PO: " + (e as Error).message);
    } finally {
      setBuscandoPO(false);
    }
  };

  const updItem = (i: number, patch: Partial<ItemEdit>) => {
    setItemsEdit((prev) => prev.map((ed, j) => (j === i ? { ...ed, ...patch } : ed)));
  };

  const nextTo = (step: number) => {
    if (step === 2) {
      if (!ginPOData) { toast.error("Busca una PO primero"); return; }
      if (ginPOData.success && getSelectedItems().length === 0) { toast.error("Selecciona al menos un item"); return; }
    }
    if (step === 3) {
      if (!invoice.trim()) { toast.error("Factura es obligatoria"); return; }
      if (!fecha) { toast.error("Fecha de la factura es obligatoria"); return; }
      if (!reason) { toast.error("Selecciona un motivo"); return; }
      if (!compradorSeleccionado) { toast.error("Selecciona un comprador"); return; }
      if (!usuario || !reporterActual) { toast.error("No se detectó usuario autenticado"); return; }
    }
    if (step === 4) {
      if (materialFiles.length === 0) { toast.error("Sube al menos una foto del material"); return; }
    }
    setPaso(step);
  };

  const addFiles = (tipo: "factura" | "material", list: FileList | null) => {
    if (!list) return;
    const nuevos = Array.from(list).map((f) => ({ id: Date.now() + Math.random() + "", file: f }));
    if (tipo === "factura") setFacturaFiles((prev) => prev.concat(nuevos));
    else setMaterialFiles((prev) => prev.concat(nuevos));
  };

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Error leyendo archivo: " + file.name));
      reader.readAsDataURL(file);
    });

  const subirListaDrive = async (tipo: "factura" | "material", lista: ArchivoGin[]) => {
    if (lista.length === 0) return [];
    const filesPayload = await Promise.all(
      lista.map(async (item) => ({
        name: item.file.name,
        mimeType: item.file.type || "application/octet-stream",
        data: await fileToBase64(item.file),
      }))
    );
    const res = await apiGin<{ success: boolean; files?: { name: string; url: string }[]; message?: string }>(
      "uploadGINFiles",
      { tipo, files: filesPayload }
    );
    if (!res.success) {
      throw new Error(res.message || `Error subiendo ${tipo} a Google Drive`);
    }
    return res.files || [];
  };

  const submitGIN = async () => {
    if (!usuario || !compradorSeleccionado) {
      toast.error("Faltan datos de usuario o comprador");
      return;
    }

    const itemsSel = getSelectedItems();
    setEnviando(true);
    try {
      // 1. Subir evidencias a Google Drive (carpetas originales FACTURA y MATERIAL)
      const facturaUrls = await subirListaDrive("factura", facturaFiles);
      const materialUrls = await subirListaDrive("material", materialFiles);

      // 2. Guardar en Supabase con consecutivo PEN-XXXX
      const penGenerado = await crearPendienteGinSupabase({
        po: poInput.trim(),
        proveedor: vendor.trim(),
        org_code: org.trim(),
        factura: invoice.trim(),
        fecha_factura: fecha,
        motivo: reason,
        unidad: unit.trim(),
        comprador_uid: compradorSeleccionado.uid,
        comprador_nombre: compradorSeleccionado.nombre,
        comprador_email: compradorSeleccionado.email || "",
        elaborado_por_uid: usuario.uid,
        elaborado_por_nombre: reporterActual,
        comentarios_almacen: comments.trim(),
        items: itemsSel,
        foto_factura_urls: facturaUrls,
        imagen_material_urls: materialUrls,
      });

      // 3. Armar lista CC desde la configuración del motivo en Supabase
      const ccParts = [
        motivoConfigSeleccionado?.expeditor_email,
        motivoConfigSeleccionado?.almacen_emails,
        motivoConfigSeleccionado?.gerente_almacen_emails,
      ]
        .filter(Boolean)
        .join(",");

      // 4. Enviar correo vía Edge Function / Apps Script
      const correoDestino = compradorSeleccionado.email?.trim() || "";
      if (!correoDestino) {
        toast.warning(
          `Pendiente ${penGenerado} guardado, pero ${compradorSeleccionado.nombre} no tiene correo registrado.`
        );
      } else {
        try {
          await apiGin("sendGINNotificationEmail", {
            folio: penGenerado,
            poNumber: poInput.trim(),
            vendorName: vendor.trim(),
            invoice: invoice.trim(),
            invoiceReceivedDate: fecha,
            reason,
            buyerName: compradorSeleccionado.nombre,
            buyerEmail: correoDestino,
            ccEmails: ccParts,
            reportedBy: reporterActual,
            comentarios: comments.trim(),
            items: itemsSel,
            facturaUrls,
            materialUrls,
          });
          toast.success(`Solicitud de correo enviada a ${correoDestino} (${penGenerado}); verifica recepción o logs`);
        } catch (mailErr) {
          const msg = (mailErr as Error).message || "Error desconocido al enviar correo";
          console.error("Error enviando correo GIN:", mailErr);
          toast.error(`Pendiente ${penGenerado} guardado, pero falló el correo: ${msg}`);
        }
      }

      setSuccessId(penGenerado);
      onRegistrado?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const printProvisional = () => {
    if (!successId) return;
    try {
      imprimirEtiquetaProvisionalGIN({
        id: successId,
        po: poInput,
        proveedor: vendor,
        factura: invoice,
        fecha,
        motivo: reason,
        comprador: compradorSeleccionado?.nombre || "",
        items: getSelectedItems(),
      });
    } catch (e) { toast.error("Error generando etiqueta: " + (e as Error).message); }
  };

  const resetForm = () => {
    setPaso(1); setPoInput(""); setGinPOData(null); setItemsEdit([]); setPoContinue(false);
    setVendor(""); setOrg(""); setInvoice(""); setFecha(new Date().toISOString().split("T")[0]);
    setReason(""); setUnit(""); setBuyerUid(""); setComments("");
    setFacturaFiles([]); setMaterialFiles([]);
  };

  const selCount = getSelectedItems().length;

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-4">
      <h2 className="text-lg font-bold text-slate-800">Registrar Nuevo Pendiente GIN</h2>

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
            <div><label className={LBL}>Fecha de la factura *</label><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INP} /></div>
            <div><label className={LBL}>Motivo del correo *</label>
              <select value={reason} onChange={(e) => setReason(e.target.value)} className={INP + " bg-white"}>
                <option value="">Seleccione…</option>
                {motivosList.map((m) => <option key={m.id} value={m.motivo}>{m.motivo}</option>)}
              </select></div>
            <div><label className={LBL}>Unidad</label><input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="PZA, KG…" className={INP} /></div>
            <div><label className={LBL}>
                Comprador/Expeditor * {ginPOData?.buyerName ? <span className="text-[10px] text-violet-600 font-normal">(PO: {ginPOData.buyerName})</span> : null}
              </label>
              <select value={buyerUid} onChange={(e) => setBuyerUid(e.target.value)} disabled={cargandoUsuarios} className={INP + " bg-white disabled:bg-slate-100"}>
                <option value="">{cargandoUsuarios ? "Cargando compradores…" : "Seleccione…"}</option>
                {compradoresFirebase.map((c) => (
                  <option key={c.uid} value={c.uid}>{c.nombre} {c.email ? `(${c.email})` : "⚠️ SIN CORREO"}</option>
                ))}
              </select></div>
            <div><label className={LBL}>Elaborado por *</label>
              <input
                type="text"
                value={reporterActual}
                readOnly
                className={INP + " bg-slate-100 text-slate-600 cursor-not-allowed font-medium"}
              /></div>
            <div className="col-span-2 md:col-span-4"><label className={LBL}>Comentarios de almacén</label>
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
              <div className="text-xs font-bold text-green-700 uppercase mb-2">Foto Factura / Proforma / Inv Comercial</div>
              <button onClick={() => facturaInputRef.current?.click()} className="px-3 py-1.5 border border-green-600 text-green-700 rounded text-xs font-bold mb-2">📎 Subir archivos</button>
              {facturaFiles.map((f) => (
                <div key={f.id} className="flex items-center gap-2 bg-white border border-slate-200 rounded px-2 py-1 mb-1 text-xs">
                  <span>📄</span><span className="flex-1 truncate">{f.file.name}</span>
                  <button onClick={() => setFacturaFiles((prev) => prev.filter((x) => x.id !== f.id))} className="text-red-500 font-bold">✕</button>
                </div>
              ))}
            </div>
            <div className="border-l-4 border-amber-500 bg-slate-50 rounded-lg p-3">
              <div className="text-xs font-bold text-amber-600 uppercase mb-2">Imagen del Material *</div>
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
            <div><strong>Fecha factura:</strong> {fecha}</div>
            <div><strong>Motivo:</strong> {reason || "—"}</div>
            <div><strong>Comprador:</strong> {compradorSeleccionado?.nombre || "—"}</div>
            <div className="col-span-2"><strong>Elaborado por:</strong> {reporterActual || "—"}</div>
            <div className="col-span-2"><strong>Comentarios:</strong> {comments || "Ninguno"}</div>
            <div className="col-span-2"><strong>Partidas ({selCount}):</strong>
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
              {enviando ? "Subiendo y guardando…" : "📨 Enviar Registro"}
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
              <div className="bg-slate-100 rounded p-2 text-sm"><strong>PEN:</strong> <span className="font-mono font-bold">{successId}</span></div>
              <p className="text-xs text-slate-500">Asignado a {compradorSeleccionado?.nombre} y notificado por correo.</p>
              <button onClick={printProvisional} className="w-full px-4 py-2.5 bg-amber-500 text-white rounded-lg font-bold text-sm">🖨️ Imprimir Etiqueta Provisional</button>
              <button onClick={() => { resetForm(); setSuccessId(null); }} className="w-full px-4 py-2.5 bg-green-600 text-white rounded-lg font-bold text-sm">➕ Nuevo Registro</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}