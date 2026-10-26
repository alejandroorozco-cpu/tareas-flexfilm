import { useEffect, useRef, useState } from "react";
import SignaturePad from "signature_pad";
import { apiUnif } from "../utils/unifApi";
import type { EmpleadoUniformes, ItemKey, ItemsSeleccion, UniformesResponse } from "../utils/typesUnif";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";
const LBL = "block text-xs font-semibold text-slate-500 mb-0.5";

const ITEMS: { key: ItemKey; label: string; icon: string }[] = [
  { key: "zapatos", label: "Zapatos", icon: "👢" },
  { key: "camisa", label: "Camisa", icon: "👕" },
  { key: "pantalon", label: "Pantalón", icon: "👖" },
  { key: "overol", label: "Overol", icon: "🦺" },
  { key: "cofia", label: "Cofia", icon: "🎭" },
];

interface ToastState { msg: string; type: "success" | "error" | "info"; }

export function EntregaUniformes() {
  const [numEmp, setNumEmp] = useState("");
  const [emp, setEmp] = useState<EmpleadoUniformes | null>(null);
  const [loading, setLoading] = useState(false);
  const [itemsSel, setItemsSel] = useState<ItemsSeleccion>({ zapatos: false, camisa: false, pantalon: false, overol: false, cofia: false });
  const [acepto, setAcepto] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const padRef = useRef<SignaturePad | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const showToast = (msg: string, type: ToastState["type"] = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  // Sincroniza el estado "acepto" con la realidad de firma + checkbox
  const sincronizarAcepto = () => {
    const firmaOk = padRef.current !== null && !padRef.current.isEmpty();
    const checkOk = acepto;
    const btn = document.getElementById("btnUnifFinalizar") as HTMLButtonElement | null;
    if (btn) btn.disabled = !(firmaOk && checkOk);
  };

  // Inicializar firma cuando el empleado exista Y haya items seleccionados
  useEffect(() => {
    const haySeleccionLocal = Object.values(itemsSel).some((v) => v);
    if (!emp || !haySeleccionLocal || !canvasRef.current) return;
    let alive = true;

    const initPad = () => {
      if (!alive || !canvasRef.current) return;
      
      // Limpiar instancia previa si existe
      if (padRef.current) {
        try { padRef.current.off(); } catch { /* ignore */ }
        padRef.current = null;
      }

      const canvas = canvasRef.current;
      // Esperar un frame para asegurar que el DOM ya pintó el canvas con sus dimensiones reales
      requestAnimationFrame(() => {
        if (!alive) return;
        
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(rect.width, 300);
        const h = Math.max(rect.height, 150);
        const ratio = Math.max(window.devicePixelRatio || 1, 1);

        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
        canvas.style.width = w + "px";
        canvas.style.height = h + "px";
        canvas.style.touchAction = "none";
        canvas.style.pointerEvents = "auto";

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.scale(ratio, ratio);
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        try {
          padRef.current = new SignaturePad(canvas, {
            backgroundColor: "rgb(255,255,255)",
            penColor: "rgb(0,0,0)",
            minWidth: 1,
            maxWidth: 3,
          });

          const onEnd = () => { if (alive) sincronizarAcepto(); };
          canvas.addEventListener("pointerup", onEnd);
          canvas.addEventListener("touchend", onEnd);
          canvas.addEventListener("mouseup", onEnd);
          (canvas as any).__onEnd = onEnd;
        } catch (e) {
          console.warn("[uniformes] Error inicializando firma:", e);
        }
      });
    };

    initPad();

    return () => {
      alive = false;
      if (canvasRef.current && (canvasRef.current as any).__onEnd) {
        const fn = (canvasRef.current as any).__onEnd;
        canvasRef.current.removeEventListener("pointerup", fn);
        canvasRef.current.removeEventListener("touchend", fn);
        canvasRef.current.removeEventListener("mouseup", fn);
      }
      if (padRef.current) {
        try { padRef.current.off(); } catch { /* ignore */ }
        padRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emp, itemsSel]);

  // Re-sincronizar cuando cambie el checkbox
  useEffect(() => { sincronizarAcepto(); }, [acepto]);

  // Vigilancia: si el usuario borra la firma, revocar aceptación automáticamente
  useEffect(() => {
    if (!acepto) return;
    const intervalo = window.setInterval(() => {
      if (padRef.current && padRef.current.isEmpty() && acepto) {
        setAcepto(false);
        showToast("La firma fue borrada, debes firmar nuevamente", "error");
      }
    }, 300);
    return () => window.clearInterval(intervalo);
  }, [acepto]);

  const validar = () => {
    const firmaOk = padRef.current && !padRef.current.isEmpty();
    setAcepto(!!firmaOk && acepto);
  };

  const buscar = async () => {
    const num = numEmp.trim();
    if (!num) { showToast("Ingrese número de empleado", "error"); return; }
    const cacheKey = "ffErp_unif_" + num;
    let cargadoDeCache = false;
    let cachedStr: string | null = null;
    try { cachedStr = localStorage.getItem(cacheKey); } catch { /* ignore */ }
    if (cachedStr) {
      try {
        const parsed = JSON.parse(cachedStr) as EmpleadoUniformes;
        setEmp(parsed);
        resetItems(parsed);
        showToast("Cargado al instante (Caché local)", "info");
        cargadoDeCache = true;
      } catch { /* ignore */ }
    }
    if (!cargadoDeCache) setLoading(true);
    try {
      const res = await apiUnif<UniformesResponse>("getEmpleadoData", { numEmpleado: num });
      if (!cargadoDeCache) setLoading(false);
      if (!res.success) {
        if (!cargadoDeCache) showToast(res.message || "No encontrado", "error");
        return;
      }
      const empFull: EmpleadoUniformes = {
        numEmp: res.numEmp || num,
        nombre: res.nombre || "N/A",
        zapatos: res.zapatos || "N/A",
        camisa: res.camisa || "N/A",
        pantalon: res.pantalon || "N/A",
        overol: res.overol || "N/A",
        pedido: res.pedido || "N/A",
        codigoUnitam: res.codigoUnitam || "N/A",
        adelanto: res.adelanto || "N/A",
        fechaAct: res.fechaAct || "N/A",
        correo: res.correo || "N/A",
        telefono: res.telefono || "N/A",
        area: res.area || "N/A",
        cofia: res.cofia || "N/A",
        organizacion: res.organizacion || "SIN ORGANIZACIÓN",
        autorizado: res.autorizado || false,
        entregados: res.entregados || { zapatos: false, camisa: false, pantalon: false, overol: false, cofia: false },
      };
      const strNew = JSON.stringify(empFull);
      if (cargadoDeCache && cachedStr !== strNew) {
        showToast("Datos actualizados desde el servidor", "info");
        setEmp(empFull);
        resetItems(empFull);
      } else if (!cargadoDeCache) {
        setEmp(empFull);
        resetItems(empFull);
      }
      try { localStorage.setItem(cacheKey, strNew); } catch { /* ignore */ }
    } catch (e) {
      if (!cargadoDeCache) { setLoading(false); showToast((e as Error).message, "error"); }
    }
  };

  const resetItems = (empData: EmpleadoUniformes) => {
    setItemsSel({ zapatos: false, camisa: false, pantalon: false, overol: false, cofia: false });
    setAcepto(false);
    if (padRef.current) padRef.current.clear();
  };

  const toggleItem = (key: ItemKey) => {
    if (!emp || !emp.autorizado) return;
    if (emp.entregados[key]) return; // ya entregado, no se puede tocar
    setItemsSel((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const haySel = Object.values(next).some((v) => v);
      if (!haySel) setAcepto(false);
      return next;
    });
  };

  const haySeleccion = Object.values(itemsSel).some((v) => v);

  const finalizar = async () => {
    if (!emp || !padRef.current || padRef.current.isEmpty()) {
      showToast("La firma es obligatoria", "error");
      return;
    }
    if (!acepto) {
      showToast("Confirme la recepción", "error");
      return;
    }
    setEnviando(true);
    try {
      const payload = {
        ...emp,
        firma: padRef.current.toDataURL(),
        items: itemsSel,
        comentarios: "",
      };
      const res = await apiUnif<{ success: boolean; message?: string }>("registrarConformidad", { datos: payload });
      if (res.success) {
        showToast("¡Registro exitoso! Firma guardada.", "success");
        try { localStorage.removeItem("ffErp_unif_" + emp.numEmp); } catch { /* ignore */ }
        reset();
      } else {
        showToast("Error: " + (res.message || "Desconocido"), "error");
      }
    } catch (e) {
      showToast((e as Error).message, "error");
    } finally {
      setEnviando(false);
    }
  };

  const reset = () => {
    setEmp(null);
    setNumEmp("");
    setItemsSel({ zapatos: false, camisa: false, pantalon: false, overol: false, cofia: false });
    setAcepto(false);
    if (padRef.current) padRef.current.clear();
  };

  const limpiarFirma = () => {
    padRef.current?.clear();
    setAcepto(false);
  };

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Entrega de Uniformes</h1>

      {/* Buscador */}
      {!emp && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">🔍 Buscar Colaborador</div>
          <div className="flex gap-2">
            <input
              value={numEmp}
              onChange={(e) => setNumEmp(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") buscar(); }}
              placeholder="Número de empleado…"
              className={INP}
              autoComplete="off"
            />
            <button
              onClick={buscar}
              disabled={loading}
              className="px-5 py-1.5 bg-blue-600 text-white rounded-lg font-bold text-sm disabled:opacity-50"
            >
              {loading ? "…" : " Buscar"}
            </button>
          </div>
        </div>
      )}

      {/* Contenido del empleado */}
      {emp && (
        <div className="space-y-4">
          {/* Alerta de adelanto */}
          {emp.adelanto && emp.adelanto !== "N/A" && (
            <div className="border-2 border-red-500 bg-red-50 rounded-xl p-4 flex items-start gap-3">
              <div className="text-red-600 text-2xl">️</div>
              <div>
                <div className="font-bold text-red-700">¡ADELANTO DETECTADO!</div>
                <div className="text-sm text-red-600">Registrado: <strong>{emp.adelanto}</strong></div>
                <div className="text-xs font-bold text-red-700 mt-1">PROHIBIDO ENTREGAR DUPLICADO SIN AUTORIZACIÓN.</div>
              </div>
            </div>
          )}

          {/* Alerta de no autorizado */}
          {!emp.autorizado && (
            <div className="border-2 border-red-400 bg-red-50 rounded-xl p-4 text-red-700">
              <div className="font-bold flex items-center gap-2">
                <span>🚫</span> No está considerado para esta entrega.
              </div>
              <div className="text-sm mt-1">Su organización no cuenta con autorización vigente.</div>
            </div>
          )}

          {/* Datos generales */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">👤 Datos Generales</div>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-sm">
              <div><div className={LBL}>Nombre</div><div className="font-bold">{emp.nombre}</div></div>
              <div><div className={LBL}>Empleado</div><div className="font-bold">{emp.numEmp}</div></div>
              <div><div className={LBL}>Organización</div><div className="font-bold text-blue-600">{emp.organizacion}</div></div>
              <div><div className={LBL}>Área</div><div>{emp.area}</div></div>
              <div><div className={LBL}>Pedido</div><div>{emp.pedido}</div></div>
              <div><div className={LBL}>Cód. Unitam</div><div className="font-bold text-cyan-600">{emp.codigoUnitam}</div></div>
            </div>
          </div>

          {/* Items de seguridad */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">🛡️ Conjunto de Seguridad</div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {ITEMS.map((it) => {
                const yaEntregado = emp.entregados[it.key];
                const seleccionado = itemsSel[it.key];
                return (
                  <button
                    key={it.key}
                    onClick={() => toggleItem(it.key)}
                    disabled={yaEntregado || !emp.autorizado}
                    className={
                      "rounded-xl border-2 p-4 text-center transition-all " +
                      (yaEntregado
                        ? "opacity-40 bg-slate-100 border-slate-200 cursor-not-allowed"
                        : seleccionado
                        ? "bg-emerald-50 border-emerald-500 scale-105 cursor-pointer"
                        : "bg-white border-slate-200 hover:border-blue-400 cursor-pointer")
                    }
                  >
                    <div className="text-3xl mb-2">{it.icon}</div>
                    <div className="text-xs font-bold uppercase text-slate-500">{it.label}</div>
                    <div className="font-bold text-sm mt-1">
                      {it.key === "cofia" && !yaEntregado ? "ENTREGAR" : (emp[it.key] as string) || "N/A"}
                    </div>
                    {yaEntregado && (
                      <span className="inline-block mt-2 text-xs font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded-full">
                        YA ENTREGADO
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Área de firma */}
          {haySeleccion && (
            <div className="bg-white rounded-xl border-2 border-amber-400 shadow-sm p-4" style={{ overflow: "visible" }}>
              <div className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-2">✍️ Firma de Conformidad</div>
              <div className="w-full h-[180px] relative bg-white rounded-lg border-2 border-dashed border-slate-300 overflow-hidden" style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}>
                <canvas
                  ref={canvasRef}
                  className="absolute inset-0 w-full h-full cursor-crosshair"
                  style={{ touchAction: 'none', pointerEvents: 'auto' }}
                />
              </div>
              <button
                onClick={limpiarFirma}
                className="mt-2 px-3 py-1 border border-slate-300 rounded text-xs font-semibold hover:bg-slate-50"
              >
                Borrar firma
              </button>
              <label className="flex items-start gap-3 mt-4 p-3 bg-slate-50 rounded-lg border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acepto}
                  onChange={(e) => {
                    const firmaOk = padRef.current !== null && !padRef.current.isEmpty();
                    if (e.target.checked && !firmaOk) {
                      showToast("Primero debes firmar", "error");
                      return;
                    }
                    setAcepto(e.target.checked);
                  }}
                  className="w-5 h-5 mt-0.5 accent-blue-600"
                />
                <span className="text-sm font-bold text-slate-700">
                  Confirmo la recepción física de los artículos seleccionados.
                </span>
              </label>
              <button
                onClick={finalizar}
                disabled={enviando}
                id="btnUnifFinalizar" className="w-full mt-4 py-3 bg-emerald-600 text-white rounded-xl font-bold text-base hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {enviando ? (
                  <><span className="animate-spin">⟳</span> Registrando…</>
                ) : (
                  <>✅ REGISTRAR Y FINALIZAR</>
                )}
              </button>
            </div>
          )}

          {/* Volver */}
          <div className="text-center">
            <button
              onClick={reset}
              className="text-slate-500 hover:text-slate-700 text-sm font-semibold"
            >
              ← Volver al buscador
            </button>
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
            <span>{toast.type === "success" ? "✅" : toast.type === "error" ? "" : "ℹ️"}</span>
            <span>{toast.msg}</span>
          </div>
        </div>
      )}
    </div>
  );
}