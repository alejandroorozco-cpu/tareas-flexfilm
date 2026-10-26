import { useEffect, useRef, useState } from "react";
import SignaturePad from "signature_pad";
import { apiResp } from "../utils/respApi";
import { fileToBase64, initSignaturePad, normalizeEmpId } from "../utils/respUtils";
import type {
  CoResponsable, DatosBusquedaFolio, Empleado, InvItem,
  ModalMode, RespInitialData, RespItemForm,
} from "../utils/typesResp";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";
const LBL = "block text-xs font-semibold text-slate-500 mb-0.5";

interface ToastState { msg: string; type: "success" | "error" | "info"; }

export function CartaResponsiva() {
  const [tab, setTab] = useState<"nueva" | "buscar">("nueva");
  const [data, setData] = useState<RespInitialData | null>(null);
  const [empId, setEmpId] = useState("");
  const [empNombre, setEmpNombre] = useState("");
  const [area, setArea] = useState("");
  const [linea, setLinea] = useState("");
  const [items, setItems] = useState<RespItemForm[]>([]);
  const [enviando, setEnviando] = useState(false);

  const [folioBuscar, setFolioBuscar] = useState("");
  const [resultadoBusqueda, setResultadoBusqueda] = useState<DatosBusquedaFolio[] | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("new");
  const [modalTargetItemId, setModalTargetItemId] = useState<number | null>(null);
  const [modalFolio, setModalFolio] = useState("");
  const [modalCod, setModalCod] = useState("");
  const [modalEmpId, setModalEmpId] = useState("");
  const [modalEmpNombre, setModalEmpNombre] = useState("");
  const [guardandoCoResp, setGuardandoCoResp] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const padMainRef = useRef<SignaturePad | null>(null);
  const padModalRef = useRef<SignaturePad | null>(null);
  const canvasMainRef = useRef<HTMLCanvasElement>(null);
  const canvasModalRef = useRef<HTMLCanvasElement>(null);

  const showToast = (msg: string, type: ToastState["type"] = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  // Cargar catálogos
  useEffect(() => {
    apiResp<RespInitialData>("getRespData", {})
      .then((res) => {
        if (!res.success) { showToast("Error: " + (res.message || "Sin datos"), "error"); return; }
        setData(res);
        if (items.length === 0) agregarItem();
      })
      .catch((e) => showToast("Error: " + (e as Error).message, "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Inicializar firma principal con reintentos hasta que el canvas tenga dimensiones
  useEffect(() => {
    if (tab !== "nueva" || !canvasMainRef.current) return;
    let alive = true;
    const tryInit = () => {
      if (!alive || !canvasMainRef.current) return;
      if (padMainRef.current) return;
      const w = canvasMainRef.current.offsetWidth;
      const h = canvasMainRef.current.offsetHeight;
      if (w > 0 && h > 0) {
        padMainRef.current = initSignaturePad(canvasMainRef.current);
      } else {
        window.setTimeout(tryInit, 100);
      }
    };
    tryInit();
    return () => { alive = false; };
  }, [tab]);

  // Inicializar firma del modal con reintentos
  useEffect(() => {
    if (!modalOpen || !canvasModalRef.current) return;
    let alive = true;
    const tryInit = () => {
      if (!alive || !canvasModalRef.current) return;
      if (padModalRef.current) return;
      const w = canvasModalRef.current.offsetWidth;
      const h = canvasModalRef.current.offsetHeight;
      if (w > 0 && h > 0) {
        padModalRef.current = initSignaturePad(canvasModalRef.current);
      } else {
        window.setTimeout(tryInit, 100);
      }
    };
    tryInit();
    return () => { alive = false; padModalRef.current = null; };
  }, [modalOpen]);

  const buscarEmpleado = (val: string): Empleado | undefined => {
    if (!data || !val) return undefined;
    const v = val.toString().trim();
    if (!v) return undefined;
    const nv = normalizeEmpId(v);
    let emp = data.empleados.find((e) => normalizeEmpId(e.id) === nv);
    if (!emp && /^\d+$/.test(v)) emp = data.empleados.find((e) => parseFloat(e.id) === parseFloat(v));
    if (!emp) {
      const uv = v.toUpperCase();
      emp = data.empleados.find((e) => (e.nombre || "").toUpperCase() === uv) ||
        (uv.length >= 3 ? data.empleados.find((e) => (e.nombre || "").toUpperCase().indexOf(uv) === 0) || undefined : undefined);
    }
    return emp;
  };

  const onEmpIdChange = (val: string) => {
    setEmpId(val);
    const emp = buscarEmpleado(val);
    setEmpNombre(emp ? emp.nombre : "");
  };

  const agregarItem = () => {
    setItems((prev) => prev.concat([{
      id: Date.now(), cant: 1, cod: "", desc: "", descLocked: false,
      obs: "", fotoFile: null, fotoB64: null, responsables: [],
    }]));
  };

  const eliminarItem = (id: number) => {
    setItems((prev) => {
      if (prev.length <= 1) { showToast("Mínimo 1 material", "error"); return prev; }
      return prev.filter((x) => x.id !== id);
    });
  };

  const updItem = (id: number, patch: Partial<RespItemForm>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const onCodChange = (id: number, val: string) => {
    const cod = val.toUpperCase();
    const inv = data?.inventario.find((i) => i.cod === cod);
    if (inv) updItem(id, { cod, desc: inv.desc, descLocked: true });
    else updItem(id, { cod, descLocked: false });
  };

  const onFotoSeleccionada = async (id: number, file: File | null) => {
    if (!file) { updItem(id, { fotoFile: null, fotoB64: null }); return; }
    try {
      const b64 = await fileToBase64(file);
      updItem(id, { fotoFile: file, fotoB64: b64 });
    } catch { showToast("Error leyendo foto", "error"); }
  };

  const borrarCoResp = (itemId: number, idx: number) => {
    setItems((prev) => prev.map((it) => {
      if (it.id !== itemId) return it;
      const r = it.responsables.slice();
      r.splice(idx, 1);
      return { ...it, responsables: r };
    }));
  };

  const abrirModalNuevo = (itemId: number) => {
    setModalMode("new");
    setModalTargetItemId(itemId);
    setModalEmpId(""); setModalEmpNombre("");
    setModalOpen(true);
  };

  const abrirModalUpdate = (folio: string, cod: string) => {
    setModalMode("update");
    setModalFolio(folio);
    setModalCod(cod);
    setModalEmpId(""); setModalEmpNombre("");
    setModalOpen(true);
  };

  const cerrarModal = () => { setModalOpen(false); padModalRef.current?.clear(); };

  const guardarCoResp = async () => {
    const id = modalEmpId.trim();
    const nombre = modalEmpNombre.trim();
    if (!id || !nombre) { showToast("Empleado inválido", "error"); return; }
    if (!padModalRef.current) { showToast("Área de firma no cargó", "error"); return; }
    if (padModalRef.current.isEmpty()) { showToast("Firma obligatoria", "error"); return; }
    const firma = padModalRef.current.toDataURL();

    if (modalMode === "new") {
      if (modalTargetItemId === null) return;
      setItems((prev) => prev.map((it) => {
        if (it.id !== modalTargetItemId) return it;
        return { ...it, responsables: it.responsables.concat([{ id, nombre, firmaBase64: firma }]) };
      }));
      cerrarModal();
      return;
    }

    // update: agregar co-responsable tardío a folio existente
    setGuardandoCoResp(true);
    try {
      const res = await apiResp<{ success: boolean; error?: string }>("agregarCoRespTardio", {
        data: { folio: modalFolio, codigoItem: modalCod, empleadoId: id, empleadoNombre: nombre, firmaBase64: firma },
      });
      if (res.success) { showToast("Co-responsable agregado"); cerrarModal(); }
      else showToast("Error: " + (res.error || "Desconocido"), "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setGuardandoCoResp(false); }
  };

  const buscarFolio = async () => {
    const f = folioBuscar.trim();
    if (!f) { showToast("Ingrese un folio", "error"); return; }
    try {
      const res = await apiResp<{ success: boolean; datos?: DatosBusquedaFolio[]; message?: string }>("buscarFolioResp", { folio: f });
      if (!res.success) { setResultadoBusqueda([]); showToast(res.message || "No encontrado", "error"); return; }
      setResultadoBusqueda(res.datos || []);
      if (!res.datos?.length) showToast("Sin resultados", "info");
    } catch (e) { showToast((e as Error).message, "error"); }
  };

  const enviarResponsiva = async () => {
    const empIdV = empId.trim();
    let empNomV = empNombre.trim();
    if (!empNomV && empIdV) {
      const emp = buscarEmpleado(empIdV);
      if (emp) { empNomV = emp.nombre; setEmpNombre(emp.nombre); }
    }
    if (!empIdV || !empNomV) { showToast("Seleccione un empleado", "error"); return; }
    if (!area) { showToast("Seleccione un área", "error"); return; }
    const itemsValidos = items.filter((i) => i.cod);
    if (!itemsValidos.length) { showToast("Agregue al menos un material con código", "error"); return; }
    if (!padMainRef.current || padMainRef.current.isEmpty()) { showToast("La firma del responsable es obligatoria", "error"); return; }

    setEnviando(true);
    try {
      const itemsFinal = await Promise.all(itemsValidos.map(async (h) => ({
        cant: h.cant || 1, cod: h.cod, desc: h.desc, obs: h.obs,
        fotoBase64: h.fotoB64 || null, responsables: h.responsables,
      })));
      const res = await apiResp<{ success: boolean; id?: string; error?: string; message?: string; pdfUrl?: string }>(
        "procesarResponsiva",
        {
          form: {
            empleadoId: empIdV, empleadoNombre: empNomV, area, linea,
            firmaBase64: padMainRef.current.toDataURL(),
            jsonItems: JSON.stringify(itemsFinal),
          },
        }
      );
      if (res.success) {
        showToast(`Responsiva registrada: ${res.id}`, "success");
        setEmpId(""); setEmpNombre(""); setItems([]);
        padMainRef.current?.clear();
        setTimeout(agregarItem, 100);
      } else showToast("Error: " + (res.error || res.message || "Desconocido"), "error");
    } catch (e) { showToast((e as Error).message, "error"); }
    finally { setEnviando(false); }
  };

  const empSuggestions = data && empId.trim()
    ? data.empleados.filter((e) => {
        const v = empId.trim().toUpperCase();
        return e.id.toUpperCase().includes(v) || e.nombre.toUpperCase().includes(v);
      }).slice(0, 8)
    : [];

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Carta Responsiva</h1>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-200">
        <button onClick={() => setTab("nueva")}
          className={"px-4 py-2 text-sm font-bold border-b-2 " + (tab === "nueva" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700")}>
          ➕ Nueva Responsiva
        </button>
        <button onClick={() => setTab("buscar")}
          className={"px-4 py-2 text-sm font-bold border-b-2 " + (tab === "buscar" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700")}>
          🔎 Buscar / Co-Resp
        </button>
      </div>

      {/* TAB: Nueva */}
      {tab === "nueva" && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">👤 Responsable Principal</div>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
              <div className="md:col-span-2 relative">
                <label className={LBL}>No. Empleado</label>
                <input value={empId} onChange={(e) => onEmpIdChange(e.target.value)}
                  placeholder="Buscar ID…" className={INP + " uppercase"} autoComplete="off" />
                {empSuggestions.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {empSuggestions.map((e) => (
                      <button key={e.id} onClick={() => { setEmpId(e.id); setEmpNombre(e.nombre); }}
                        className="block w-full text-left px-3 py-2 hover:bg-blue-50 text-xs border-b border-slate-100 last:border-0">
                        <span className="font-mono font-bold text-blue-600">{e.id}</span> — {e.nombre}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="md:col-span-2"><label className={LBL}>Nombre</label>
                <input value={empNombre} readOnly className={INP + " bg-slate-50"} /></div>
              <div><label className={LBL}>Área</label>
                <select value={area} onChange={(e) => setArea(e.target.value)} className={INP + " bg-white"}>
                  <option value="">Área…</option>
                  {(data?.areas || []).map((a) => <option key={a} value={a}>{a}</option>)}
                </select></div>
              <div><label className={LBL}>Línea</label>
                <select value={linea} onChange={(e) => setLinea(e.target.value)} className={INP + " bg-white"}>
                  <option value="">Línea…</option>
                  {(data?.lineas || []).map((l) => <option key={l} value={l}>{l}</option>)}
                </select></div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">🛠️ Materiales</div>
              <button onClick={agregarItem} className="px-3 py-1 bg-green-600 text-white rounded-lg text-xs font-bold">➕ Agregar</button>
            </div>
            <div className="space-y-3">
              {items.map((it) => (
                <div key={it.id} className="bg-white border border-slate-200 border-l-4 border-l-blue-500 rounded-lg p-3 relative">
                  <button onClick={() => eliminarItem(it.id)} className="absolute top-2 right-2 text-red-500 hover:text-red-700">✕</button>
                  <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                    <div><label className={LBL}>Cant.</label>
                      <input type="number" min={1} value={it.cant}
                        onChange={(e) => updItem(it.id, { cant: parseInt(e.target.value) || 1 })}
                        className={INP} /></div>
                    <div className="md:col-span-2"><label className={LBL}>Código</label>
                      <input value={it.cod} onChange={(e) => onCodChange(it.id, e.target.value)}
                        placeholder="Buscar…" className={INP + " uppercase"} autoComplete="off" /></div>
                    <div className="md:col-span-3"><label className={LBL}>Descripción</label>
                      <input value={it.desc} disabled={it.descLocked}
                        onChange={(e) => updItem(it.id, { desc: e.target.value.toUpperCase() })}
                        className={INP + (it.descLocked ? " bg-slate-50" : "") + " uppercase"} /></div>
                    <div className="md:col-span-6"><label className={LBL}>Observaciones</label>
                      <input value={it.obs} onChange={(e) => updItem(it.id, { obs: e.target.value.toUpperCase() })}
                        className={INP + " uppercase"} /></div>
                    <div className="md:col-span-3">
                      <label className={LBL}>📷 Foto Evidencia</label>
                      <input type="file" accept="image/*" id={"foto-" + it.id} style={{ display: "none" }}
                        onChange={(e) => { onFotoSeleccionada(it.id, e.target.files?.[0] || null); e.target.value = ""; }} />
                      <div className="flex gap-2">
                        <button type="button"
                          onClick={() => { const inp = document.getElementById("foto-" + it.id) as HTMLInputElement; inp?.setAttribute("capture", "camera"); inp?.click(); }}
                          className="flex-1 px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold">📷 Cámara</button>
                        <button type="button"
                          onClick={() => { const inp = document.getElementById("foto-" + it.id) as HTMLInputElement; inp?.removeAttribute("capture"); inp?.click(); }}
                          className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold">🖼️ Galería</button>
                      </div>
                      {it.fotoFile && <div className="text-xs text-green-600 mt-1">✅ {it.fotoFile.name}</div>}
                    </div>
                    <div className="md:col-span-3">
                      <label className={LBL}>👥 Co-Responsables</label>
                      <div className="border border-slate-200 rounded-lg p-2 bg-slate-50 min-h-[42px] flex items-center flex-wrap gap-1">
                        {it.responsables.length === 0 && <span className="text-xs text-slate-400 italic">Nadie</span>}
                        {it.responsables.map((r, i) => (
                          <span key={i} className="inline-flex items-center gap-1 bg-slate-800 text-white text-xs px-2 py-0.5 rounded-full">
                            {r.nombre.split(" ")[0]}
                            <button onClick={() => borrarCoResp(it.id, i)} className="hover:text-red-300">✕</button>
                          </span>
                        ))}
                        <button onClick={() => abrirModalNuevo(it.id)}
                          className="ml-auto px-2 py-1 border border-slate-400 rounded text-xs font-semibold hover:bg-white">➕</button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border-2 border-amber-400 shadow-sm p-4">
            <div className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-2">✍️ Firma del Responsable</div>
            <canvas ref={canvasMainRef} className="w-full h-40 border-2 border-dashed border-slate-300 rounded-lg bg-white block" />
            <button onClick={() => padMainRef.current?.clear()}
              className="mt-2 px-3 py-1 border border-slate-300 rounded text-xs font-semibold hover:bg-slate-50">Limpiar</button>
          </div>

          <button onClick={enviarResponsiva} disabled={enviando}
            className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold text-base hover:bg-blue-700 disabled:opacity-50">
            {enviando ? "…" : "📨 Registrar y Enviar"}
          </button>
        </div>
      )}

      {/* TAB: Buscar / Co-Resp */}
      {tab === "buscar" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">🔎 Buscar Folio</div>
          <div className="flex gap-2">
            <input value={folioBuscar} onChange={(e) => setFolioBuscar(e.target.value.toUpperCase())}
              onKeyDown={(e) => { if (e.key === "Enter") buscarFolio(); }}
              placeholder="Ej. CR105" className={INP + " uppercase"} />
            <button onClick={buscarFolio} className="px-5 py-1.5 bg-blue-600 text-white rounded-lg font-bold text-sm">Buscar</button>
          </div>
          {resultadoBusqueda && (
            <div className="space-y-2 mt-2">
              {resultadoBusqueda.length === 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-sm">No encontrado</div>
              )}
              {resultadoBusqueda.map((d, i) => (
                <div key={i} className="flex items-center justify-between bg-white border border-slate-200 rounded-lg p-3">
                  <div>
                    <strong className="text-blue-600">{d.cod}</strong> — {d.desc}
                    <div className="text-xs text-slate-500">{d.titular}</div>
                  </div>
                  <button onClick={() => abrirModalUpdate(d.folio, d.cod)}
                    className="px-3 py-1.5 bg-slate-800 text-white rounded text-xs font-bold">➕ Agregar Persona</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Co-Responsable */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold">Firma Co-Responsable</h3>
              <button onClick={cerrarModal} className="text-slate-500">✕</button>
            </div>
            <div className="grid grid-cols-5 gap-2 mb-3">
              <div className="col-span-2"><label className={LBL}>No. Empleado</label>
                <input value={modalEmpId}
                  onChange={(e) => {
                    setModalEmpId(e.target.value);
                    const emp = data ? buscarEmpleado(e.target.value) : null;
                    setModalEmpNombre(emp ? emp.nombre : "");
                  }}
                  className={INP + " uppercase"} autoComplete="off" /></div>
              <div className="col-span-3"><label className={LBL}>Nombre</label>
                <input value={modalEmpNombre} readOnly className={INP + " bg-slate-50"} /></div>
            </div>
            <label className={LBL}>Firma</label>
            <canvas ref={canvasModalRef} className="w-full h-36 border-2 border-dashed border-slate-300 rounded-lg bg-white block" />
            <div className="flex justify-between mt-3">
              <button onClick={() => padModalRef.current?.clear()}
                className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold">Borrar firma</button>
              <button onClick={guardarCoResp} disabled={guardandoCoResp}
                className="px-4 py-1.5 bg-slate-800 text-white rounded text-sm font-bold disabled:opacity-50">
                {guardandoCoResp ? "…" : "Guardar"}
              </button>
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
  );
}