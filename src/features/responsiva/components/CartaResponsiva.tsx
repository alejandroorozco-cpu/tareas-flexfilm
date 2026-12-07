import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useFieldArray, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Drawer } from "vaul";
import SignaturePad from "signature_pad";
import { toast } from "sonner";
import {
  Plus,
  Search,
  UserCheck,
  Wrench,
  Camera,
  Image as ImageIcon,
  Users,
  PenTool,
  Send,
  Trash2,
  X,
  FileText,
  ExternalLink,
  RotateCcw,
  Loader2,
  CheckCircle2,
  Database,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import {
  fileToBase64,
  initSignaturePad,
  normalizeEmpId,
  resizeSignaturePad,
} from "../utils/respUtils";
import type { CoResponsable, ModalMode } from "../utils/typesResp";
import {
  buscarSugerenciasCodigo,
  cargarContextoPersonalDesdeVales,
  construirHojaDesdePlantilla,
  consultarCodigoYStock,
  consultarResponsivasGuardadas,
  consultarResponsivasPorFolio,
  subirFotoEvidenciaStorage,
  enviarFotosTelegram,
  guardarCoResponsableEnSupabase,
  guardarResponsivaLocal,
  obtenerSiguienteFolioReal,
  subirFirmaResponsivaStorage,
  crearThumbnailFirma,
  subirHojaADrive,
  type SugerenciaCodigoResponsiva,
  type RegistroResponsivaDb,
  type UsuarioCatalogo,
} from "../services/responsivaSupabaseService";
import { TablaResponsivasSupabase } from "./TablaResponsivasSupabase";

const coRespSchema = z.object({
  id: z.string(),
  nombre: z.string(),
  firmaBase64: z.string().optional(),
});

const itemSchema = z.object({
  cant: z.preprocess((val) => Number(val), z.number().min(1, "Mínimo 1")),
  cod: z.string().min(1, "Código requerido"),
  desc: z.string().min(1, "Descripción requerida"),
  descLocked: z.boolean().optional(),
  obs: z.string().optional().default(""),
  fotoNombre: z.string().nullable().optional(),
  fotoB64: z.string().nullable().optional(),
  responsables: z.array(coRespSchema).default([]),
});

const responsivaSchema = z.object({
  empId: z.string().min(1, "Número de empleado requerido"),
  empNombre: z.string().min(1, "Nombre de empleado requerido"),
  area: z.string().min(1, "Área requerida"),
  linea: z.string().min(1, "Línea requerida"),
  items: z.array(itemSchema).min(1, "Agrega al menos un material"),
});

type ResponsivaFormInput = z.input<typeof responsivaSchema>;
type ResponsivaFormValues = z.output<typeof responsivaSchema>;

function itemVacio(): ResponsivaFormInput["items"][number] {
  return {
    cant: 1,
    cod: "",
    desc: "",
    descLocked: false,
    obs: "",
    fotoNombre: null,
    fotoB64: null,
    responsables: [] as CoResponsable[],
  };
}

export function CartaResponsiva() {
  const queryClient = useQueryClient();
  const usuarioActivo = useAuthStore((s) => s.usuario);

  const [tab, setTab] = useState<"nueva" | "buscar" | "guardadas">("nueva");
  const [itemCodFocus, setItemCodFocus] = useState<number | null>(null);
  const [sugerenciasCodigoFila, setSugerenciasCodigoFila] = useState<{
    fila: number;
    items: SugerenciaCodigoResponsiva[];
  } | null>(null);
  const [historialPdfs, setHistorialPdfs] = useState<
    Array<{ id: string; url?: string; titular: string }>
  >([]);

  const [folioInput, setFolioInput] = useState("");
  const [folioConsultado, setFolioConsultado] = useState("");
  const [folioSugerido, setFolioSugerido] = useState<string>("CR...");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("new");
  const [modalTargetIdx, setModalTargetIdx] = useState<number | null>(null);
  const [modalEmpId, setModalEmpId] = useState("");
  const [modalEmpNombre, setModalEmpNombre] = useState("");
  const [guardandoCoResp, setGuardandoCoResp] = useState(false);
  const [idxBuscar, setIdxBuscar] = useState(0);
  const [resultadoServidor, setResultadoServidor] = useState<RegistroResponsivaDb[]>([]);
  const [buscandoServidor, setBuscandoServidor] = useState(false);

  const codigoDebounceRef = useRef<Record<number, number>>({});
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const padMainRef = useRef<SignaturePad | null>(null);
  const modalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const padModalRef = useRef<SignaturePad | null>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    getValues,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ResponsivaFormInput, unknown, ResponsivaFormValues>({
    resolver: zodResolver(responsivaSchema) as Resolver<
      ResponsivaFormInput,
      unknown,
      ResponsivaFormValues
    >,
    defaultValues: {
      empId: "",
      empNombre: "",
      area: "",
      linea: "",
      items: [itemVacio()],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const empIdVal = watch("empId");
  const itemsWatch = watch("items");

  const { data: contextoPersonal, isLoading: cargandoCatalogos } = useQuery({
    queryKey: ["responsiva_contexto_vales_bitacora"],
    queryFn: cargarContextoPersonalDesdeVales,
    staleTime: 1000 * 60 * 5,
  });

  const empleadosCatalogo: UsuarioCatalogo[] = contextoPersonal?.empleados ?? [];
  const areasBitacora: string[] = contextoPersonal?.areas ?? [];
  const lineasBitacora: string[] = contextoPersonal?.lineas ?? [];

  const {
    data: registrosGuardados = [],
    isFetching: cargandoGuardados,
    refetch: recargarGuardados,
  } = useQuery({
    queryKey: ["responsiva_registros_supabase"],
    staleTime: 1000 * 30,
    queryFn: () => consultarResponsivasGuardadas(500),
  });

  useEffect(() => {
    const timers = codigoDebounceRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const refrescarFolioSugerido = async () => {
    try {
      const sig = await obtenerSiguienteFolioReal();
      setFolioSugerido(sig);
    } catch {
      setFolioSugerido("CR...");
    }
  };

  const resultadosFolio =
    resultadoServidor.length > 0
      ? resultadoServidor
      : folioConsultado
        ? registrosGuardados.filter(
            (r) => r.folio.toUpperCase() === folioConsultado.toUpperCase()
          )
        : [];
  const buscandoFolio = buscandoServidor || (cargandoGuardados && Boolean(folioConsultado));

  useEffect(() => {
    if (tab !== "nueva") {
      padMainRef.current?.off();
      padMainRef.current = null;
      return;
    }
    void refrescarFolioSugerido();
    let alive = true;
    let timer: number | undefined;

    const montarPad = () => {
      if (!alive) return;
      const canvas = mainCanvasRef.current;
      if (!canvas) {
        timer = window.setTimeout(montarPad, 60);
        return;
      }
      if (!padMainRef.current) {
        padMainRef.current = initSignaturePad(canvas);
      } else {
        resizeSignaturePad(canvas, padMainRef.current);
      }
    };

    montarPad();
    const onResize = () => {
      if (mainCanvasRef.current && padMainRef.current) {
        resizeSignaturePad(mainCanvasRef.current, padMainRef.current);
      }
    };
    window.addEventListener("resize", onResize);

    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      padMainRef.current?.off();
      padMainRef.current = null;
    };
  }, [tab]);

  useEffect(() => {
    if (!drawerOpen) {
      padModalRef.current?.off();
      padModalRef.current = null;
      return;
    }
    let alive = true;
    let timer: number | undefined;

    const montarModalPad = () => {
      if (!alive) return;
      const canvas = modalCanvasRef.current;
      if (!canvas) {
        timer = window.setTimeout(montarModalPad, 60);
        return;
      }
      if (!padModalRef.current) {
        padModalRef.current = initSignaturePad(canvas);
      } else {
        resizeSignaturePad(canvas, padModalRef.current);
        padModalRef.current.clear();
      }
    };

    montarModalPad();
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
      padModalRef.current?.off();
      padModalRef.current = null;
    };
  }, [drawerOpen]);

  const resolverNombrePorId = (idRaw: string) => {
    const norm = normalizeEmpId(idRaw);
    if (!norm) return;
    const found = empleadosCatalogo.find(
      (e) => normalizeEmpId(e.id) === norm || e.id.toUpperCase() === norm
    );
    if (found?.nombre) {
      setValue("empNombre", found.nombre.toUpperCase(), { shouldValidate: true });
    }
  };

  const handleEmpIdChange = (raw: string) => {
    const upper = raw.toUpperCase();
    setValue("empId", upper);
    resolverNombrePorId(upper);
  };

  const handleEmpIdBlur = () => {
    const norm = normalizeEmpId(empIdVal);
    if (norm) {
      setValue("empId", norm);
      resolverNombrePorId(norm);
    }
  };

  const resolverCodigoEnStockYHallazgos = async (idx: number, codigoRaw: string) => {
    const limpio = codigoRaw.trim().toUpperCase();
    if (limpio.length < 2) {
      setValue(`items.${idx}.descLocked`, false);
      return;
    }

    const info = await consultarCodigoYStock(limpio);
    if (info.descripcion) {
      setValue(`items.${idx}.desc`, info.descripcion);
      setValue(`items.${idx}.descLocked`, info.fuente === "stock_almacen");
    } else if (getValues(`items.${idx}.descLocked`)) {
      setValue(`items.${idx}.descLocked`, false);
    }
  };

  const programarSugerenciasCodigo = (idx: number, termino: string) => {
    if (codigoDebounceRef.current[idx]) {
      window.clearTimeout(codigoDebounceRef.current[idx]);
    }
    codigoDebounceRef.current[idx] = window.setTimeout(() => {
      void buscarSugerenciasCodigo(termino, 12).then((items) => {
        if (items.length > 0) {
          setSugerenciasCodigoFila({ fila: idx, items });
        } else {
          setSugerenciasCodigoFila((prev) => (prev?.fila === idx ? null : prev));
        }
      });
    }, 140);
  };

  const handleCodigoChange = (idx: number, raw: string) => {
    const limpio = raw.toUpperCase();
    setValue(`items.${idx}.cod`, limpio);
    void resolverCodigoEnStockYHallazgos(idx, limpio);
    programarSugerenciasCodigo(idx, limpio);
  };

  const handleDescripcionChange = (idx: number, raw: string) => {
    const limpio = raw.toUpperCase();
    setValue(`items.${idx}.desc`, limpio);
    if (!getValues(`items.${idx}.cod`)?.trim() && limpio.trim().length >= 2) {
      programarSugerenciasCodigo(idx, limpio);
    }
  };

  const seleccionarSugerenciaCodigo = (idx: number, sug: SugerenciaCodigoResponsiva) => {
    setValue(`items.${idx}.cod`, sug.code);
    if (sug.description) {
      setValue(`items.${idx}.desc`, sug.description);
    }
    setSugerenciasCodigoFila(null);
    void resolverCodigoEnStockYHallazgos(idx, sug.code);
  };

  const handleFotoSeleccionada = async (idx: number, file: File | undefined) => {
    if (!file) return;
    const b64 = await fileToBase64(file);
    setValue(`items.${idx}.fotoNombre`, file.name);
    setValue(`items.${idx}.fotoB64`, b64);
  };

  const abrirDrawerCoResp = (mode: ModalMode, targetIdx: number | null) => {
    setModalMode(mode);
    setModalTargetIdx(targetIdx);
    setModalEmpId("");
    setModalEmpNombre("");
    setDrawerOpen(true);
  };

  const cerrarDrawer = () => {
    setDrawerOpen(false);
    padModalRef.current?.clear();
  };

  const guardarCoResp = async () => {
    if (!usuarioActivo) {
      toast.error("Debes iniciar sesión para guardar");
      return;
    }
    const id = modalEmpId.trim().toUpperCase();
    const nombre = modalEmpNombre.trim().toUpperCase();
    if (!id || !nombre) {
      toast.error("Indica el empleado y nombre del co-responsable");
      return;
    }
    if (!padModalRef.current || padModalRef.current.isEmpty()) {
      toast.error("La firma del co-responsable es obligatoria");
      return;
    }
    const firma = padModalRef.current.toDataURL();

    if (modalMode === "new") {
      if (modalTargetIdx === null) return;
      const actuales = getValues(`items.${modalTargetIdx}.responsables`) || [];
      setValue(`items.${modalTargetIdx}.responsables`, [
        ...actuales,
        { id, nombre, firmaBase64: firma },
      ]);
      toast.success("Co-responsable agregado al renglón");
      cerrarDrawer();
      return;
    }

    setGuardandoCoResp(true);
    try {
      const folioObjetivo = (folioConsultado || folioInput || "").trim().toUpperCase();
      const registroObjetivo =
        modalTargetIdx !== null && resultadosFolio[modalTargetIdx]
          ? resultadosFolio[modalTargetIdx]
          : resultadosFolio[0];
      const codigoObjetivo = registroObjetivo
        ? String(registroObjetivo.codigo || "").trim().toUpperCase()
        : "";

      if (!folioObjetivo) {
        toast.warning("Indica o consulta un folio primero para guardarlo en Supabase.");
        return;
      }

      await guardarCoResponsableEnSupabase({
        folio: folioObjetivo,
        empleadoId: id,
        empleadoNombre: nombre,
        codigo: codigoObjetivo,
        firmaBase64: firma,
        registroId: registroObjetivo?.id ?? null,
        momentoFirma: "Firma Co-Responsable",
        fechaTexto: new Date().toLocaleString("es-MX"),
        userId: usuarioActivo.uid || "sin_uid",
        creadoPor: usuarioActivo.email || null,
      });

      await queryClient.invalidateQueries({ queryKey: ["responsiva_registros_supabase"] });
      toast.success(`Co-responsable guardado en ${folioObjetivo}`);
      cerrarDrawer();
    } catch (e) {
      toast.error((e as Error).message || "No se pudo guardar el co-responsable");
    } finally {
      setGuardandoCoResp(false);
    }
  };

  const ejecutarBusquedaFolio = async () => {
    const f = folioInput.trim().toUpperCase();
    if (!f) {
      toast.error("Ingresa un folio para buscar");
      return;
    }
    setFolioConsultado(f);
    setIdxBuscar(0);
    setBuscandoServidor(true);
    try {
      const filas = await consultarResponsivasPorFolio(f);
      setResultadoServidor(filas);
    } catch (e) {
      toast.error((e as Error).message || "Error al consultar el folio");
      setResultadoServidor([]);
    } finally {
      setBuscandoServidor(false);
      void recargarGuardados();
    }
  };

  const onSubmitResponsiva = async (values: ResponsivaFormValues) => {
    if (!usuarioActivo) {
      toast.error("Debes iniciar sesión para guardar");
      return;
    }
    if (!padMainRef.current || padMainRef.current.isEmpty()) {
      toast.error("La firma del responsable es obligatoria");
      return;
    }

    const firmaBase64 = padMainRef.current.toDataURL();
    const firmaThumb = await crearThumbnailFirma(firmaBase64, 180, 90);
    const itemsFinal = values.items.map((h) => ({
      cant: h.cant,
      cod: h.cod.trim().toUpperCase(),
      desc: h.desc.trim().toUpperCase(),
      obs: (h.obs || "").trim().toUpperCase(),
      fotoBase64: h.fotoB64 || null,
      responsables: (h.responsables || []).map((r) => ({
        id: r.id.trim().toUpperCase(),
        nombre: r.nombre.trim().toUpperCase(),
        firmaBase64: r.firmaBase64,
      })),
    }));

    const fotoUrlsPorCodigo: Record<string, string | null> = {};
    for (const h of itemsFinal) {
      if (h.fotoBase64) {
        fotoUrlsPorCodigo[h.cod] = await subirFotoEvidenciaStorage(h.fotoBase64, h.cod);
      }
    }

    const tgConfigOk = Boolean(
      import.meta.env.VITE_TELEGRAM_BOT_TOKEN && import.meta.env.VITE_TELEGRAM_CHAT_ID
    );
    const driveConfigOk = Boolean(import.meta.env.VITE_DRIVE_UPLOAD_URL);

    try {
      let folioGenerado = await obtenerSiguienteFolioReal();
      let telegramEvidencias: Array<{ codigo: string; messageId?: number; enviado: boolean }> = [];
      let tgEstadoTexto = tgConfigOk ? "OK" : "Sin configurar (VITE_TELEGRAM_*)";

      try {
        telegramEvidencias = await enviarFotosTelegram(folioGenerado, itemsFinal);
        const conFoto = itemsFinal.filter((i) => Boolean(i.fotoBase64)).length;
        if (!tgConfigOk) {
          tgEstadoTexto = "Sin configurar (VITE_TELEGRAM_*)";
        } else if (conFoto === 0) {
          tgEstadoTexto = "Sin fotos adjuntas";
        } else {
          const enviadas = telegramEvidencias.filter((e) => e.enviado).length;
          tgEstadoTexto = `${enviadas}/${conFoto} enviada(s)`;
        }
      } catch {
        tgEstadoTexto = "Error al enviar";
        toast.warning("No se pudo enviar alguna foto a Telegram; se continuará con el guardado");
      }

      let driveUrl: string | null = null;
      let driveFileId: string | null = null;
      const empIdLimpio = values.empId.trim().toUpperCase();
      const empNombreLimpio = values.empNombre.trim().toUpperCase();
      const areaLimpia = values.area.trim().toUpperCase();
      const lineaLimpia = values.linea.trim().toUpperCase();
      const firmaFuente = firmaThumb || firmaBase64;
      let firmaUrlResuelta: string | null = await subirFirmaResponsivaStorage(
        firmaFuente,
        folioGenerado,
        empIdLimpio
      );
      let driveEstadoTexto = driveConfigOk ? "OK" : "Sin configurar (VITE_DRIVE_UPLOAD_URL)";

      try {
        const primerItem = itemsFinal[0];
        const fechaHoja = new Date().toLocaleDateString("es-MX");
        const itemHoja = {
          cant: primerItem.cant,
          cod: primerItem.cod,
          desc: primerItem.desc,
          obs: primerItem.obs,
        };

        const htmlSinFirma = await construirHojaDesdePlantilla({
          folio: folioGenerado,
          fechaTexto: fechaHoja,
          empleadoId: empIdLimpio,
          empleadoNombre: empNombreLimpio,
          area: areaLimpia,
          firmaBase64: null,
          item: itemHoja,
          items: itemsFinal,
        });

        const driveRes = await subirHojaADrive(folioGenerado, htmlSinFirma, {
          empleadoId: empIdLimpio,
          empleadoNombre: empNombreLimpio,
          codigo: primerItem.cod,
          fotoBase64: primerItem.fotoBase64,
          firmaBase64: firmaFuente,
        });

        driveUrl = driveRes.driveUrl;
        driveFileId = driveRes.driveFileId;
        if (!firmaUrlResuelta) {
          firmaUrlResuelta = driveRes.firmaDirectUrl || driveRes.firmaUrl || null;
        }

        if (firmaUrlResuelta) {
          const htmlConUrlFirma = await construirHojaDesdePlantilla({
            folio: folioGenerado,
            fechaTexto: fechaHoja,
            empleadoId: empIdLimpio,
            empleadoNombre: empNombreLimpio,
            area: areaLimpia,
            firmaBase64: firmaUrlResuelta,
            item: itemHoja,
            items: itemsFinal,
          });

          const subidaFinal = await subirHojaADrive(folioGenerado, htmlConUrlFirma, {
            empleadoId: empIdLimpio,
            empleadoNombre: empNombreLimpio,
            codigo: primerItem.cod,
          });
          driveUrl = subidaFinal.driveUrl || driveUrl;
          driveFileId = subidaFinal.driveFileId || driveFileId;
        }

        if (!driveConfigOk) {
          driveEstadoTexto = "Sin configurar (VITE_DRIVE_UPLOAD_URL)";
        } else if (driveUrl) {
          driveEstadoTexto = "Subida OK";
        } else {
          driveEstadoTexto = "Respuesta sin URL";
        }
      } catch (errDrive) {
        console.error("ERROR_DRIVE_GUARDADO:", errDrive);
        driveEstadoTexto = "Error al subir";
        toast.warning("Hoja no enviada a Drive; se guardará el registro en Supabase");
      }

      if (!firmaUrlResuelta && firmaBase64) {
        firmaUrlResuelta = await subirFirmaResponsivaStorage(
          firmaFuente,
          folioGenerado,
          empIdLimpio
        );
        if (!firmaUrlResuelta) {
          toast.warning("No se pudo subir la firma a Supabase Storage; revisa la consola.");
        }
      }

      const primeraFotoUrl =
        itemsFinal.map((it) => fotoUrlsPorCodigo[it.cod]).find((u) => Boolean(u)) ?? null;
      const materialesPayload = itemsFinal.map(({ fotoBase64: _f, ...resto }) => ({
        ...resto,
        fotoUrl: fotoUrlsPorCodigo[resto.cod] ?? null,
      }));
      const fechaRegistroTexto = new Date().toLocaleString("es-MX");
      const comentariosAuditoria = `TG: ${tgEstadoTexto} | Drive: ${driveEstadoTexto} | Por: ${
        usuarioActivo.email || usuarioActivo.uid || "usuario"
      }`;

      const payloadRegistro = {
        empleadoId: empIdLimpio,
        fechaRegistro: fechaRegistroTexto,
        empleadoNombre: empNombreLimpio,
        area: areaLimpia,
        linea: lineaLimpia,
        materiales: materialesPayload,
        fotoUrl: primeraFotoUrl,
        comentarios: comentariosAuditoria,
        firmaUrl: firmaUrlResuelta,
        firmaBase64: firmaFuente,
        telegramEvidencias,
        driveUrl,
        driveFileId,
        userId: usuarioActivo.uid || "sin_uid",
        creadoPor: usuarioActivo.email || null,
      };

      let guardado: RegistroResponsivaDb;
      try {
        guardado = await guardarResponsivaLocal({
          folio: folioGenerado,
          ...payloadRegistro,
        });
      } catch (errGuardado) {
        const msg = (errGuardado as Error).message || "";
        if (msg.toLowerCase().includes("duplicate") || msg.includes("23505")) {
          folioGenerado = await obtenerSiguienteFolioReal();
          guardado = await guardarResponsivaLocal({
            folio: folioGenerado,
            ...payloadRegistro,
          });
        } else {
          throw errGuardado;
        }
      }

      for (const it of itemsFinal) {
        for (const co of it.responsables || []) {
          await guardarCoResponsableEnSupabase({
            folio: guardado.folio,
            empleadoId: co.id,
            empleadoNombre: co.nombre,
            codigo: it.cod,
            firmaBase64: co.firmaBase64 || null,
            registroId: guardado.id,
            momentoFirma: "Firma Inicial",
            fechaTexto: fechaRegistroTexto,
            userId: usuarioActivo.uid || "sin_uid",
            creadoPor: usuarioActivo.email || null,
          });
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["responsiva_registros_supabase"] });
      await refrescarFolioSugerido();
      toast.success(`Responsiva guardada: ${guardado.folio}`);

      setHistorialPdfs((prev) => [
        {
          id: guardado.folio,
          url: guardado.drive_url || undefined,
          titular: guardado.empleado_nombre,
        },
        ...prev,
      ]);

      reset({
        empId: "",
        empNombre: "",
        area: "",
        linea: "",
        items: [itemVacio()],
      });
      setSugerenciasCodigoFila(null);
      padMainRef.current?.clear();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-600 text-white shadow-sm">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Carta Responsiva</h1>
          </div>
        </div>
        {cargandoCatalogos && (
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
          </span>
        )}
      </div>

      <div className="flex gap-1 bg-slate-200/70 p-1 rounded-xl w-fit">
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
          onClick={() => setTab("buscar")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === "buscar"
              ? "bg-white text-blue-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Search className="w-4 h-4" />
          Buscar Folio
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
          Registros Supabase ({registrosGuardados.length})
        </button>
      </div>

      {tab === "nueva" && (
        <form onSubmit={handleSubmit(onSubmitResponsiva)} className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Datos del Responsable
                </h2>
              </div>
              <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                Siguiente folio: {folioSugerido}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  No. Empleado *
                </label>
                <input
                  {...register("empId")}
                  onChange={(e) => handleEmpIdChange(e.target.value)}
                  onBlur={handleEmpIdBlur}
                  placeholder="Ej. 627"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none uppercase"
                />
                {errors.empId && (
                  <p className="text-xs text-red-600 mt-1">{errors.empId.message}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre Completo *
                </label>
                <input
                  {...register("empNombre")}
                  placeholder="Nombre del empleado"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none uppercase"
                />
                {errors.empNombre && (
                  <p className="text-xs text-red-600 mt-1">{errors.empNombre.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Área *
                </label>
                <select
                  {...register("area")}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none uppercase"
                >
                  <option value="">Selecciona área...</option>
                  {areasBitacora.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                {errors.area && (
                  <p className="text-xs text-red-600 mt-1">{errors.area.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Línea *
                </label>
                <select
                  {...register("linea")}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none uppercase"
                >
                  <option value="">Selecciona línea...</option>
                  {lineasBitacora.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
                {errors.linea && (
                  <p className="text-xs text-red-600 mt-1">{errors.linea.message}</p>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Materiales / Herramientas ({fields.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => append(itemVacio())}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar Material
              </button>
            </div>

            {errors.items?.root && (
              <p className="text-xs text-red-600">{errors.items.root.message}</p>
            )}

            <div className="space-y-4">
              {fields.map((field, idx) => {
                const currentItem = itemsWatch[idx];
                const responsablesItem = currentItem?.responsables || [];
                const descLocked = Boolean(currentItem?.descLocked);
                const fotoNombre = currentItem?.fotoNombre;
                const sugsFila =
                  sugerenciasCodigoFila?.fila === idx ? sugerenciasCodigoFila.items : [];

                return (
                  <div
                    key={field.id}
                    className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 uppercase">
                        Partida #{idx + 1}
                      </span>
                      {fields.length > 1 && (
                        <button
                          type="button"
                          onClick={() => remove(idx)}
                          className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Quitar
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Cantidad *
                        </label>
                        <input
                          type="number"
                          min={1}
                          {...register(`items.${idx}.cant`)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3 relative">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Código *
                        </label>
                        <input
                          {...register(`items.${idx}.cod`)}
                          onChange={(e) => handleCodigoChange(idx, e.target.value)}
                          onFocus={() => setItemCodFocus(idx)}
                          onBlur={() => {
                            setItemCodFocus(null);
                            window.setTimeout(() => {
                              setSugerenciasCodigoFila((prev) =>
                                prev?.fila === idx ? null : prev
                              );
                            }, 150);
                          }}
                          placeholder="Código"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase font-mono"
                        />
                        {itemCodFocus === idx && errors.items?.[idx]?.cod && (
                          <p className="text-xs text-red-600 mt-1">
                            {errors.items[idx]?.cod?.message}
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-7 relative">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Descripción *
                        </label>
                        <input
                          {...register(`items.${idx}.desc`)}
                          onChange={(e) => handleDescripcionChange(idx, e.target.value)}
                          readOnly={descLocked}
                          placeholder="Descripción del material o herramienta"
                          className={`w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase ${
                            descLocked ? "bg-slate-100 text-slate-700" : "bg-white"
                          }`}
                        />

                        {sugsFila.length > 0 && (
                          <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-52 overflow-y-auto">
                            {sugsFila.map((s) => (
                              <button
                                key={`${s.code}-${s.origen}`}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => seleccionarSugerenciaCodigo(idx, s)}
                                className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 flex items-center justify-between gap-2 border-b border-slate-50 last:border-0"
                              >
                                <div className="truncate">
                                  <span className="font-mono font-bold text-blue-700 mr-2">
                                    {s.code}
                                  </span>
                                  <span className="text-slate-700">{s.description}</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-6">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Observaciones
                        </label>
                        <input
                          {...register(`items.${idx}.obs`)}
                          placeholder="Serie, estado físico o nota"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                        />
                      </div>

                      <div className="sm:col-span-6 flex flex-wrap items-end gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                          <Camera className="w-3.5 h-3.5 text-blue-600" />
                          Tomar Foto
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => void handleFotoSeleccionada(idx, e.target.files?.[0])}
                          />
                        </label>

                        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                          <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                          Galería
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void handleFotoSeleccionada(idx, e.target.files?.[0])}
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => abrirDrawerCoResp("new", idx)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-xs font-bold text-amber-900"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Co-Responsable ({responsablesItem.length})
                        </button>

                        {fotoNombre && (
                          <span className="text-xs text-emerald-700 font-medium truncate max-w-[180px]">
                            📷 {fotoNombre}
                          </span>
                        )}
                      </div>
                    </div>

                    {responsablesItem.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {responsablesItem.map((r, rIdx) => (
                          <span
                            key={`${r.id}-${rIdx}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900"
                          >
                            {r.nombre} ({r.id})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PenTool className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Firma del Responsable *
                </h2>
              </div>
              <button
                type="button"
                onClick={() => padMainRef.current?.clear()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpiar firma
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
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition"
              >
                {isSubmitting ? (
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

          {historialPdfs.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2">
              <div className="divide-y divide-slate-100">
                {historialPdfs.map((h) => (
                  <div key={h.id} className="py-2 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span className="font-mono font-bold text-slate-800">{h.id}</span>
                      <span className="text-slate-600">— {h.titular}</span>
                    </div>
                    {h.url && (
                      <a
                        href={h.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                      >
                        Ver en Drive
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      )}

      {tab === "buscar" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={folioInput}
              onChange={(e) => setFolioInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void ejecutarBusquedaFolio();
                }
              }}
              placeholder="Ej. CR73 o CR77"
              className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none uppercase font-mono"
            />
            <button
              type="button"
              onClick={() => void ejecutarBusquedaFolio()}
              disabled={buscandoFolio}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
            >
              {buscandoFolio ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              Buscar
            </button>
          </div>

          {folioConsultado && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  <strong className="font-mono text-slate-800">{folioConsultado}</strong> (
                  {resultadosFolio.length})
                </span>
                <button
                  type="button"
                  onClick={() => abrirDrawerCoResp("update", idxBuscar)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-semibold"
                >
                  <Users className="w-3.5 h-3.5" />
                  Registrar Co-Responsable
                </button>
              </div>

              {resultadosFolio.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center">Sin registros</p>
              ) : (
                resultadosFolio.map((reg, rIdx) => (
                  <div
                    key={reg.id}
                    onClick={() => setIdxBuscar(rIdx)}
                    className={`border rounded-xl p-4 space-y-2 text-sm cursor-pointer ${
                      idxBuscar === rIdx
                        ? "border-blue-300 bg-blue-50/40"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-blue-700">{reg.folio}</span>{" "}
                        <span className="font-semibold text-slate-800">
                          {reg.empleado_nombre} ({reg.empleado_id})
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {reg.area} · {reg.linea}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">
                      Código: <strong className="font-mono">{reg.codigo || "—"}</strong> ·{" "}
                      {reg.descripcion || "—"} · Cant: <strong>{reg.cantidad ?? 1}</strong>
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {tab === "guardadas" && (
        <TablaResponsivasSupabase
          registros={registrosGuardados}
          cargando={cargandoGuardados}
          onRecargar={async () => {
            await recargarGuardados();
          }}
        />
      )}

      <Drawer.Root
        open={drawerOpen}
        onOpenChange={(o) => (!o ? cerrarDrawer() : setDrawerOpen(true))}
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
                onClick={cerrarDrawer}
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
                  value={modalEmpId}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setModalEmpId(val);
                    const norm = normalizeEmpId(val);
                    const found = empleadosCatalogo.find(
                      (emp) =>
                        normalizeEmpId(emp.id) === norm ||
                        emp.id.toUpperCase() === val.trim()
                    );
                    if (found) setModalEmpNombre(found.nombre.toUpperCase());
                  }}
                  placeholder="Ej. 627"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre Co-Responsable *
                </label>
                <input
                  value={modalEmpNombre}
                  onChange={(e) => setModalEmpNombre(e.target.value.toUpperCase())}
                  placeholder="Nombre completo"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">Firma Co-Responsable *</span>
                <button
                  type="button"
                  onClick={() => padModalRef.current?.clear()}
                  className="text-slate-500 hover:text-slate-800 font-semibold"
                >
                  Limpiar
                </button>
              </div>
              <div className="border-2 border-dashed border-slate-300 rounded-xl bg-white overflow-hidden">
                <canvas
                  ref={modalCanvasRef}
                  className="w-full h-36 touch-none select-none block cursor-crosshair"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={cerrarDrawer}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void guardarCoResp()}
                disabled={guardandoCoResp}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                {guardandoCoResp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirmar Co-Responsable
              </button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}