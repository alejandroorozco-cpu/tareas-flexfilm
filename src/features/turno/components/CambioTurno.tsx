import { useEffect, useRef, useState } from "react";
import { apiTurno } from "../utils/turnoApi";

const INP = "w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500";
const LBL = "block text-xs font-semibold text-slate-500 mb-0.5";

interface ToastState { msg: string; type: "success" | "error" | "info"; }

export function CambioTurno() {
  const [turno, setTurno] = useState("");
  const [responsables, setResponsables] = useState<string[]>([]);
  const [responsableSaliente, setResponsableSaliente] = useState("");
  const [responsableEntrante, setResponsableEntrante] = useState("");
  const [ginsOk, setGinsOk] = useState(0);
  const [ginsPend, setGinsPend] = useState("");
  const [incidencias, setIncidencias] = useState("");
  const [tareas, setTareas] = useState("");
  const [comentarios, setComentarios] = useState("");
  const [fotos, setFotos] = useState<{ Rampa: string | null; Inspect: string | null; Paqueteria: string | null }>({
    Rampa: null, Inspect: null, Paqueteria: null,
  });
  const [enviando, setEnviando] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const rampaInputRef = useRef<HTMLInputElement>(null);
  const inspectInputRef = useRef<HTMLInputElement>(null);
  const paqueteriaInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string, type: ToastState["type"] = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  };

  // Cargar responsables al montar
  useEffect(() => {
    apiTurno<{ success: boolean; responsables?: string[]; message?: string }>("getTurnoResponsables", {})
      .then((res) => {
        if (res.success && res.responsables) setResponsables(res.responsables);
        else showToast("Error: " + (res.message || "Sin responsables"), "error");
      })
      .catch((e) => showToast("Error: " + (e as Error).message, "error"));
  }, []);

  const counter = (delta: number) => {
    setGinsOk((prev) => Math.max(0, prev + delta));
  };

  const handleFoto = (tipo: "Rampa" | "Inspect" | "Paqueteria", file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const b64 = e.target?.result as string;
      setFotos((prev) => ({ ...prev, [tipo]: b64 }));
      showToast(`Foto ${tipo} lista`);
    };
    reader.readAsDataURL(file);
  };

  const triggerCamara = (tipo: "Rampa" | "Inspect" | "Paqueteria") => {
    const refs = { Rampa: rampaInputRef, Inspect: inspectInputRef, Paqueteria: paqueteriaInputRef };
    const inp = refs[tipo].current;
    if (inp) {
      inp.setAttribute("capture", "camera");
      inp.click();
    }
  };

  const triggerGaleria = (tipo: "Rampa" | "Inspect" | "Paqueteria") => {
    const refs = { Rampa: rampaInputRef, Inspect: inspectInputRef, Paqueteria: paqueteriaInputRef };
    const inp = refs[tipo].current;
    if (inp) {
      inp.removeAttribute("capture");
      inp.click();
    }
  };

  const comprimirFoto = (b64: string | null): Promise<string | null> => {
    if (!b64) return Promise.resolve(null);
    return new Promise((resolve) => {
      const img = new Image();
      img.src = b64;
      img.onload = () => {
        const cv = document.createElement("canvas");
        cv.width = img.width / 2;
        cv.height = img.height / 2;
        cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL("image/jpeg", 0.5));
      };
      img.onerror = () => resolve(null);
    });
  };

  const guardar = async () => {
    if (!turno || !responsableSaliente || !responsableEntrante) {
      showToast("Completa Turno, Saliente y Entrante", "error");
      return;
    }
    setEnviando(true);
    try {
      const payload = {
        turno,
        responsableSaliente,
        responsableEntrante,
        incidencias,
        tareasPendientes: tareas,
        comentarios,
        ginsRealizados: ginsOk.toString(),
        ginsPendientes: ginsPend,
        fotoRampa: await comprimirFoto(fotos.Rampa),
        fotoInspect: await comprimirFoto(fotos.Inspect),
        fotoPaqueteria: await comprimirFoto(fotos.Paqueteria),
      };
      const res = await apiTurno<{ success: boolean; message?: string }>("guardarCambioTurno", payload);
      if (res.success) {
        showToast(res.message || "Pase de turno guardado");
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
    setTurno("");
    setResponsableSaliente("");
    setResponsableEntrante("");
    setGinsOk(0);
    setGinsPend("");
    setIncidencias("");
    setTareas("");
    setComentarios("");
    setFotos({ Rampa: null, Inspect: null, Paqueteria: null });
  };

  const FotoCard = ({ tipo }: { tipo: "Rampa" | "Inspect" | "Paqueteria" }) => {
    const iconos = { Rampa: "📸", Inspect: "🔍", Paqueteria: "📦" };
    const refs = { Rampa: rampaInputRef, Inspect: inspectInputRef, Paqueteria: paqueteriaInputRef };
    const foto = fotos[tipo];
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-3 text-center">
        <div className="font-bold text-sm mb-2">{iconos[tipo]} {tipo}</div>
        <div className="h-32 border-2 border-dashed border-slate-300 rounded-lg flex items-center justify-center overflow-hidden bg-slate-50 mb-2">
          {foto ? (
            <img src={foto} alt={tipo} className="w-full h-full object-cover" />
          ) : (
            <span className="text-slate-400 text-3xl">{iconos[tipo]}</span>
          )}
        </div>
        <input
          ref={refs[tipo]}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => {
            handleFoto(tipo, e.target.files?.[0] || null);
            e.target.value = "";
          }}
        />
        <div className="grid grid-cols-2 gap-1">
          <button
            onClick={() => triggerCamara(tipo)}
            className="px-2 py-1 bg-blue-600 text-white rounded text-xs font-bold"
          >
            📷 Foto
          </button>
          <button
            onClick={() => triggerGaleria(tipo)}
            className="px-2 py-1 border border-slate-300 rounded text-xs font-semibold"
          >
            🖼️ Galería
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Cambio de Turno</h1>

      {/* Información del turno */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          <i className="fas fa-user-clock me-2"></i>Información del Turno
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className={LBL}>Turno Saliente</label>
            <select value={turno} onChange={(e) => setTurno(e.target.value)} className={INP + " bg-white"}>
              <option value="">Selecciona…</option>
              <option value="matutino">🌅 Matutino</option>
              <option value="vespertino"> Vespertino</option>
              <option value="nocturno">🌙 Nocturno</option>
            </select>
          </div>
          <div>
            <label className={LBL}>Responsable Saliente</label>
            <select value={responsableSaliente} onChange={(e) => setResponsableSaliente(e.target.value)} className={INP + " bg-white"}>
              <option value="">Cargando…</option>
              {responsables.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={LBL}>Responsable Entrante</label>
            <select value={responsableEntrante} onChange={(e) => setResponsableEntrante(e.target.value)} className={INP + " bg-white"}>
              <option value="">Cargando…</option>
              {responsables.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Control de GINs */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          <i className="fas fa-tasks me-2"></i>Control de GINs
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className={LBL}>GINs Realizados</label>
            <div className="flex items-center gap-2">
              <button onClick={() => counter(-1)} className="px-3 py-1 border border-slate-300 rounded font-bold">−</button>
              <input
                type="number"
                value={ginsOk}
                readOnly
                className="w-16 text-center border border-slate-300 rounded px-2 py-1 font-bold"
              />
              <button onClick={() => counter(1)} className="px-3 py-1 border border-slate-300 rounded font-bold">+</button>
            </div>
          </div>
          <div className="md:col-span-2">
            <label className={LBL}>GINs Pendientes</label>
            <input
              value={ginsPend}
              onChange={(e) => setGinsPend(e.target.value)}
              placeholder="Ej: GIN-789, GIN-456"
              className={INP}
            />
          </div>
        </div>
      </div>

      {/* Reporte de actividades */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          <i className="fas fa-clipboard-list me-2"></i>Reporte de Actividades
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={LBL}>Incidencias</label>
            <textarea
              value={incidencias}
              onChange={(e) => setIncidencias(e.target.value)}
              placeholder="Sin incidencias…"
              rows={2}
              className={INP + " resize-none"}
            />
          </div>
          <div>
            <label className={LBL}>Tareas Pendientes</label>
            <textarea
              value={tareas}
              onChange={(e) => setTareas(e.target.value)}
              placeholder="Sin tareas…"
              rows={2}
              className={INP + " resize-none"}
            />
          </div>
          <div className="md:col-span-2">
            <label className={LBL}>Comentarios adicionales</label>
            <textarea
              value={comentarios}
              onChange={(e) => setComentarios(e.target.value)}
              rows={2}
              className={INP + " resize-none"}
            />
          </div>
        </div>
      </div>

      {/* Evidencia fotográfica */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          <i className="fas fa-camera me-2"></i>Evidencia Fotográfica
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <FotoCard tipo="Rampa" />
          <FotoCard tipo="Inspect" />
          <FotoCard tipo="Paqueteria" />
        </div>
      </div>

      {/* Botón guardar */}
      <button
        onClick={guardar}
        disabled={enviando}
        className="w-full py-3 bg-green-600 text-white rounded-xl font-bold text-base hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {enviando ? (
          <>
            <span className="animate-spin">⟳</span> Guardando…
          </>
        ) : (
          <>
            <i className="fas fa-save"></i> Guardar Pase de Turno
          </>
        )}
      </button>

      {/* Toast inline */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] w-[90%] max-w-[360px] pointer-events-none">
          <div
            className={
              "rounded-xl px-4 py-3 font-semibold text-sm flex items-center gap-2 shadow-lg " +
              (toast.type === "success"
                ? "bg-green-50 text-green-800 border border-green-300"
                : toast.type === "error"
                ? "bg-red-50 text-red-800 border border-red-300"
                : "bg-blue-50 text-blue-800 border border-blue-300")
            }
          >
            <span>{toast.type === "success" ? "✅" : toast.type === "error" ? "⛔" : "ℹ️"}</span>
            <span>{toast.msg}</span>
          </div>
        </div>
      )}
    </div>
  );
}