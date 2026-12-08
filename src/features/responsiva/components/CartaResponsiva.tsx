import { Fragment, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import SignaturePad from "signature_pad";
import { toast } from "sonner";
import { Drawer } from "vaul";
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Database,
  Download,
  FileText,
  History,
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
  UserPlus,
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
  CoResponsableDb,
  CoResponsableItem,
  MaterialFormItem,
  RegistroResponsivaDb,
} from "../utils/typesResp";
import {
  agregarCoResponsableRpc,
  buscarCodigos,
  cargarContextoPersonal,
  construirHtmlResponsiva,
  eliminarCoResponsableRpc,
  enviarEvidenciasTelegram,
  guardarResponsivaCompleta,
  imprimirCartaCompletaDesdeSupabase,
  listarAuditoriaPorFolio,
  listarCoResponsablesPorFolio,
  listarRegistrosPorFolio,
  listarResponsivasPaginado,
  listarTodasResponsivasParaExcel,
  obtenerSiguienteFolio,
  subirFormatoADrive,
  type SugerenciaCodigo,
} from "../services/responsivaSupabaseService";

const PAGE_SIZE = 15;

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
  const [exportandoExcel, setExportandoExcel] = useState(false);

  const [paginaActual, setPaginaActual] = useState(1);
  const [filtroHistorial, setFiltroHistorial] = useState("");
  const [filtroDebounced, setFiltroDebounced] = useState("");

  const [filaSeleccionadaId, setFilaSeleccionadaId] = useState<number | null>(null);
  const [coRespGuardados, setCoRespGuardados] = useState<CoResponsableDb[]>([]);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [grupoFolioSeleccionado, setGrupoFolioSeleccionado] = useState<RegistroResponsivaDb[]>([]);

  const [sugerenciasFila, setSugerenciasFila] = useState<{
    idx: number;
    lista: SugerenciaCodigo[];
  } | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerModo, setDrawerModo] = useState<"borrador" | "guardado">("borrador");
  const [coTargetIdx, setCoTargetIdx] = useState<number | null>(null);
  const [coTargetRegistro, setCoTargetRegistro] = useState<RegistroResponsivaDb | null>(null);
  const [coEmpId, setCoEmpId] = useState("");
  const [coEmpNombre, setCoEmpNombre] = useState("");
  const [guardandoCo, setGuardandoCo] = useState(false);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mainPadRef = useRef<SignaturePad | null>(null);
  const coCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coPadRef = useRef<SignaturePad | null>(null);
  const debounceTimersRef = useRef<Record<number, number>>({});

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPaginaActual(1);
      setFiltroDebounced(filtroHistorial);
    }, 220);
    return () => window.clearTimeout(t);
  }, [filtroHistorial]);

  const { data: contexto, isLoading: cargandoContexto } = useQuery({
    queryKey: ["responsiva_contexto"],
    queryFn: cargarContextoPersonal,
    staleTime: 1000 * 60 * 5,
  });

  const {
    data: paginaData,
    isFetching: cargandoRegistros,
    refetch: refetchRegistros,
  } = useQuery({
    queryKey: ["responsiva_registros_paginado", paginaActual, filtroDebounced],
    queryFn: () =>
      listarResponsivasPaginado({
        page: paginaActual,
        pageSize: PAGE_SIZE,
        filtro: filtroDebounced,
      }),
    staleTime: 1000 * 20,
  });

  const registrosPagina = paginaData?.filas ?? [];
  const totalRegistros = paginaData?.total ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / PAGE_SIZE));

  const foliosPagina = Array.from(
    new Set(
      registrosPagina
        .map((r) => String(r.folio || "").trim().toUpperCase())
        .filter(Boolean)
    )
  );

  const { data: coRespPagina = [] } = useQuery({
    queryKey: ["responsiva_coresp_pagina", foliosPagina.join(",")],
    queryFn: async () => {
      if (foliosPagina.length === 0) return [];
      const listas = await Promise.all(foliosPagina.map((f) => listarCoResponsablesPorFolio(f)));
      return listas.flat();
    },
    enabled: tab === "guardadas" && foliosPagina.length > 0,
    staleTime: 1000 * 20,
  });

  const filaActiva = registrosPagina.find((r) => r.id === filaSeleccionadaId) || null;

  const { data: auditoriaFolio = [] } = useQuery({
    queryKey: ["responsiva_auditoria", filaActiva?.folio],
    queryFn: () => listarAuditoriaPorFolio(filaActiva?.folio || ""),
    enabled: Boolean(filaActiva?.folio),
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



  const escaparCeldaHtml = (val: unknown): string =>
    String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const descargarExcelListadoCompleto = async () => {
    setExportandoExcel(true);
    try {
      const filas = await listarTodasResponsivasParaExcel(filtroDebounced);
      if (filas.length === 0) {
        toast.info("No hay registros para exportar");
        return;
      }
      const conteoPorFolio = new Map<string, number>();
      for (const f of filas) {
        const key = String(f.folio || "").trim().toUpperCase();
        conteoPorFolio.set(key, (conteoPorFolio.get(key) || 0) + 1);
      }
      const vistoOrden = new Map<string, number>();
      const cuerpoFilas = filas
        .map((reg: RegistroResponsivaDb) => {
          const key = String(reg.folio || "").trim().toUpperCase();
          const totalFolio = conteoPorFolio.get(key) || 1;
          const idxActual = (vistoOrden.get(key) || 0) + 1;
          vistoOrden.set(key, idxActual);
          const etiqueta = totalFolio > 1 ? `${reg.folio} Item ${idxActual}` : reg.folio;
          return `<tr><td>${escaparCeldaHtml(reg.folio)}</td><td>${escaparCeldaHtml(etiqueta)}</td><td>${escaparCeldaHtml(formatearFechaHora(reg))}</td><td>${escaparCeldaHtml(reg.empleado_id)}</td><td>${escaparCeldaHtml(reg.empleado_nombre)}</td><td>${escaparCeldaHtml(reg.area || "")}</td><td>${escaparCeldaHtml(reg.linea || "")}</td><td>${escaparCeldaHtml(reg.cantidad ?? 1)}</td><td>${escaparCeldaHtml(reg.codigo || "")}</td><td>${escaparCeldaHtml(reg.descripcion || "")}</td><td>${escaparCeldaHtml(reg.observaciones || "")}</td><td>${escaparCeldaHtml(reg.drive_url || "")}</td></tr>`;
        })
        .join("");
      const tablaExcel = `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body><table border="1"><thead><tr><th>Folio</th><th>Folio / Item</th><th>Fecha y Hora</th><th>No. Empleado</th><th>Empleado</th><th>Área</th><th>Línea</th><th>Cantidad</th><th>Código</th><th>Descripción</th><th>Observaciones</th><th>Drive URL</th></tr></thead><tbody>${cuerpoFilas}</tbody></table></body></html>`;
      const blob = new Blob(["\uFEFF", tablaExcel], { type: "application/vnd.ms-excel;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const fechaSlug = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `Responsivas_Listado_Completo_${fechaSlug}.xls`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Excel descargado (${filas.length} filas)`);
    } catch (err) {
      toast.error((err as Error).message || "No se pudo exportar a Excel");
    } finally {
      setExportandoExcel(false);
    }
  };

  const formatearFechaHora = (reg: RegistroResponsivaDb): string => {
    const raw = String(reg.fecha_registro || "").trim();
    if (raw) return raw;
    if (!reg.creado_en) return "—";
    const d = new Date(reg.creado_en);
    if (Number.isNaN(d.getTime())) return String(reg.creado_en);
    return d.toLocaleString("es-MX");
  };

  const cargarDetalleFila = async (reg: RegistroResponsivaDb) => {
    setCargandoDetalle(true);
    try {
      const [listaCo, grupoFolio] = await Promise.all([
        listarCoResponsablesPorFolio(reg.folio),
        listarRegistrosPorFolio(reg.folio),
      ]);
      setGrupoFolioSeleccionado(grupoFolio);
      const codReg = String(reg.codigo || "").trim().toUpperCase();
      const filtrados = listaCo.filter(
        (c) =>
          !codReg ||
          !String(c.codigo || "").trim() ||
          String(c.codigo || "").trim().toUpperCase() === codReg
      );
      setCoRespGuardados(filtrados.length > 0 ? filtrados : listaCo);
    } finally {
      setCargandoDetalle(false);
    }
  };

  const handleSeleccionarFila = async (reg: RegistroResponsivaDb) => {
    if (filaSeleccionadaId === reg.id) {
      setFilaSeleccionadaId(null);
      setCoRespGuardados([]);
      setGrupoFolioSeleccionado([]);
      return;
    }
    setFilaSeleccionadaId(reg.id);
    await cargarDetalleFila(reg);
  };

  const contarCoResponsablesLinea = (reg: RegistroResponsivaDb): number => {
    const folioUp = String(reg.folio || "").trim().toUpperCase();
    const codUp = String(reg.codigo || "").trim().toUpperCase();

    const desdeTabla = coRespPagina.filter((c) => {
      const mismoFolio = String(c.folio || "").trim().toUpperCase() === folioUp;
      const mismoCod =
        !String(c.codigo || "").trim() ||
        String(c.codigo || "").trim().toUpperCase() === codUp;
      return mismoFolio && mismoCod;
    });

    const desdeJson = Array.isArray(reg.materiales)
      ? reg.materiales.reduce((acc, m) => {
          const mCod = String(m.cod || "").trim().toUpperCase();
          if (!codUp || mCod === codUp) {
            return acc + (Array.isArray(m.responsables) ? m.responsables.length : 0);
          }
          return acc;
        }, 0)
      : 0;

    return Math.max(desdeTabla.length, desdeJson);
  };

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

  const abrirDrawerBorrador = (idx: number) => {
    setDrawerModo("borrador");
    setCoTargetIdx(idx);
    setCoTargetRegistro(null);
    setCoEmpId("");
    setCoEmpNombre("");
    setDrawerOpen(true);
  };

  const abrirDrawerGuardado = (reg: RegistroResponsivaDb) => {
    setDrawerModo("guardado");
    setCoTargetIdx(null);
    setCoTargetRegistro(reg);
    setCoEmpId("");
    setCoEmpNombre("");
    setDrawerOpen(true);
  };

  const cerrarDrawerCoResponsable = () => {
    setDrawerOpen(false);
    coPadRef.current?.clear();
  };

  const quitarCoResponsableBorrador = (itemIdx: number, coIdx: number) => {
    const quitado = items[itemIdx]?.responsables?.[coIdx];
    setItems((prev) =>
      prev.map((it, i) =>
        i === itemIdx
          ? { ...it, responsables: it.responsables.filter((_, j) => j !== coIdx) }
          : it
      )
    );
    if (quitado) {
      toast.info(`Co-responsable ${quitado.nombre} (${quitado.id}) quitado`);
    }
  };

  const confirmarCoResponsable = async () => {
    if (!usuario) {
      toast.error("Debes iniciar sesión");
      return;
    }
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

    if (drawerModo === "borrador") {
      if (coTargetIdx === null) return;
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
      return;
    }

    if (!coTargetRegistro) return;
    setGuardandoCo(true);
    try {
      await agregarCoResponsableRpc({
        folio: coTargetRegistro.folio,
        codigo: coTargetRegistro.codigo || "",
        descripcionItem: coTargetRegistro.descripcion || "",
        empleadoId: idLimpio,
        empleadoNombre: nomLimpio,
        firmaBase64: firmaCo,
        momentoFirma: "Firma Posterior",
        fechaTexto: new Date().toLocaleString("es-MX"),
        actorUserId: usuario.uid,
        actorEmail: usuario.email || null,
      });

      toast.success(`Co-responsable ${nomLimpio} registrado en ${coTargetRegistro.folio}`);
      await queryClient.invalidateQueries({ queryKey: ["responsiva_coresp_pagina"] });
      await queryClient.invalidateQueries({ queryKey: ["responsiva_auditoria", coTargetRegistro.folio] });
      if (filaSeleccionadaId === coTargetRegistro.id) {
        await cargarDetalleFila(coTargetRegistro);
      }
      cerrarDrawerCoResponsable();
    } catch (err) {
      toast.error((err as Error).message || "Error al guardar co-responsable");
    } finally {
      setGuardandoCo(false);
    }
  };

  const handleEliminarCoResponsable = async (
    coRow: CoResponsableDb,
    reg: RegistroResponsivaDb
  ) => {
    if (!usuario) {
      toast.error("Debes iniciar sesión");
      return;
    }
    try {
      await eliminarCoResponsableRpc({
        coResponsableId: coRow.id,
        motivo: `Eliminado desde interfaz (${coRow.empleado_id} - ${coRow.empleado_nombre})`,
        actorUserId: usuario.uid,
        actorEmail: usuario.email || null,
      });
      toast.success(`Co-responsable ${coRow.empleado_nombre} eliminado y auditado`);
      await queryClient.invalidateQueries({ queryKey: ["responsiva_coresp_pagina"] });
      await queryClient.invalidateQueries({ queryKey: ["responsiva_auditoria", reg.folio] });
      await cargarDetalleFila(reg);
    } catch (err) {
      toast.error((err as Error).message || "No se pudo eliminar el co-responsable");
    }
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

    const itemsActivos = items.filter(
      (it) => it.cod.trim() !== "" || it.desc.trim() !== "" || Boolean(it.fotoBase64)
    );
    if (itemsActivos.length === 0) {
      toast.error("Agrega al menos un material con código, descripción y foto evidencia");
      return;
    }

    const itemIncompleto = itemsActivos.find(
      (it) => it.cod.trim() === "" || it.desc.trim() === ""
    );
    if (itemIncompleto) {
      toast.error("Cada material debe tener código y descripción");
      return;
    }

    const sinFotoIdx = itemsActivos.findIndex((it) => !it.fotoBase64);
    if (sinFotoIdx !== -1) {
      toast.error(`La foto / evidencia es obligatoria en el material #${sinFotoIdx + 1}`);
      return;
    }

    const itemsValidos = itemsActivos;

    if (!mainPadRef.current || mainPadRef.current.isEmpty()) {
      toast.error("La firma del responsable principal es obligatoria");
      return;
    }

    setGuardando(true);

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

      const telRes = await enviarEvidenciasTelegram(folio, nomLimpio, itemsValidos, htmlGenerado);
      if (telRes.fotosPendientes > 0) {
        toast.warning(`Telegram limitó ${telRes.fotosPendientes} foto(s); el resumen y formato quedan registrados en Supabase y Drive`);
      }

      const guardados = await guardarResponsivaCompleta({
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

      await queryClient.invalidateQueries({ queryKey: ["responsiva_registros_paginado"] });
      await queryClient.invalidateQueries({ queryKey: ["responsiva_coresp_pagina"] });
      await refrescarFolio();
      toast.success(`Responsiva ${guardados[0]?.folio || folio} guardada (${guardados.length} filas)`);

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

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-sm">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Carta Responsiva</h1>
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
          Guardadas ({totalRegistros})
        </button>
      </div>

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
                          Foto Evidencia *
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
                        <div className="flex items-start justify-between gap-2 px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 min-h-[42px]">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            {it.responsables.length === 0 ? (
                              <span className="text-xs text-slate-600">Ninguno</span>
                            ) : (
                              it.responsables.map((r, rIdx) => (
                                <span
                                  key={`${r.id}-${rIdx}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-300 text-[11px] font-semibold text-slate-800"
                                >
                                  <span className="truncate max-w-[170px]">
                                    {r.nombre} ({r.id})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => quitarCoResponsableBorrador(idx, rIdx)}
                                    className="text-slate-400 hover:text-red-600 rounded p-0.5 transition"
                                    title={`Quitar a ${r.nombre} (${r.id})`}
                                    aria-label={`Quitar co-responsable ${r.nombre}`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => abrirDrawerBorrador(idx)}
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
            <div className="relative flex-1 sm:max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={filtroHistorial}
                onChange={(e) => setFiltroHistorial(e.target.value)}
                placeholder="Buscar por nombre de empleado, folio o código..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void descargarExcelListadoCompleto()}
                disabled={exportandoExcel || cargandoRegistros}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition"
              >
                <Download className={`w-3.5 h-3.5 ${exportandoExcel ? "animate-bounce" : ""}`} />
                {exportandoExcel ? "Exportando..." : "Descargar Excel"}
              </button>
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
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">Folio / Item</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Fecha y Hora</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Empleado</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Área</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Material</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Co-Responsables</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {registrosPagina.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      {cargandoRegistros
                        ? "Cargando página..."
                        : "Sin responsivas guardadas en Supabase"}
                    </td>
                  </tr>
                ) : (
                  registrosPagina.map((reg: RegistroResponsivaDb) => {
                    const numCo = contarCoResponsablesLinea(reg);
                    const isSelected = filaSeleccionadaId === reg.id;
                    const mismosEnPagina = registrosPagina.filter(
                      (x) =>
                        String(x.folio || "").trim().toUpperCase() ===
                        String(reg.folio || "").trim().toUpperCase()
                    );
                    const posEnPagina = mismosEnPagina.findIndex((x) => x.id === reg.id);
                    const etiquetaFolioItem =
                      mismosEnPagina.length > 1 && posEnPagina >= 0
                        ? `${reg.folio} Item ${posEnPagina + 1}`
                        : reg.folio;

                    return (
                      <Fragment key={reg.id}>
                        <tr
                          onClick={() => void handleSeleccionarFila(reg)}
                          className={`cursor-pointer transition ${
                            isSelected ? "bg-blue-50/70" : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-3 py-2.5 font-mono font-bold text-blue-700 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {isSelected ? (
                                <ChevronUp className="w-3.5 h-3.5 text-blue-600" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              {etiquetaFolioItem}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                            {formatearFechaHora(reg)}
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
                            {numCo > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                                <Users className="w-3 h-3" />
                                {numCo} {numCo === 1 ? "Co-Resp." : "Co-Resp."}
                              </span>
                            ) : (
                              <span className="text-slate-300 select-none"> </span>
                            )}
                          </td>
                          <td
                            className="px-3 py-2.5 whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void imprimirCartaCompletaDesdeSupabase(reg, [], false)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                                title="Imprimir carta completa con todos los ítems de este folio"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Carta
                              </button>
                              <button
                                type="button"
                                onClick={() => abrirDrawerGuardado(reg)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold border border-emerald-200"
                                title="Añadir co-responsable"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                + Co-Resp.
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isSelected && (
                          <tr className="bg-slate-50/90">
                            <td colSpan={7} className="px-4 py-3.5 border-t border-blue-100">
                              <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                    Co-Responsables de {reg.folio} · {reg.codigo || "GENERAL"}{" "}
                                    {grupoFolioSeleccionado.length > 1
                                      ? `(${grupoFolioSeleccionado.length} ítems en folio)`
                                      : ""}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => abrirDrawerGuardado(reg)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                                  >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    Añadir Co-Responsable
                                  </button>
                                </div>

                                {cargandoDetalle ? (
                                  <div className="text-xs text-slate-500">
                                    Consultando co-responsables...
                                  </div>
                                ) : coRespGuardados.length === 0 ? (
                                  <div className="text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3 py-2">
                                    Esta línea no tiene co-responsables asignados.
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                    {coRespGuardados.map((co) => (
                                      <div
                                        key={co.id}
                                        className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-3 py-2"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-slate-800 truncate">
                                            {co.empleado_nombre} ({co.empleado_id})
                                          </div>
                                          <div className="text-[11px] text-slate-500">
                                            {co.codigo || "GENERAL"} · {co.fecha_texto || ""}
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                          {(co.firma_base64 || co.firma_url) && (
                                            <img
                                              src={co.firma_base64 || co.firma_url}
                                              alt="Firma co-responsable"
                                              className="h-8 w-16 object-contain border border-slate-100 rounded bg-white"
                                            />
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => void handleEliminarCoResponsable(co, reg)}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold border border-red-200"
                                            title="Eliminar co-responsable (queda en auditoría)"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            Eliminar
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {auditoriaFolio.length > 0 && (
                                  <div className="pt-2 border-t border-slate-200 space-y-1.5">
                                    <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 uppercase">
                                      <History className="w-3.5 h-3.5" />
                                      Auditoría del Folio ({auditoriaFolio.length})
                                    </div>
                                    <div className="max-h-28 overflow-y-auto space-y-1">
                                      {auditoriaFolio.map((aud) => (
                                        <div
                                          key={aud.id}
                                          className="text-[11px] text-slate-600 bg-white border border-slate-100 rounded px-2.5 py-1 flex flex-wrap items-center justify-between gap-2"
                                        >
                                          <span>
                                            <strong className="text-slate-800">{aud.accion}</strong>:{" "}
                                            {aud.empleado_nombre || aud.empleado_id} — {aud.detalle}
                                          </span>
                                          <span className="text-slate-400">
                                            {aud.actor_email || aud.actor_user_id}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-600">
            <div>
              Página <strong className="text-slate-900">{paginaActual}</strong> de{" "}
              <strong className="text-slate-900">{totalPaginas}</strong> ({totalRegistros} registros)
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={paginaActual <= 1 || cargandoRegistros}
                onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>
              <button
                type="button"
                disabled={paginaActual >= totalPaginas || cargandoRegistros}
                onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold"
              >
                Siguiente
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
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
                Agregar Co-Responsable{" "}
                {drawerModo === "guardado" && coTargetRegistro
                  ? `(${coTargetRegistro.folio})`
                  : ""}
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
                disabled={guardandoCo}
                onClick={() => void confirmarCoResponsable()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold"
              >
                {guardandoCo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Guardar Co-Responsable
              </button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}