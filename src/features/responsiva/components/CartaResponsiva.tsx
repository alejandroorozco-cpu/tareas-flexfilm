import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import SignaturePad from "signature_pad";
import { toast } from "sonner";
import { Drawer } from "vaul";
import {
  Camera,
  Database,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import {
  fileToBase64,
  initSignaturePad,
  normalizeEmpId,
  resizeSignaturePad,
} from "../utils/respUtils";
import type {
  CoResponsableItem,
  MaterialFormItem,
  RegistroResponsivaDb,
} from "../utils/typesResp";
import {
  buscarCodigos,
  cargarContextoPersonal,
  construirHtmlResponsiva,
  enviarEvidenciasTelegram,
  guardarResponsivaCompleta,
  imprimirRegistroDesdeSupabase,
  listarResponsivas,
  obtenerSiguienteFolio,
  subirFormatoADrive,
  type SugerenciaCodigo,
} from "../services/responsivaSupabaseService";

function crearMaterialVacio(): MaterialFormItem {
  return {
    cant: 1,
    cod: "",
    desc: "",
    obs: "",
    fotoNombre: null,
    fotoBase64: null,
    responsables: [],
  };
}

export function CartaResponsiva() {
  const usuario = useAuthStore((s) => s.usuario);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"nueva" | "guardadas">("nueva");
  const [folioSugerido, setFolioSugerido] = useState("CR1");
  const [empId, setEmpId] = useState("");
  const [empNombre, setEmpNombre] = useState("");
  const [area, setArea] = useState("");
  const [linea, setLinea] = useState("");
  const [items, setItems] = useState<MaterialFormItem[]>([crearMaterialVacio()]);
  const [guardando, setGuardando] = useState(false);
  const [filtroHistorial, setFiltroHistorial] = useState("");
  const [ultimoDriveUrl, setUltimoDriveUrl] = useState<string>("");

  const [sugerenciasFila, setSugerenciasFila] = useState<{
    idx: number;
    lista: SugerenciaCodigo[];
  } | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [coTargetIdx, setCoTargetIdx] = useState<number | null>(null);
  const [coEmpId, setCoEmpId] = useState("");
  const [coEmpNombre, setCoEmpNombre] = useState("");

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mainPadRef = useRef<SignaturePad | null>(null);
  const coCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coPadRef = useRef<SignaturePad | null>(null);
  const debounceTimersRef = useRef<Record<number, number>>({});

  const { data: contexto, isLoading: cargandoContexto } = useQuery({
    queryKey: ["responsiva_contexto"],
    queryFn: cargarContextoPersonal,
    staleTime: 1000 * 60 * 5,
  });

  const {
    data: registrosGuardados = [],
    isFetching: cargandoRegistros,
    refetch: refetchRegistros,
  } = useQuery({
    queryKey: ["responsiva_registros"],
    queryFn: () => listarResponsivas(300),
    staleTime: 1000 * 30,
  });

  const empleados = contexto?.empleados ?? [];
  const areas = contexto?.areas ?? [];
  const lineas = contexto?.lineas ?? [];

  const refrescarFolio = async () => {
    try {
      const sig = await obtenerSiguienteFolio();
      setFolioSugerido(sig);
    } catch {
      setFolioSugerido("CR1");
    }
  };

  useEffect(() => {
    void refrescarFolio();
    return () => {
      Object.values(debounceTimersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    if (tab !== "nueva") {
      mainPadRef.current?.off();
      mainPadRef.current = null;
      return;
    }

    let vivo = true;
    let timerId: number | undefined;

    const montarCanvas = () => {
      if (!vivo) return;
      const canvas = mainCanvasRef.current;
      if (!canvas) {
        timerId = window.setTimeout(montarCanvas, 60);
        return;
      }
      if (!mainPadRef.current) {
        mainPadRef.current = initSignaturePad(canvas);
      } else {
        resizeSignaturePad(canvas, mainPadRef.current);
      }
    };

    montarCanvas();
    const alRedimensionar = () => {
      if (mainCanvasRef.current && mainPadRef.current) {
        resizeSignaturePad(mainCanvasRef.current, mainPadRef.current);
      }
    };
    window.addEventListener("resize", alRedimensionar);

    return () => {
      vivo = false;
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener("resize", alRedimensionar);
      mainPadRef.current?.off();
      mainPadRef.current = null;
    };
  }, [tab]);

  useEffect(() => {
    if (!drawerOpen) {
      coPadRef.current?.off();
      coPadRef.current = null;
      return;
    }

    let vivo = true;
    let timerId: number | undefined;

    const montarCoCanvas = () => {
      if (!vivo) return;
      const canvas = coCanvasRef.current;
      if (!canvas) {
        timerId = window.setTimeout(montarCoCanvas, 60);
        return;
      }
      if (!coPadRef.current) {
        coPadRef.current = initSignaturePad(canvas);
      } else {
        resizeSignaturePad(canvas, coPadRef.current);
        coPadRef.current.clear();
      }
    };

    montarCoCanvas();
    return () => {
      vivo = false;
      if (timerId) window.clearTimeout(timerId);
      coPadRef.current?.off();
      coPadRef.current = null;
    };
  }, [drawerOpen]);

  const autocompletarEmpleado = (rawId: string, setterNombre: (n: string) => void) => {
    const norm = normalizeEmpId(rawId);
    if (!norm) return;
    const match = empleados.find(
      (e) => normalizeEmpId(e.id) === norm || e.id.toUpperCase() === norm
    );
    if (match?.nombre) {
      setterNombre(match.nombre.toUpperCase());
    }
  };

  const actualizarItem = (idx: number, patch: Partial<MaterialFormItem>) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, ...patch } : it))
    );
  };

  const buscarSugerenciaDebounced = (idx: number, termino: string) => {
    if (debounceTimersRef.current[idx]) {
      window.clearTimeout(debounceTimersRef.current[idx]);
    }
    debounceTimersRef.current[idx] = window.setTimeout(() => {
      void buscarCodigos(termino, 12).then((lista) => {
        if (lista.length > 0) {
          setSugerenciasFila({ idx, lista });
        } else {
          setSugerenciasFila((prev) => (prev?.idx === idx ? null : prev));
        }
      });
    }, 150);
  };

  const handleCambioCodigo = (idx: number, raw: string) => {
    const upper = raw.toUpperCase();
    actualizarItem(idx, { cod: upper });
    buscarSugerenciaDebounced(idx, upper);
  };

  const handleCambioDescripcion = (idx: number, raw: string) => {
    const upper = raw.toUpperCase();
    actualizarItem(idx, { desc: upper });
    if (!items[idx]?.cod.trim()) {
      buscarSugerenciaDebounced(idx, upper);
    }
  };

  const seleccionarSugerencia = (idx: number, sug: SugerenciaCodigo) => {
    actualizarItem(idx, {
      cod: sug.code,
      desc: sug.description || items[idx]?.desc || "",
    });
    setSugerenciasFila(null);
  };

  const handleSeleccionarFoto = async (idx: number, archivo?: File) => {
    if (!archivo) return;
    try {
      const b64 = await fileToBase64(archivo);
      actualizarItem(idx, {
        fotoNombre: archivo.name,
        fotoBase64: b64,
      });
      toast.success(`Evidencia cargada: ${archivo.name}`);
    } catch {
      toast.error("No se pudo procesar la imagen");
    }
  };

  const abrirDrawerCoResponsable = (idx: number) => {
    setCoTargetIdx(idx);
    setCoEmpId("");
    setCoEmpNombre("");
    setDrawerOpen(true);
  };

  const cerrarDrawerCoResponsable = () => {
    setDrawerOpen(false);
    coPadRef.current?.clear();
  };

  const confirmarCoResponsable = () => {
    if (!usuario) {
      toast.error("Debes iniciar sesión");
      return;
    }
    if (coTargetIdx === null) return;
    const idLimpio = normalizeEmpId(coEmpId) || coEmpId.trim().toUpperCase();
    const nomLimpio = coEmpNombre.trim().toUpperCase();
    if (!idLimpio || !nomLimpio) {
      toast.error("Captura el No. Empleado y nombre del co-responsable");
      return;
    }
    if (!coPadRef.current || coPadRef.current.isEmpty()) {
      toast.error("La firma del co-responsable es obligatoria");
      return;
    }

    const firmaCo = coPadRef.current.toDataURL("image/png");
    const nuevoCo: CoResponsableItem = {
      id: idLimpio,
      nombre: nomLimpio,
      firmaBase64: firmaCo,
    };

    setItems((prev) =>
      prev.map((it, i) =>
        i === coTargetIdx
          ? { ...it, responsables: [...it.responsables, nuevoCo] }
          : it
      )
    );
    toast.success(`Co-responsable ${nomLimpio} agregado`);
    cerrarDrawerCoResponsable();
  };

  const guardarResponsiva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuario) {
      toast.error("Debes iniciar sesión para guardar la responsiva");
      return;
    }

    const idLimpio = normalizeEmpId(empId) || empId.trim().toUpperCase();
    const nomLimpio = empNombre.trim().toUpperCase();
    const areaLimpia = area.trim().toUpperCase();
    const lineaLimpia = linea.trim().toUpperCase();

    if (!idLimpio || !nomLimpio || !areaLimpia) {
      toast.error("Completa No. Empleado, Nombre y Área");
      return;
    }

    const itemsValidos = items.filter(
      (it) => it.cod.trim() !== "" && it.desc.trim() !== ""
    );
    if (itemsValidos.length === 0) {
      toast.error("Agrega al menos un material con código y descripción");
      return;
    }

    if (!mainPadRef.current || mainPadRef.current.isEmpty()) {
      toast.error("La firma del responsable principal es obligatoria");
      return;
    }

    setGuardando(true);
    setUltimoDriveUrl("");

    try {
      const folio = await obtenerSiguienteFolio();
      const fechaTexto = new Date().toLocaleString("es-MX");
      const firmaPrincipal = mainPadRef.current.toDataURL("image/png");

      const htmlGenerado = await construirHtmlResponsiva({
        folio,
        fechaTexto,
        empleadoId: idLimpio,
        empleadoNombre: nomLimpio,
        area: areaLimpia,
        firmaBase64: firmaPrincipal,
        items: itemsValidos,
      });

      const driveRes = await subirFormatoADrive({
        folio,
        empleadoId: idLimpio,
        empleadoNombre: nomLimpio,
        codigo: itemsValidos[0]?.cod || "ITEM",
        htmlContent: htmlGenerado,
        firmaBase64: firmaPrincipal,
        fotoBase64: itemsValidos[0]?.fotoBase64 || null,
      });

      await enviarEvidenciasTelegram(folio, nomLimpio, itemsValidos, htmlGenerado);

      const guardado = await guardarResponsivaCompleta({
        folio,
        empleadoId: idLimpio,
        empleadoNombre: nomLimpio,
        area: areaLimpia,
        linea: lineaLimpia,
        fechaRegistro: fechaTexto,
        items: itemsValidos,
        firmaBase64: firmaPrincipal,
        driveUrl: driveRes.driveUrl,
        driveFileId: driveRes.driveFileId,
        userId: usuario.uid,
        creadoPor: usuario.email || null,
      });

      if (guardado.drive_url) {
        setUltimoDriveUrl(guardado.drive_url);
      }

      await queryClient.invalidateQueries({ queryKey: ["responsiva_registros"] });
      await refrescarFolio();
      toast.success(`Responsiva ${guardado.folio} guardada correctamente`);

      setEmpId("");
      setEmpNombre("");
      setArea("");
      setLinea("");
      setItems([crearMaterialVacio()]);
      mainPadRef.current.clear();
    } catch (err) {
      toast.error((err as Error).message || "Error al guardar la responsiva");
    } finally {
      setGuardando(false);
    }
  };

  const registrosFiltrados = registrosGuardados.filter((r) => {
    const q = filtroHistorial.trim().toLowerCase();
    if (!q) return true;
    return (
      String(r.folio || "").toLowerCase().includes(q) ||
      String(r.empleado_nombre || "").toLowerCase().includes(q) ||
      String(r.empleado_id || "").toLowerCase().includes(q) ||
      String(r.area || "").toLowerCase().includes(q) ||
      String(r.codigo || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-sm">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Carta Responsiva</h1>
            <p className="text-xs text-slate-500">
              Asignación y resguardo de herramienta / equipo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {cargandoContexto && (
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          )}
          <span className="text-xs font-mono font-semibold px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
            Folio: {folioSugerido}
          </span>
        </div>
      </div>

      <div className="flex gap-1 bg-slate-200/80 p-1 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab("nueva")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === "nueva"
              ? "bg-white text-blue-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Plus className="w-4 h-4" />
          Nueva Responsiva
        </button>
        <button
          type="button"
          onClick={() => setTab("guardadas")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === "guardadas"
              ? "bg-white text-blue-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Database className="w-4 h-4" />
          Guardadas ({registrosGuardados.length})
        </button>
      </div>

      {ultimoDriveUrl && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between text-sm">
          <span className="text-emerald-900 font-medium">
            Formato enviado a Google Drive y guardado en Supabase.
          </span>
          <a
            href={ultimoDriveUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
          >
            Abrir en Drive
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      )}

      {tab === "nueva" && (
        <form onSubmit={(e) => void guardarResponsiva(e)} className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <UserCheck className="w-4 h-4 text-blue-600" />
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Responsable Principal
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  No. Empleado *
                </label>
                <input
                  value={empId}
                  onChange={(e) => {
                    const v = e.target.value.toUpperCase();
                    setEmpId(v);
                    autocompletarEmpleado(v, setEmpNombre);
                  }}
                  onBlur={() => {
                    const norm = normalizeEmpId(empId);
                    if (norm) {
                      setEmpId(norm);
                      autocompletarEmpleado(norm, setEmpNombre);
                    }
                  }}
                  placeholder="BUSCAR ID..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre *
                </label>
                <input
                  value={empNombre}
                  onChange={(e) => setEmpNombre(e.target.value.toUpperCase())}
                  placeholder="NOMBRE DEL EMPLEADO"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Área *
                </label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                >
                  <option value="">Área...</option>
                  {areas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Línea
                </label>
                <select
                  value={linea}
                  onChange={(e) => setLinea(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                >
                  <option value="">Línea...</option>
                  {lineas.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-600" />
                <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Materiales ({items.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, crearMaterialVacio()])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar
              </button>
            </div>

            <div className="space-y-4">
              {items.map((it, idx) => {
                const sugs = sugerenciasFila?.idx === idx ? sugerenciasFila.lista : [];
                return (
                  <div
                    key={idx}
                    className="border border-slate-200 border-l-4 border-l-blue-600 rounded-xl p-4 bg-slate-50/40 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Cant. *
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={it.cant}
                          onChange={(e) =>
                            actualizarItem(idx, {
                              cant: Math.max(1, Number.parseInt(e.target.value || "1", 10)),
                            })
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>

                      <div className="sm:col-span-4 relative">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Código *
                        </label>
                        <input
                          value={it.cod}
                          onChange={(e) => handleCambioCodigo(idx, e.target.value)}
                          onBlur={() => {
                            window.setTimeout(() => {
                              setSugerenciasFila((prev) =>
                                prev?.idx === idx ? null : prev
                              );
                            }, 150);
                          }}
                          placeholder="BUSCAR CÓDIGO O DESC..."
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase font-mono"
                        />
                      </div>

                      <div className="sm:col-span-6 relative">
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-semibold text-slate-600">
                            Descripción *
                          </label>
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-slate-400 hover:text-red-600"
                              title="Quitar material"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <input
                          value={it.desc}
                          onChange={(e) => handleCambioDescripcion(idx, e.target.value)}
                          placeholder="DESCRIPCIÓN DEL MATERIAL O HERRAMIENTA"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                        />

                        {sugs.length > 0 && (
                          <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                            {sugs.map((s) => (
                              <button
                                key={s.code}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => seleccionarSugerencia(idx, s)}
                                className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 flex items-center gap-2 border-b border-slate-50 last:border-0"
                              >
                                <span className="font-mono font-bold text-blue-700">
                                  {s.code}
                                </span>
                                <span className="text-slate-700 truncate">
                                  {s.description}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-12">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Observaciones
                        </label>
                        <input
                          value={it.obs}
                          onChange={(e) =>
                            actualizarItem(idx, { obs: e.target.value.toUpperCase() })
                          }
                          placeholder="Serie, condición o nota..."
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                        />
                      </div>

                      <div className="sm:col-span-6 space-y-1.5">
                        <div className="text-xs font-semibold text-slate-600">
                          Foto Evidencia
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                            <Camera className="w-3.5 h-3.5" />
                            Cámara
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="hidden"
                              onChange={(e) =>
                                void handleSeleccionarFoto(idx, e.target.files?.[0])
                              }
                            />
                          </label>

                          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer">
                            <ImageIcon className="w-3.5 h-3.5" />
                            Galería
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                void handleSeleccionarFoto(idx, e.target.files?.[0])
                              }
                            />
                          </label>

                          {it.fotoNombre && (
                            <span className="text-xs text-emerald-700 font-medium truncate max-w-[160px]">
                              {it.fotoNombre}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="sm:col-span-6 space-y-1.5">
                        <div className="text-xs font-semibold text-slate-600">
                          Co-Responsables
                        </div>
                        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-100 border border-slate-200">
                          <span className="text-xs text-slate-600 flex items-center gap-1.5 truncate">
                            <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            {it.responsables.length === 0
                              ? "Ninguno"
                              : it.responsables.map((r) => r.nombre).join(", ")}
                          </span>
                          <button
                            type="button"
                            onClick={() => abrirDrawerCoResponsable(idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 shrink-0"
                          >
                            + Añadir
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border-2 border-amber-400 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PenTool className="w-4 h-4 text-amber-600" />
                <h2 className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                  Firma del Responsable *
                </h2>
              </div>
              <button
                type="button"
                onClick={() => mainPadRef.current?.clear()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpiar
              </button>
            </div>

            <div className="border-2 border-dashed border-slate-300 rounded-xl bg-white overflow-hidden">
              <canvas
                ref={mainCanvasRef}
                className="w-full h-44 touch-none select-none block cursor-crosshair"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={guardando}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition"
              >
                {guardando ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Guardar Responsiva
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {tab === "guardadas" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={filtroHistorial}
                onChange={(e) => setFiltroHistorial(e.target.value)}
                placeholder="Buscar folio, empleado o código..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="button"
              onClick={() => void refetchRegistros()}
              disabled={cargandoRegistros}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw
                className={`w-3.5 h-3.5 ${cargandoRegistros ? "animate-spin" : ""}`}
              />
              Actualizar
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">Folio</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Empleado</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Área</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Material</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {registrosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      {cargandoRegistros
                        ? "Cargando registros..."
                        : "Sin responsivas guardadas en Supabase"}
                    </td>
                  </tr>
                ) : (
                  registrosFiltrados.map((reg: RegistroResponsivaDb) => (
                    <tr key={reg.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono font-bold text-blue-700 whitespace-nowrap">
                        {reg.folio}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">
                          {reg.empleado_nombre}
                        </div>
                        <div className="text-xs text-slate-400">{reg.empleado_id}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {reg.area || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 max-w-xs truncate">
                        <span className="font-mono text-xs font-semibold">
                          {reg.codigo || "—"}
                        </span>
                        {reg.descripcion ? ` — ${reg.descripcion}` : ""}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void imprimirRegistroDesdeSupabase(reg)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold border border-blue-200"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Imprimir
                          </button>
                          {reg.drive_url && (
                            <a
                              href={reg.drive_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:underline"
                            >
                              Drive
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Drawer.Root
        open={drawerOpen}
        onOpenChange={(open) => (!open ? cerrarDrawerCoResponsable() : setDrawerOpen(true))}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/40 z-40" />
          <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-2xl p-5 max-w-lg mx-auto space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                Agregar Co-Responsable
              </h3>
              <button
                type="button"
                onClick={cerrarDrawerCoResponsable}
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  No. Empleado *
                </label>
                <input
                  value={coEmpId}
                  onChange={(e) => {
                    const v = e.target.value.toUpperCase();
                    setCoEmpId(v);
                    autocompletarEmpleado(v, setCoEmpNombre);
                  }}
                  placeholder="ID..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre *
                </label>
                <input
                  value={coEmpNombre}
                  onChange={(e) => setCoEmpNombre(e.target.value.toUpperCase())}
                  placeholder="NOMBRE CO-RESPONSABLE"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">
                  Firma del Co-Responsable *
                </span>
                <button
                  type="button"
                  onClick={() => coPadRef.current?.clear()}
                  className="text-slate-500 hover:text-slate-800 font-semibold"
                >
                  Limpiar
                </button>
              </div>
              <div className="border-2 border-dashed border-slate-300 rounded-xl bg-white overflow-hidden">
                <canvas
                  ref={coCanvasRef}
                  className="w-full h-36 touch-none select-none block cursor-crosshair"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={cerrarDrawerCoResponsable}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarCoResponsable}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                Guardar Co-Responsable
              </button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}