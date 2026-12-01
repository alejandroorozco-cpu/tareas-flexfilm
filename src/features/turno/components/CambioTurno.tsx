import { useEffect, useRef, useState } from "react";
import { AsistentePaseTurno } from "./AsistentePaseTurno";
import {
  comprimirImagenArchivo,
  guardarCambioTurnoCompleto,
  listarResponsablesTurno, listarUsuariosActivosTurno, resolverEntranteSugeridoTurno, type SugerenciaEntranteTurno,
  obtenerUsuarioSesionTurno,
  suscribirUsuarioTurno,
  type TipoTurno,
} from "../utils/turnoSupabaseService";

const INP =
  "w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm outline-none focus:border-blue-500";
const INP_RO =
  "w-full border border-slate-200 bg-slate-50 text-slate-500 font-semibold rounded-lg px-2.5 py-2 text-sm cursor-not-allowed";
const LBL = "block text-xs font-semibold text-slate-500 mb-1";
const DRAFT_KEY = "ffErp_turnoDraft_v1";

interface ToastState {
  msg: string;
  type: "success" | "error" | "info";
}

function generarUUID(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function CambioTurno({ onGuardadoExitoso }: { onGuardadoExitoso?: () => void }) {
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generarUUID());
  const [turno, setTurno] = useState<TipoTurno | "">("");
  const [responsables, setResponsables] = useState<string[]>([]);
  const [cargandoResp, setCargandoResp] = useState(true);
  const [responsableSaliente, setResponsableSaliente] = useState(
    () => obtenerUsuarioSesionTurno().nombre
  );
  const [responsableEntrante, setResponsableEntrante] = useState("");
  const [nuevoEntranteManual, setNuevoEntranteManual] = useState(false);
  const [sugerenciaEntrante, setSugerenciaEntrante] = useState<SugerenciaEntranteTurno | null>(null);

  const [ginsOk, setGinsOk] = useState(0);
  const [ginsPend, setGinsPend] = useState("");
  const [incidencias, setIncidencias] = useState("");
  const [tareas, setTareas] = useState("");
  const [comentarios, setComentarios] = useState("");

  const [fotos, setFotos] = useState<{
    Rampa: string | null;
    Inspect: string | null;
    Paqueteria: string | null;
  }>({
    Rampa: null,
    Inspect: null,
    Paqueteria: null,
  });
  const [procesandoFoto, setProcesandoFoto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimer = useRef<number | undefined>(undefined);
  const rampaInputRef = useRef<HTMLInputElement>(null);
  const inspectInputRef = useRef<HTMLInputElement>(null);
  const paqueteriaInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string, type: ToastState["type"] = "success") => {
    setToast({ msg, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  };

  const cargarResponsables = async () => {
    setCargandoResp(true);
    try {
      const lista = await listarUsuariosActivosTurno();
      setResponsables(lista);
    } catch (e) {
      showToast("No se pudo cargar catálogo de responsables: " + (e as Error).message, "error");
    } finally {
      setCargandoResp(false);
    }
  };

  // Restaurar borrador si recargaron la página
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d.turno) setTurno(d.turno);
        if (d.responsableEntrante) setResponsableEntrante(d.responsableEntrante);
        if (typeof d.ginsOk === "number") setGinsOk(d.ginsOk);
        if (d.ginsPend) setGinsPend(d.ginsPend);
        if (d.incidencias) setIncidencias(d.incidencias);
        if (d.tareas) setTareas(d.tareas);
        if (d.comentarios) setComentarios(d.comentarios);
      }
    } catch {
      // Ignorar borrador inválido
    }

    void cargarResponsables();

    return suscribirUsuarioTurno((nombre) => {
      if (nombre) setResponsableSaliente(nombre);
    });
  }, []);

  // Guardar borrador automático en localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          turno,
          responsableEntrante,
          ginsOk,
          ginsPend,
          incidencias,
          tareas,
          comentarios,
        })
      );
    } catch {
      // Ignorar si almacenamiento está lleno
    }
  }, [turno, responsableEntrante, ginsOk, ginsPend, incidencias, tareas, comentarios]);

  const ultimoAutoSugeridoRef = useRef<string>("");

  useEffect(() => {
    let cancelado = false;
    void (async () => {
      const res = await resolverEntranteSugeridoTurno(turno, responsableSaliente, responsables);
      if (cancelado) return;
      setSugerenciaEntrante(res);

      if (res?.nombreSugerido) {
        const sugeridoNorm = res.nombreSugerido.trim().toUpperCase();
        setResponsableEntrante((actual) => {
          const actualNorm = actual.trim().toUpperCase();
          if (!actualNorm || actualNorm === ultimoAutoSugeridoRef.current) {
            ultimoAutoSugeridoRef.current = sugeridoNorm;
            setNuevoEntranteManual(false);
            return res.nombreSugerido;
          }
          return actual;
        });
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [turno, responsableSaliente, responsables]);

  const counter = (delta: number) => {
    setGinsOk((prev) => Math.max(0, prev + delta));
  };

  const handleFoto = async (tipo: "Rampa" | "Inspect" | "Paqueteria", file: File | null) => {
    if (!file) return;
    setProcesandoFoto(tipo);
    try {
      const comprimida = await comprimirImagenArchivo(file);
      setFotos((prev) => ({ ...prev, [tipo]: comprimida }));
      showToast(`Foto ${tipo} optimizada y lista`);
    } catch (e) {
      showToast((e as Error).message || `Error procesando foto ${tipo}`, "error");
    } finally {
      setProcesandoFoto(null);
    }
  };

  const triggerCamara = (tipo: "Rampa" | "Inspect" | "Paqueteria") => {
    const refs = { Rampa: rampaInputRef, Inspect: inspectInputRef, Paqueteria: paqueteriaInputRef };
    const inp = refs[tipo].current;
    if (inp) {
      inp.setAttribute("capture", "environment");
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

  const reset = () => {
    setIdempotencyKey(generarUUID());
    setTurno("");
    setResponsableSaliente((prev) => prev || obtenerUsuarioSesionTurno().nombre);
    setResponsableEntrante("");
    setNuevoEntranteManual(false);
    setGinsOk(0);
    setGinsPend("");
    setIncidencias("");
    setTareas("");
    setComentarios("");
    setFotos({ Rampa: null, Inspect: null, Paqueteria: null });
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // Ignorar
    }
  };

  const guardar = async () => {
    const salienteActual = (responsableSaliente || obtenerUsuarioSesionTurno().nombre).trim().toUpperCase();
    const entranteActual = responsableEntrante.trim().toUpperCase();

    if (!turno || !salienteActual || !entranteActual) {
      showToast("Completa Turno Saliente, Saliente y Entrante", "error");
      return;
    }
    if (salienteActual === entranteActual) {
      showToast("El Responsable Entrante debe ser diferente al Saliente", "error");
      return;
    }

    setEnviando(true);
    try {
      const { gasOk, gasMensaje } = await guardarCambioTurnoCompleto({
        idempotencyKey,
        turno,
        responsableSaliente: salienteActual,
        responsableEntrante: entranteActual,
        ginsRealizados: ginsOk,
        ginsPendientes: ginsPend,
        incidencias,
        tareasPendientes: tareas,
        comentarios,
        fotoRampaB64: fotos.Rampa,
        fotoInspectB64: fotos.Inspect,
        fotoPaqueteriaB64: fotos.Paqueteria,
      });

      if (gasOk) {
        showToast("✅ Guardado en Supabase y enviado a Sheets / Telegram");
      } else {
        showToast(
          `✅ Guardado en Supabase (aviso GAS: ${gasMensaje})`,
          "info"
        );
      }

      reset();
      void cargarResponsables();
      onGuardadoExitoso?.();
    } catch (e) {
      showToast((e as Error).message || "Error al guardar pase de turno", "error");
    } finally {
      setEnviando(false);
    }
  };

  const opcionesEntrante = responsables.filter(
    (r) => r.toUpperCase() !== responsableSaliente.toUpperCase()
  );

  const FotoCard = ({ tipo }: { tipo: "Rampa" | "Inspect" | "Paqueteria" }) => {
    const iconos = { Rampa: "📸", Inspect: "🔍", Paqueteria: "📦" };
    const refs = { Rampa: rampaInputRef, Inspect: inspectInputRef, Paqueteria: paqueteriaInputRef };
    const foto = fotos[tipo];
    const cargandoEsta = procesandoFoto === tipo;

    return (
      <div className="bg-white border border-slate-200 rounded-lg p-3 text-center">
        <div className="font-bold text-sm mb-2 flex items-center justify-between">
          <span>
            {iconos[tipo]} {tipo}
          </span>
          {foto && (
            <button
              type="button"
              onClick={() => setFotos((prev) => ({ ...prev, [tipo]: null }))}
              className="text-xs text-red-500 hover:text-red-700 font-semibold"
            >
              Quitar
            </button>
          )}
        </div>
        <div className="h-32 border-2 border-dashed border-slate-300 rounded-lg flex items-center justify-center overflow-hidden bg-slate-50 mb-2">
          {cargandoEsta ? (
            <span className="text-xs font-semibold text-blue-600">Optimizando imagen…</span>
          ) : foto ? (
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
            void handleFoto(tipo, e.target.files?.[0] || null);
            e.target.value = "";
          }}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={cargandoEsta || enviando}
            onClick={() => triggerCamara(tipo)}
            className="px-2 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
          >
            📷 Foto
          </button>
          <button
            type="button"
            disabled={cargandoEsta || enviando}
            onClick={() => triggerGaleria(tipo)}
            className="px-2 py-1.5 border border-slate-300 rounded text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            🖼️ Galería
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Información del turno */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            🕒 Información del Turno
          </div>
          {!cargandoResp && (
            <button
              type="button"
              onClick={() => void cargarResponsables()}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              🔄 Actualizar lista
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className={LBL}>Turno Saliente *</label>
            <select
              value={turno}
              onChange={(e) => setTurno(e.target.value as TipoTurno | "")}
              className={INP + " bg-white"}
            >
              <option value="">Selecciona…</option>
              <option value="matutino">🌅 Matutino</option>
              <option value="vespertino">🌇 Vespertino</option>
              <option value="nocturno">🌙 Nocturno</option>
            </select>
          </div>

          <div>
            <label className={LBL}>Responsable Saliente *</label>
            <input
              type="text"
              value={responsableSaliente}
              readOnly
              placeholder="Cargando usuario…"
              title="Usuario autenticado en la sesión actual"
              className={INP_RO + " uppercase"}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-500">Responsable Entrante *</label>
              <button
                type="button"
                onClick={() => {
                  setNuevoEntranteManual((v) => !v);
                  setResponsableEntrante("");
                }}
                className="text-[11px] font-semibold text-blue-600 hover:underline"
              >
                {nuevoEntranteManual ? "Elegir de lista" : "+ Escribir nombre"}
              </button>
            </div>

            {nuevoEntranteManual || (!cargandoResp && opcionesEntrante.length === 0) ? (
              <input
                type="text"
                value={responsableEntrante}
                onChange={(e) => setResponsableEntrante(e.target.value)}
                placeholder="NOMBRE COMPLETO..."
                className={INP + " uppercase"}
              />
            ) : (
              <select
                value={responsableEntrante}
                onChange={(e) => setResponsableEntrante(e.target.value)}
                className={INP + " bg-white"}
              >
                <option value="">
                  {cargandoResp ? "Cargando responsables…" : "Selecciona entrante…"}
                </option>
                {opcionesEntrante.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      <AsistentePaseTurno
    responsableSaliente={responsableSaliente}
    responsableEntrante={responsableEntrante}
    onAplicarGinsPendientes={(texto) => setGinsPend((prev) => (prev ? `${prev}, ${texto}` : texto))}
    onAplicarIncidencias={(texto) => setIncidencias((prev) => (prev ? `${prev} | ${texto}` : texto))}
  />

  {/* Control de GINs */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          📋 Control de GINs
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className={LBL}>GINs Realizados</label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => counter(-1)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg font-bold hover:bg-slate-50"
              >
                −
              </button>
              <input
                type="number"
                min={0}
                value={ginsOk}
                onChange={(e) => setGinsOk(Math.max(0, Number(e.target.value) || 0))}
                className="w-20 text-center border border-slate-300 rounded-lg px-2 py-1.5 font-bold text-sm"
              />
              <button
                type="button"
                onClick={() => counter(1)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg font-bold hover:bg-slate-50"
              >
                +
              </button>
            </div>
          </div>
          <div className="md:col-span-2">
            <label className={LBL}>GINs Pendientes</label>
            <input
              value={ginsPend}
              onChange={(e) => setGinsPend(e.target.value)}
              placeholder="Ej: GIN-789, GIN-456"
              className={INP + " uppercase"}
            />
          </div>
        </div>
      </div>

      {/* Reporte de actividades */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          📝 Reporte de Actividades
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={LBL}>Incidencias</label>
            <textarea
              value={incidencias}
              onChange={(e) => setIncidencias(e.target.value)}
              placeholder="Sin incidencias…"
              rows={2}
              className={INP + " uppercase resize-none"}
            />
          </div>
          <div>
            <label className={LBL}>Tareas Pendientes</label>
            <textarea
              value={tareas}
              onChange={(e) => setTareas(e.target.value)}
              placeholder="Sin tareas…"
              rows={2}
              className={INP + " uppercase resize-none"}
            />
          </div>
          <div className="md:col-span-2">
            <label className={LBL}>Comentarios adicionales</label>
            <textarea
              value={comentarios}
              onChange={(e) => setComentarios(e.target.value)}
              rows={2}
              className={INP + " uppercase resize-none"}
            />
          </div>
        </div>
      </div>

      {/* Evidencia fotográfica */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          📷 Evidencia Fotográfica
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <FotoCard tipo="Rampa" />
          <FotoCard tipo="Inspect" />
          <FotoCard tipo="Paqueteria" />
        </div>
      </div>

      {/* Botón guardar */}
      <button
        type="button"
        onClick={() => void guardar()}
        disabled={enviando || !!procesandoFoto}
        className="w-full py-3 bg-green-600 text-white rounded-xl font-bold text-base hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
      >
        {enviando ? (
          <>
            <span className="animate-spin">⟳</span> Guardando en Supabase y enviando alertas…
          </>
        ) : (
          <>💾 Guardar Pase de Turno</>
        )}
      </button>

      {/* Toast inline */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] w-[90%] max-w-[400px] pointer-events-none">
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