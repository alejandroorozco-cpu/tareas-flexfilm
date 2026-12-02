import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useFieldArray } from "react-hook-form";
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
import type { CoResponsable, Empleado, InvItem, ModalMode } from "../utils/typesResp";
import {
  cargarUsuariosDesdeVales,
  construirHojaDesdePlantilla,
  consultarResponsivasGuardadas,
  enviarFotosTelegram,
  guardarResponsivaLocal,
  subirHojaADrive,
} from "../services/responsivaSupabaseService";
import { TablaResponsivasSupabase } from "./TablaResponsivasSupabase";

const INP =
  "w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition";
const LBL = "block text-xs font-semibold text-slate-600 mb-1";

const AREAS_LOCALES = [
  "ALOX",
  "ELECTRICAL",
  "ELECTRONICOS",
  "EREMA",
  "FACILITIES",
  "IT",
  "LAB",
  "MECANICOS",
  "METALIZADO",
  "MOLDEO",
  "PACKING",
  "SAFETY",
  "POWER PLANT",
  "SLITTER",
  "UTILITIES",
  "WINDER",
  "STORE",
];

const LINEAS_LOCALES = [
  "LINEA 9",
  "LINEA 10",
  "PCR",
  "CPP",
  "POWER PLANT",
  "COATING",
];

const coRespSchema = z.object({
  id: z.string(),
  nombre: z.string(),
  firmaBase64: z.string(),
});

const itemSchema = z.object({
  cant: z.coerce.number().min(1, "Mínimo 1"),
  cod: z.string().trim().min(1, "Código obligatorio"),
  desc: z.string().trim().min(1, "Descripción obligatoria"),
  descLocked: z.boolean().default(false),
  obs: z.string().default(""),
  fotoNombre: z.string().nullable().default(null),
  fotoB64: z.string().nullable().default(null),
  responsables: z.array(coRespSchema).default([]),
});

const responsivaSchema = z.object({
  empId: z.string().trim().min(1, "No. de empleado obligatorio"),
  empNombre: z.string().trim().min(1, "Selecciona un empleado válido"),
  area: z.string().trim().min(1, "Selecciona un área"),
  linea: z.string().default(""),
  items: z.array(itemSchema).min(1, "Agrega al menos un material"),
});

type ResponsivaFormValues = z.infer<typeof responsivaSchema>;

function itemVacio() {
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
  const [historialPdfs, setHistorialPdfs] = useState<
    Array<{ id: string; url?: string; titular: string }>
  >([]);

  const [folioInput, setFolioInput] = useState("");
  const [folioConsultado, setFolioConsultado] = useState("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("new");
  const [modalTargetIdx, setModalTargetIdx] = useState<number | null>(null);
  const [modalEmpId, setModalEmpId] = useState("");
  const [modalEmpNombre, setModalEmpNombre] = useState("");
  const [guardandoCoResp, setGuardandoCoResp] = useState(false);

  const padMainRef = useRef<SignaturePad | null>(null);
  const padModalRef = useRef<SignaturePad | null>(null);
  const canvasMainRef = useRef<HTMLCanvasElement>(null);
  const canvasModalRef = useRef<HTMLCanvasElement>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ResponsivaFormValues>({
    resolver: zodResolver(responsivaSchema) as any,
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
  const empNombreVal = watch("empNombre");
  const itemsWatch = watch("items");

  const { data: empleadosCatalogo = [], isLoading: cargandoCatalogos } = useQuery({
    queryKey: ["responsiva_empleados_vales"],
    staleTime: 1000 * 60 * 5,
    queryFn: () => cargarUsuariosDesdeVales(),
  });

  const {
    data: registrosGuardados = [],
    isFetching: cargandoGuardados,
    refetch: recargarGuardados,
  } = useQuery({
    queryKey: ["responsiva_registros_supabase"],
    staleTime: 1000 * 30,
    queryFn: () => consultarResponsivasGuardadas(200),
  });

  const inventarioReferencia: InvItem[] = [];

  const resultadosFolio = folioConsultado
    ? registrosGuardados.filter((r) => r.folio.toUpperCase() === folioConsultado.toUpperCase())
    : [];
  const buscandoFolio = cargandoGuardados && Boolean(folioConsultado);

  useEffect(() => {
    if (tab !== "nueva") return;
    let alive = true;
    let timer: number | undefined;

    const tryInit = () => {
      if (!alive || !canvasMainRef.current) return;
      if (padMainRef.current) return;
      const w = canvasMainRef.current.offsetWidth;
      const h = canvasMainRef.current.offsetHeight;
      if (w > 0 && h > 0) {
        padMainRef.current = initSignaturePad(canvasMainRef.current);
      } else {
        timer = window.setTimeout(tryInit, 80);
      }
    };
    tryInit();

    const onResize = () => {
      if (canvasMainRef.current && padMainRef.current) {
        resizeSignaturePad(canvasMainRef.current, padMainRef.current);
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
    if (!drawerOpen) return;
    let alive = true;
    let timer: number | undefined;

    const tryInit = () => {
      if (!alive || !canvasModalRef.current) return;
      if (padModalRef.current) return;
      const w = canvasModalRef.current.offsetWidth;
      const h = canvasModalRef.current.offsetHeight;
      if (w > 0 && h > 0) {
        padModalRef.current = initSignaturePad(canvasModalRef.current);
      } else {
        timer = window.setTimeout(tryInit, 80);
      }
    };
    tryInit();

    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
      padModalRef.current?.off();
      padModalRef.current = null;
    };
  }, [drawerOpen]);

  const buscarEmpleado = (val: string): Empleado | undefined => {
    if (!val) return undefined;
    const v = val.toString().trim();
    if (!v) return undefined;
    const nv = normalizeEmpId(v);
    let emp = empleadosCatalogo.find((e) => normalizeEmpId(e.id) === nv);
    if (!emp && /^\d+$/.test(v)) {
      emp = empleadosCatalogo.find((e) => parseFloat(e.id) === parseFloat(v));
    }
    if (!emp) {
      const uv = v.toUpperCase();
      emp =
        empleadosCatalogo.find((e) => e.nombre.toUpperCase() === uv) ||
        (uv.length >= 3
          ? empleadosCatalogo.find((e) => e.nombre.toUpperCase().indexOf(uv) === 0)
          : undefined);
    }
    return emp;
  };

  const onEmpIdInput = (val: string) => {
    setValue("empId", val, { shouldValidate: true });
    const emp = buscarEmpleado(val);
    setValue("empNombre", emp ? emp.nombre : "", { shouldValidate: !!emp });
  };

  const onCodInput = (idx: number, val: string) => {
    const cod = val.toUpperCase();
    setValue(`items.${idx}.cod`, cod, { shouldValidate: true });
    const inv = inventarioReferencia.find((i) => i.cod.toUpperCase() === cod.trim());
    if (inv) {
      setValue(`items.${idx}.desc`, inv.desc, { shouldValidate: true });
      setValue(`items.${idx}.descLocked`, true);
    } else {
      setValue(`items.${idx}.descLocked`, false);
    }
  };

  const seleccionarSugerenciaCod = (idx: number, inv: InvItem) => {
    setValue(`items.${idx}.cod`, inv.cod, { shouldValidate: true });
    setValue(`items.${idx}.desc`, inv.desc, { shouldValidate: true });
    setValue(`items.${idx}.descLocked`, true);
    setItemCodFocus(null);
  };

  const onFotoSeleccionada = async (idx: number, file: File | null) => {
    if (!file) {
      setValue(`items.${idx}.fotoNombre`, null);
      setValue(`items.${idx}.fotoB64`, null);
      return;
    }
    try {
      const b64 = await fileToBase64(file);
      setValue(`items.${idx}.fotoNombre`, file.name);
      setValue(`items.${idx}.fotoB64`, b64);
      toast.success("Foto adjuntada y comprimida");
    } catch {
      toast.error("Error procesando foto");
    }
  };

  const borrarCoResp = (itemIdx: number, respIdx: number) => {
    const actuales = itemsWatch[itemIdx]?.responsables || [];
    const filtrados = actuales.filter((_, i) => i !== respIdx);
    setValue(`items.${itemIdx}.responsables`, filtrados);
  };

  const abrirDrawerNuevo = (itemIdx: number) => {
    setModalMode("new");
    setModalTargetIdx(itemIdx);
    setModalEmpId("");
    setModalEmpNombre("");
    setDrawerOpen(true);
  };

  const abrirDrawerUpdate = () => {
    setModalMode("update");
    setModalEmpId("");
    setModalEmpNombre("");
    setDrawerOpen(true);
  };

  const cerrarDrawer = () => {
    setDrawerOpen(false);
    padModalRef.current?.clear();
  };

  const guardarCoResp = async () => {
    const id = modalEmpId.trim();
    const nombre = modalEmpNombre.trim();
    if (!id || !nombre) {
      toast.error("Selecciona un empleado válido");
      return;
    }
    if (!padModalRef.current || padModalRef.current.isEmpty()) {
      toast.error("La firma del co-responsable es obligatoria");
      return;
    }
    const firma = padModalRef.current.toDataURL();

    if (modalMode === "new") {
      if (modalTargetIdx === null) return;
      const actuales = itemsWatch[modalTargetIdx]?.responsables || [];
      setValue(
        `items.${modalTargetIdx}.responsables`,
        actuales.concat([{ id, nombre, firmaBase64: firma }])
      );
      toast.success("Co-responsable agregado");
      cerrarDrawer();
      return;
    }

    setGuardandoCoResp(true);
    try {
      toast.info("Co-responsable capturado localmente; agrégalo al emitir una nueva responsiva.");
      cerrarDrawer();
    } finally {
      setGuardandoCoResp(false);
    }
  };

  const ejecutarBusquedaFolio = () => {
    const f = folioInput.trim().toUpperCase();
    if (!f) {
      toast.error("Ingresa un folio para buscar");
      return;
    }
    setFolioConsultado(f);
    void recargarGuardados();
  };

  const onSubmitResponsiva = async (values: ResponsivaFormValues) => {
    if (!padMainRef.current || padMainRef.current.isEmpty()) {
      toast.error("La firma del responsable es obligatoria");
      return;
    }

    const folioGenerado = `CR-${Date.now().toString().slice(-6)}`;
    const firmaBase64 = padMainRef.current.toDataURL();
    const itemsFinal = values.items.map((h) => ({
      cant: h.cant,
      cod: h.cod.trim().toUpperCase(),
      desc: h.desc.trim().toUpperCase(),
      obs: h.obs.trim().toUpperCase(),
      fotoBase64: h.fotoB64 || null,
      responsables: h.responsables,
    }));

    try {
      let telegramEvidencias: Array<{ codigo: string; messageId?: number; enviado: boolean }> = [];
      try {
        telegramEvidencias = await enviarFotosTelegram(folioGenerado, itemsFinal);
      } catch {
        toast.warning("No se pudo enviar alguna foto a Telegram; se continuará con el guardado");
      }

      let driveUrl: string | null = null;
      let driveFileId: string | null = null;
      try {
        const primerItem = itemsFinal[0];
        const htmlHoja = await construirHojaDesdePlantilla({
          folio: folioGenerado,
          fechaTexto: new Date().toLocaleDateString("es-MX"),
          empleadoId: values.empId.trim().toUpperCase(),
          empleadoNombre: values.empNombre.trim().toUpperCase(),
          area: values.area,
          firmaBase64,
          item: {
            cant: primerItem.cant,
            cod: primerItem.cod,
            desc: primerItem.desc,
            obs: primerItem.obs,
          },
        });
        const driveRes = await subirHojaADrive(folioGenerado, htmlHoja);
        driveUrl = driveRes.driveUrl;
        driveFileId = driveRes.driveFileId;
      } catch {
        toast.warning("Hoja no enviada a Drive; se guardará el registro en Supabase");
      }

      const guardado = await guardarResponsivaLocal({
        folio: folioGenerado,
        empleadoId: values.empId.trim().toUpperCase(),
        empleadoNombre: values.empNombre.trim().toUpperCase(),
        area: values.area,
        linea: values.linea,
        materiales: itemsFinal.map(({ fotoBase64: _f, ...resto }) => resto),
        firmaBase64,
        telegramEvidencias,
        driveUrl,
        driveFileId,
        userId: usuarioActivo?.uid || "sin_uid",
        creadoPor: usuarioActivo?.email || null,
      });

      await queryClient.invalidateQueries({ queryKey: ["responsiva_registros_supabase"] });
      toast.success(`Responsiva guardada en Supabase: ${guardado.folio}`);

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
      padMainRef.current?.clear();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const empSuggestions =
    empIdVal.trim() && !empNombreVal
      ? empleadosCatalogo
          .filter((e) => {
            const v = empIdVal.trim().toUpperCase();
            return e.id.toUpperCase().includes(v) || e.nombre.toUpperCase().includes(v);
          })
          .slice(0, 8)
      : [];

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-600 text-white shadow-sm">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Carta Responsiva</h1>
            <p className="text-xs text-slate-500">
              Registro directo en Supabase · Evidencias en Telegram · Hoja en Drive
            </p>
          </div>
        </div>
        {cargandoCatalogos && (
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
            Cargando empleados...
          </span>
        )}
      </div>

      {historialPdfs.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Responsivas registradas en esta sesión ({historialPdfs.length})
            </span>
            <button
              type="button"
              onClick={() => setHistorialPdfs([])}
              className="text-xs text-emerald-700 hover:underline"
            >
              Limpiar historial
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {historialPdfs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-1.5 text-xs"
              >
                <span className="font-mono font-bold text-emerald-800">{doc.id}</span>
                <span className="text-slate-600 truncate max-w-[140px]">{doc.titular}</span>
                {doc.url && (
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-600 text-white rounded font-semibold hover:bg-emerald-700"
                  >
                    Drive <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab("nueva")}
          className={
            "flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold border-b-2 transition " +
            (tab === "nueva"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-500 hover:text-slate-700")
          }
        >
          <Plus className="w-4 h-4" />
          Nueva Responsiva
        </button>
        <button
          type="button"
          onClick={() => setTab("buscar")}
          className={
            "flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold border-b-2 transition " +
            (tab === "buscar"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-500 hover:text-slate-700")
          }
        >
          <Search className="w-4 h-4" />
          Buscar Folio
        </button>
        <button
          type="button"
          onClick={() => setTab("guardadas")}
          className={
            "flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold border-b-2 transition " +
            (tab === "guardadas"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-500 hover:text-slate-700")
          }
        >
          <Database className="w-4 h-4" />
          Registros Supabase ({registrosGuardados.length})
        </button>
      </div>

      {tab === "nueva" && (
        <form onSubmit={handleSubmit(onSubmitResponsiva)} className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
              <UserCheck className="w-4 h-4 text-blue-600" />
              Responsable Principal
            </div>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              <div className="md:col-span-2 relative">
                <label className={LBL}>No. Empleado *</label>
                <input
                  value={empIdVal}
                  onChange={(e) => onEmpIdInput(e.target.value)}
                  placeholder="Buscar ID o nombre…"
                  className={INP + " uppercase"}
                  autoComplete="off"
                />
                {errors.empId && (
                  <p className="text-[11px] text-red-600 mt-1">{errors.empId.message}</p>
                )}
                {empSuggestions.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {empSuggestions.map((e) => (
                      <button
                        type="button"
                        key={e.id}
                        onClick={() => {
                          setValue("empId", e.id, { shouldValidate: true });
                          setValue("empNombre", e.nombre, { shouldValidate: true });
                        }}
                        className="block w-full text-left px-3 py-2 hover:bg-blue-50 text-xs border-b border-slate-100 last:border-0"
                      >
                        <span className="font-mono font-bold text-blue-600">{e.id}</span> — {e.nombre}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="md:col-span-2">
                <label className={LBL}>Nombre *</label>
                <input
                  {...register("empNombre")}
                  readOnly
                  className={INP + " bg-slate-50"}
                />
                {errors.empNombre && !errors.empId && (
                  <p className="text-[11px] text-red-600 mt-1">{errors.empNombre.message}</p>
                )}
              </div>

              <div>
                <label className={LBL}>Área *</label>
                <select {...register("area")} className={INP + " bg-white"}>
                  <option value="">Área…</option>
                  {AREAS_LOCALES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                {errors.area && (
                  <p className="text-[11px] text-red-600 mt-1">{errors.area.message}</p>
                )}
              </div>

              <div>
                <label className={LBL}>Línea</label>
                <select {...register("linea")} className={INP + " bg-white"}>
                  <option value="">Línea…</option>
                  {LINEAS_LOCALES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider">
                <Wrench className="w-4 h-4 text-blue-600" />
                Materiales ({fields.length})
              </div>
              <button
                type="button"
                onClick={() => append(itemVacio())}
                className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar
              </button>
            </div>

            <div className="space-y-3">
              {fields.map((field, idx) => {
                const it = itemsWatch[idx] || field;
                const codQuery = (it.cod || "").trim().toUpperCase();
                const codSuggestions =
                  itemCodFocus === idx && codQuery.length >= 2 && !it.descLocked
                    ? inventarioReferencia
                        .filter(
                          (inv) =>
                            inv.cod.toUpperCase().includes(codQuery) ||
                            inv.desc.toUpperCase().includes(codQuery)
                        )
                        .slice(0, 8)
                    : [];

                return (
                  <div
                    key={field.id}
                    className="bg-white border border-slate-200 border-l-4 border-l-blue-500 rounded-lg p-3 relative"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (fields.length <= 1) {
                          toast.error("Mínimo 1 material");
                          return;
                        }
                        remove(idx);
                      }}
                      title="Eliminar material"
                      className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-red-600 rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>

                    <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
                      <div>
                        <label className={LBL}>Cant. *</label>
                        <input
                          type="number"
                          min={1}
                          {...register(`items.${idx}.cant`)}
                          className={INP}
                        />
                        {errors.items?.[idx]?.cant && (
                          <p className="text-[11px] text-red-600 mt-1">
                            {errors.items[idx]?.cant?.message}
                          </p>
                        )}
                      </div>

                      <div className="md:col-span-2 relative">
                        <label className={LBL}>Código *</label>
                        <input
                          value={it.cod || ""}
                          onFocus={() => setItemCodFocus(idx)}
                          onBlur={() => window.setTimeout(() => setItemCodFocus(null), 150)}
                          onChange={(e) => onCodInput(idx, e.target.value)}
                          placeholder="Código o desc…"
                          className={INP + " uppercase"}
                          autoComplete="off"
                        />
                        {errors.items?.[idx]?.cod && (
                          <p className="text-[11px] text-red-600 mt-1">
                            {errors.items[idx]?.cod?.message}
                          </p>
                        )}
                        {codSuggestions.length > 0 && (
                          <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                            {codSuggestions.map((inv) => (
                              <button
                                type="button"
                                key={inv.cod}
                                onMouseDown={() => seleccionarSugerenciaCod(idx, inv)}
                                className="block w-full text-left px-3 py-2 hover:bg-blue-50 text-xs border-b border-slate-100 last:border-0"
                              >
                                <span className="font-mono font-bold text-blue-600">{inv.cod}</span> —{" "}
                                <span className="text-slate-700">{inv.desc}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-3">
                        <label className={LBL}>Descripción *</label>
                        <input
                          {...register(`items.${idx}.desc`)}
                          disabled={it.descLocked}
                          onChange={(e) =>
                            setValue(`items.${idx}.desc`, e.target.value.toUpperCase(), {
                              shouldValidate: true,
                            })
                          }
                          className={INP + (it.descLocked ? " bg-slate-50" : "") + " uppercase"}
                        />
                        {errors.items?.[idx]?.desc && (
                          <p className="text-[11px] text-red-600 mt-1">
                            {errors.items[idx]?.desc?.message}
                          </p>
                        )}
                      </div>

                      <div className="md:col-span-6">
                        <label className={LBL}>Observaciones</label>
                        <input
                          {...register(`items.${idx}.obs`)}
                          onChange={(e) =>
                            setValue(`items.${idx}.obs`, e.target.value.toUpperCase())
                          }
                          className={INP + " uppercase"}
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label className={LBL}>Foto Evidencia (Telegram)</label>
                        <input
                          type="file"
                          accept="image/*"
                          id={"foto-" + field.id}
                          style={{ display: "none" }}
                          onChange={(e) => {
                            onFotoSeleccionada(idx, e.target.files?.[0] || null);
                            e.target.value = "";
                          }}
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const inp = document.getElementById(
                                "foto-" + field.id
                              ) as HTMLInputElement;
                              inp?.setAttribute("capture", "environment");
                              inp?.click();
                            }}
                            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 transition"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Cámara
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const inp = document.getElementById(
                                "foto-" + field.id
                              ) as HTMLInputElement;
                              inp?.removeAttribute("capture");
                              inp?.click();
                            }}
                            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-50 transition"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            Galería
                          </button>
                        </div>

                        {it.fotoB64 && (
                          <div className="mt-2 flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-2">
                            <img
                              src={it.fotoB64}
                              alt="Evidencia"
                              className="w-12 h-12 object-cover rounded border border-slate-300"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-emerald-700 truncate">
                                {it.fotoNombre || "Foto adjunta"}
                              </p>
                              <button
                                type="button"
                                onClick={() => onFotoSeleccionada(idx, null)}
                                className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline mt-0.5"
                              >
                                <Trash2 className="w-3 h-3" /> Quitar foto
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-3">
                        <label className={LBL}>Co-Responsables</label>
                        <div className="border border-slate-200 rounded-lg p-2 bg-slate-50 min-h-[42px] flex items-center flex-wrap gap-1.5">
                          {(it.responsables || []).length === 0 && (
                            <span className="text-xs text-slate-400 italic flex items-center gap-1">
                              <Users className="w-3.5 h-3.5" /> Ninguno
                            </span>
                          )}
                          {(it.responsables || []).map((r, rIdx) => (
                            <span
                              key={rIdx}
                              className="inline-flex items-center gap-1 bg-slate-800 text-white text-xs px-2.5 py-0.5 rounded-full"
                            >
                              {r.nombre.split(" ")[0]}
                              <button
                                type="button"
                                onClick={() => borrarCoResp(idx, rIdx)}
                                className="hover:text-red-300"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                          <button
                            type="button"
                            onClick={() => abrirDrawerNuevo(idx)}
                            className="ml-auto flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded-md text-xs font-semibold hover:bg-slate-100"
                          >
                            <Plus className="w-3 h-3" /> Añadir
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-xl border-2 border-amber-400 shadow-sm p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-amber-700 uppercase tracking-wider">
                <PenTool className="w-4 h-4" />
                Firma del Responsable *
              </span>
              <button
                type="button"
                onClick={() => padMainRef.current?.clear()}
                className="flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="w-3 h-3" />
                Limpiar
              </button>
            </div>
            <canvas
              ref={canvasMainRef}
              className="w-full h-40 border-2 border-dashed border-slate-300 rounded-lg bg-white block"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 bg-blue-600 text-white rounded-xl font-bold text-base hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Guardando en Supabase…
              </>
            ) : (
              <>
                <Send className="w-5 h-5" />
                Guardar Responsiva en Supabase
              </>
            )}
          </button>
        </form>
      )}

      {tab === "buscar" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider">
            <Search className="w-4 h-4 text-blue-600" />
            Buscar Folio en Supabase
          </div>
          <div className="flex gap-2">
            <input
              value={folioInput}
              onChange={(e) => setFolioInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") ejecutarBusquedaFolio();
              }}
              placeholder="Ej. CR-123456"
              className={INP + " uppercase"}
            />
            <button
              type="button"
              onClick={ejecutarBusquedaFolio}
              disabled={buscandoFolio}
              className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm disabled:opacity-50"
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
            <div className="space-y-2 mt-2">
              {resultadosFolio.length === 0 ? (
                <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-sm text-amber-900">
                  No se encontraron registros para el folio {folioConsultado}.
                </div>
              ) : (
                resultadosFolio.map((reg) => (
                  <div
                    key={reg.id}
                    className="flex items-center justify-between bg-white border border-slate-200 rounded-lg p-3"
                  >
                    <div>
                      <strong className="font-mono text-blue-600">{reg.folio}</strong> —{" "}
                      {reg.empleado_nombre} ({reg.empleado_id})
                      <div className="text-xs text-slate-500">
                        Área: {reg.area} {reg.linea ? `· Línea: ${reg.linea}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={abrirDrawerUpdate}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-900"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Firma Co-Responsable
                    </button>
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
          onRecargar={() => void recargarGuardados()}
        />
      )}

      <Drawer.Root open={drawerOpen} onOpenChange={(open) => !open && cerrarDrawer()}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/55 z-50" />
          <Drawer.Content className="bg-white flex flex-col rounded-t-2xl fixed bottom-0 left-0 right-0 z-50 max-w-lg mx-auto p-5 outline-none shadow-2xl">
            <div className="mx-auto w-12 h-1.5 flex-shrink-0 rounded-full bg-slate-300 mb-4" />
            <div className="flex justify-between items-center mb-3">
              <Drawer.Title className="font-bold text-slate-900 flex items-center gap-2">
                <PenTool className="w-4 h-4 text-blue-600" />
                Firma Co-Responsable
              </Drawer.Title>
              <button
                type="button"
                onClick={cerrarDrawer}
                className="p-1 text-slate-400 hover:text-slate-600 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2 mb-3">
              <div className="col-span-2">
                <label className={LBL}>No. Empleado</label>
                <input
                  value={modalEmpId}
                  onChange={(e) => {
                    setModalEmpId(e.target.value);
                    const emp = buscarEmpleado(e.target.value);
                    setModalEmpNombre(emp ? emp.nombre : "");
                  }}
                  placeholder="ID…"
                  className={INP + " uppercase"}
                  autoComplete="off"
                />
              </div>
              <div className="col-span-3">
                <label className={LBL}>Nombre</label>
                <input value={modalEmpNombre} readOnly className={INP + " bg-slate-50"} />
              </div>
            </div>

            <div className="flex items-center justify-between mb-1">
              <label className={LBL}>Firma táctil *</label>
              <button
                type="button"
                onClick={() => padModalRef.current?.clear()}
                className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Borrar firma
              </button>
            </div>
            <canvas
              ref={canvasModalRef}
              className="w-full h-40 border-2 border-dashed border-slate-300 rounded-lg bg-white block"
            />

            <div className="flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={cerrarDrawer}
                className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarCoResp}
                disabled={guardandoCoResp}
                className="flex items-center gap-1.5 px-5 py-2 bg-slate-900 text-white rounded-xl text-sm font-bold disabled:opacity-50"
              >
                {guardandoCoResp && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar Firma
              </button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}