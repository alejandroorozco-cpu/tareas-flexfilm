import { useState, useEffect, useMemo } from "react";
import {
  CalendarClock,
  Plus,
  Send,
  Trash2,
  AlertTriangle,
  Award,
  Loader2,
  Camera,
  Image as ImageIcon,
  Pencil,
  X,
  Check,
  Truck,
  Sparkles,
  Database,
} from "lucide-react";
import { toast } from "sonner";
import type {
  PlanDiarioItem,
  Consignatario,
  LineaTransporte,
  RemisionHistorial,
  TicketBascula,
  NuevaLineaPlanInput,
} from "../types";
import {
  listarPlanDiario,
  crearLotePlanDiario,
  actualizarItemPlanDiario,
  actualizarEstadoPlanDiario,
  eliminarItemPlanDiario,
  listarCorreosPlan,
  marcarPlanCorreoEnviado,
  listarRemisionesHistorial,
  listarTodosTicketsBascula,
  listarMateriales,
} from "../services/scrapService";

const APPS_SCRIPT_URL = import.meta.env.VITE_SCRAP_APPS_SCRIPT_URL as string | undefined;

const TIPOS_UNIDAD_SUGERIDOS = [
  "GÓNDOLA",
  "CAMIONETA CON REMOLQUE",
  "CAJA SECA 53'",
  "TORTON",
  "RABÓN",
  "PLATAFORMA",
  "ROLL-OFF / CONTENEDOR",
];



const NIVELES_PATIO = [
  { valor: 25, etiqueta: "25% (Bajo)" },
  { valor: 50, etiqueta: "50% (Medio)" },
  { valor: 75, etiqueta: "75% (Alto)" },
  { valor: 100, etiqueta: "100% (Lleno)" },
];

interface LineaBorrador {
  id_temp: string;
  cantidad_unidades: string;
  tipo_unidad: string;
  familias_material: string[];
  nivel_patio_pct: number;
  material_descripcion: string;
  hora_objetivo: string;
  observaciones: string;
  archivos: File[];
  previews: string[];
}

interface Props {
  consignatarios: Consignatario[];
  lineasTransporte: LineaTransporte[];
  cajas: string[];
  placas: string[];
  conductores: string[];
  usuarioEmail?: string;
}

function mananaISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
}

function hoyISO(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
}

function crearLineaBorradorVacia(): LineaBorrador {
  return {
    id_temp: String(Date.now() + Math.random()),
    cantidad_unidades: "1",
    tipo_unidad: "GÓNDOLA",
    familias_material: [],
    nivel_patio_pct: 50,
    material_descripcion: "",
    hora_objetivo: "09:00",
    observaciones: "",
    archivos: [],
    previews: [],
  };
}

async function comprimirImagenEvidencia(file: File): Promise<Blob> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.src = ev.target?.result as string;
      img.onload = () => {
        const MAX = 1280;
        let w = img.width;
        let h = img.height;
        if (w > MAX || h > MAX) {
          if (w > h) {
            h = Math.round((h * MAX) / w);
            w = MAX;
          } else {
            w = Math.round((w * MAX) / h);
            h = MAX;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.8);
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

async function subirFotoCloudinary(file: File): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

  if (!cloudName || !uploadPreset) {
    throw new Error("Falta configurar VITE_CLOUDINARY_CLOUD_NAME o VITE_CLOUDINARY_UPLOAD_PRESET");
  }

  const optimizada = await comprimirImagenEvidencia(file);
  const formData = new FormData();
  formData.append("file", optimizada, `plan_evidencia_${Date.now()}.jpg`);
  formData.append("upload_preset", uploadPreset);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error("Error al subir foto de evidencia a Cloudinary");
  const data = await res.json();
  return data.secure_url as string;
}

export function VistaPlanDiario({
  consignatarios,
  lineasTransporte,
  usuarioEmail,
}: Props) {
  const [fechaFiltro, setFechaFiltro] = useState<string>(mananaISO());
  const [planes, setPlanes] = useState<PlanDiarioItem[]>([]);
  const [catalogoMateriales, setCatalogoMateriales] = useState<Awaited<ReturnType<typeof listarMateriales>>>([]);
  const [todosPlanesMes, setTodosPlanesMes] = useState<PlanDiarioItem[]>([]);
  const [remisiones, setRemisiones] = useState<RemisionHistorial[]>([]);
  const [ticketsBascula, setTicketsBascula] = useState<TicketBascula[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardandoPlan, setGuardandoPlan] = useState(false);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);

  const [consignatarioNombre, setConsignatarioNombre] = useState(
    consignatarios[0]?.nombre || "Residuos Industriales Mexicanos SA de CV"
  );
  const [lineaTransporte, setLineaTransporte] = useState(
    lineasTransporte[0]?.nombre || "Reciclados del puerto"
  );
  const [lineasBorrador, setLineasBorrador] = useState<LineaBorrador[]>([crearLineaBorradorVacia()]);

  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<{
    consignatario_nombre: string;
    linea_transporte: string;
    cantidad_unidades: string;
    tipo_unidad: string;
    familias_material: string[];
    nivel_patio_pct: number;
    material_descripcion: string;
    hora_objetivo: string;
    observaciones: string;
    estado: PlanDiarioItem["estado"];
    fotos_evidencia: string[];
  } | null>(null);
  const [subiendoFotoEdit, setSubiendoFotoEdit] = useState(false);

  const [galeriaModal, setGaleriaModal] = useState<{ titulo: string; fotos: string[] } | null>(null);

  useEffect(() => {
    if (consignatarios.length > 0 && !consignatarioNombre) {
      setConsignatarioNombre(consignatarios[0].nombre);
    }
  }, [consignatarios]);

  const cargarTodo = async () => {
    setCargando(true);
    try {
      const hace60 = new Date();
      hace60.setDate(hace60.getDate() - 60);
      const desde = hace60.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

      const [delDia, delMes, rems, basc, mats] = await Promise.all([
        listarPlanDiario(fechaFiltro, fechaFiltro),
        listarPlanDiario(desde),
        listarRemisionesHistorial(250),
        listarTodosTicketsBascula(250),
        listarMateriales(),
      ]);
      setCatalogoMateriales(mats);
      setPlanes(delDia);
      setTodosPlanesMes(delMes);
      setRemisiones(rems);
      setTicketsBascula(basc);
    } catch (e: any) {
      toast.error("Error al cargar plan: " + e.message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarTodo();
  }, [fechaFiltro]);

  // Motor Estadístico Base (Fase 2) + Diagnóstico de Madurez del Dataset ML
  const estadisticasML = useMemo(() => {
    const diasUnicos = new Set(todosPlanesMes.map((p) => p.fecha_plan)).size;
    const registrosLimpios = todosPlanesMes.filter((p) => (p.familias_material || []).length > 0).length;
    const progresoPct = Math.min(100, Math.round((diasUnicos / 60) * 100));

    // Sugerencia para el día de la semana seleccionado (ej. todos los jueves anteriores)
    const diaSemanaObjetivo = new Date(`${fechaFiltro}T12:00:00`).getDay();
    const similaresMismoDia = todosPlanesMes.filter((p) => {
      if (p.estado === "CANCELADO" || p.fecha_plan === fechaFiltro) return false;
      const d = new Date(`${p.fecha_plan}T12:00:00`).getDay();
      return d === diaSemanaObjetivo && p.consignatario_nombre === consignatarioNombre;
    });

    const grupos: Record<string, { tipo_unidad: string; familias: string[]; totalUnidades: number; dias: Set<string>; desc: string }> = {};
    similaresMismoDia.forEach((p) => {
      const key = `${p.tipo_unidad}__${(p.familias_material || []).join(",") || p.material_descripcion}`;
      if (!grupos[key]) {
        grupos[key] = {
          tipo_unidad: p.tipo_unidad || "GÓNDOLA",
          familias: p.familias_material || [],
          totalUnidades: 0,
          dias: new Set(),
          desc: p.material_descripcion,
        };
      }
      grupos[key].totalUnidades += Number(p.cantidad_unidades) || 1;
      grupos[key].dias.add(p.fecha_plan);
    });

    const sugerencias = Object.values(grupos).map((g) => ({
      cantidad_unidades: Math.max(1, Math.round(g.totalUnidades / Math.max(1, g.dias.size))),
      tipo_unidad: g.tipo_unidad,
      familias_material: g.familias,
      material_descripcion: g.desc,
    }));

    return { diasUnicos, registrosLimpios, progresoPct, sugerencias };
  }, [todosPlanesMes, fechaFiltro, consignatarioNombre]);

  const aplicarSugerenciaInteligente = () => {
    if (estadisticasML.sugerencias.length === 0) {
      toast.info("Aún no hay suficientes días iguales anteriores para sugerir. Sigue capturando con etiquetas limpias.");
      return;
    }
    const nuevas: LineaBorrador[] = estadisticasML.sugerencias.map((s) => ({
      id_temp: String(Date.now() + Math.random()),
      cantidad_unidades: String(s.cantidad_unidades),
      tipo_unidad: s.tipo_unidad,
      familias_material: s.familias_material,
      nivel_patio_pct: 75,
      material_descripcion: s.material_descripcion,
      hora_objetivo: "09:00",
      observaciones: "Sugerido por historial del mismo día de semana",
      archivos: [],
      previews: [],
    }));
    setLineasBorrador(nuevas);
    toast.success(`✨ Se cargaron ${nuevas.length} línea(s) sugeridas según el historial`);
  };

  const alertaHoraLimite = useMemo(() => {
    const ahora = new Date();
    const hora = ahora.getHours();
    const esParaManana = fechaFiltro === mananaISO();
    const haySinEnviar = planes.some((p) => !p.correo_enviado);
    if (esParaManana && haySinEnviar && hora >= 16) {
      return "⚠️ Ya pasaron las 4:00 PM y aún hay partidas del plan de mañana sin enviar por correo.";
    }
    if (esParaManana && haySinEnviar && hora === 15) {
      return "⏰ Faltan menos de 60 minutos para el corte de las 4:00 PM. Envía el plan en cuanto termines de capturarlo.";
    }
    return null;
  }, [fechaFiltro, planes]);

  const agregarLineaBorrador = () => {
    setLineasBorrador((prev) => [...prev, crearLineaBorradorVacia()]);
  };

  const eliminarLineaBorrador = (idx: number) => {
    if (lineasBorrador.length === 1) return;
    setLineasBorrador((prev) => prev.filter((_, i) => i !== idx));
  };

  const actualizarLineaBorrador = (idx: number, campo: keyof LineaBorrador, valor: any) => {
    setLineasBorrador((prev) => {
      const copia = [...prev];
      copia[idx] = { ...copia[idx], [campo]: valor };
      return copia;
    });
  };

  const toggleFamiliaBorrador = (idx: number, familia: string) => {
    setLineasBorrador((prev) => {
      const copia = [...prev];
      const actuales = copia[idx].familias_material;
      const nuevas = actuales.includes(familia)
        ? actuales.filter((f) => f !== familia)
        : [...actuales, familia];

      // Autocompletar descripción limpia si está vacía o coincidía con las etiquetas anteriores
      const descAnteriorAuto = actuales.join(", ");
      const descActual = copia[idx].material_descripcion.trim();
      const nuevaDesc = descActual === "" || descActual === descAnteriorAuto ? nuevas.join(", ") : copia[idx].material_descripcion;

      copia[idx] = {
        ...copia[idx],
        familias_material: nuevas,
        material_descripcion: nuevaDesc,
      };
      return copia;
    });
  };

  const handleAgregarFotosBorrador = (idx: number, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const nuevosArchivos = Array.from(files);
    const nuevasPreviews = nuevosArchivos.map((f) => URL.createObjectURL(f));
    setLineasBorrador((prev) => {
      const copia = [...prev];
      copia[idx] = {
        ...copia[idx],
        archivos: [...copia[idx].archivos, ...nuevosArchivos],
        previews: [...copia[idx].previews, ...nuevasPreviews],
      };
      return copia;
    });
  };

  const quitarFotoBorrador = (idxLinea: number, idxFoto: number) => {
    setLineasBorrador((prev) => {
      const copia = [...prev];
      copia[idxLinea] = {
        ...copia[idxLinea],
        archivos: copia[idxLinea].archivos.filter((_, i) => i !== idxFoto),
        previews: copia[idxLinea].previews.filter((_, i) => i !== idxFoto),
      };
      return copia;
    });
  };

  const handleGuardarLotePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consignatarioNombre.trim()) {
      toast.error("Selecciona un proveedor / consignatario");
      return;
    }

    for (let i = 0; i < lineasBorrador.length; i++) {
      const l = lineasBorrador[i];
      if (!Number(l.cantidad_unidades) || Number(l.cantidad_unidades) <= 0) {
        toast.error(`Revisa la cantidad de unidades en la línea #${i + 1}`);
        return;
      }
      if (!l.tipo_unidad.trim()) {
        toast.error(`Selecciona el tipo de unidad en la línea #${i + 1}`);
        return;
      }
      if (catalogoMateriales.length > 0 && l.familias_material.length === 0 && !l.material_descripcion.trim()) {
        toast.error(`Selecciona al menos un material del catálogo en la línea #${i + 1}`);
        return;
      }
      if (!l.material_descripcion.trim()) {
        toast.error(`Describe el material que va a retirar en la línea #${i + 1}`);
        return;
      }
    }

    setGuardandoPlan(true);
    try {
      const partidasPreparadas: NuevaLineaPlanInput[] = [];

      for (let i = 0; i < lineasBorrador.length; i++) {
        const l = lineasBorrador[i];
        const urlsSubidas: string[] = [];
        if (l.archivos.length > 0) {
          toast.loading(`Subiendo ${l.archivos.length} foto(s) de la línea #${i + 1}...`, { id: "upload-plan" });
          for (const file of l.archivos) {
            const url = await subirFotoCloudinary(file);
            urlsSubidas.push(url);
          }
        }
        partidasPreparadas.push({
          cantidad_unidades: Number(l.cantidad_unidades),
          tipo_unidad: l.tipo_unidad.trim().toUpperCase(),
          material_descripcion: l.material_descripcion.trim(),
          familias_material: l.familias_material,
          nivel_patio_pct: l.nivel_patio_pct,
          hora_objetivo: l.hora_objetivo || "",
          observaciones: l.observaciones.trim(),
          fotos_evidencia: urlsSubidas,
        });
      }

      toast.dismiss("upload-plan");

      await crearLotePlanDiario({
        fechaPlan: fechaFiltro,
        consignatarioNombre,
        lineaTransporte,
        creadoPor: usuarioEmail,
        partidas: partidasPreparadas,
      });

      toast.success(`✅ Se guardaron ${partidasPreparadas.length} línea(s) limpias en el plan del ${fechaFiltro}`);
      setLineasBorrador([crearLineaBorradorVacia()]);
      await cargarTodo();
    } catch (err: any) {
      toast.dismiss("upload-plan");
      toast.error("No se pudo guardar el plan: " + err.message);
    } finally {
      setGuardandoPlan(false);
    }
  };

  const iniciarEdicion = (p: PlanDiarioItem) => {
    setEditandoId(p.id);
    setEditForm({
      consignatario_nombre: p.consignatario_nombre,
      linea_transporte: p.linea_transporte || "",
      cantidad_unidades: String(p.cantidad_unidades || 1),
      tipo_unidad: p.tipo_unidad || "GÓNDOLA",
      familias_material: p.familias_material || [],
      nivel_patio_pct: p.nivel_patio_pct ?? 50,
      material_descripcion: p.material_descripcion,
      hora_objetivo: p.hora_objetivo || "09:00",
      observaciones: p.observaciones || "",
      estado: p.estado,
      fotos_evidencia: p.fotos_evidencia || [],
    });
  };

  const handleSubirFotoEnEdicion = async (files: FileList | null) => {
    if (!files || files.length === 0 || !editForm) return;
    setSubiendoFotoEdit(true);
    try {
      const nuevasUrls: string[] = [];
      for (const f of Array.from(files)) {
        const url = await subirFotoCloudinary(f);
        nuevasUrls.push(url);
      }
      setEditForm({
        ...editForm,
        fotos_evidencia: [...editForm.fotos_evidencia, ...nuevasUrls],
      });
      toast.success(`📸 ${nuevasUrls.length} foto(s) agregada(s)`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSubiendoFotoEdit(false);
    }
  };

  const guardarEdicionFila = async (id: number) => {
    if (!editForm) return;
    try {
      await actualizarItemPlanDiario({
        id,
        consignatarioNombre: editForm.consignatario_nombre,
        lineaTransporte: editForm.linea_transporte || null,
        cantidadUnidades: Number(editForm.cantidad_unidades) || 1,
        tipoUnidad: editForm.tipo_unidad,
        materialDescripcion: editForm.material_descripcion,
        familiasMaterial: editForm.familias_material,
        nivelPatioPct: editForm.nivel_patio_pct,
        horaObjetivo: editForm.hora_objetivo || null,
        observaciones: editForm.observaciones || null,
        estado: editForm.estado,
        fotosEvidencia: editForm.fotos_evidencia,
      });
      toast.success("✅ Partida actualizada correctamente");
      setEditandoId(null);
      setEditForm(null);
      await cargarTodo();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleEnviarCorreoPlan = async () => {
    if (planes.length === 0) {
      toast.error("No hay partidas programadas para esta fecha");
      return;
    }
    setEnviandoCorreo(true);
    try {
      const destinatarios = await listarCorreosPlan();
      if (destinatarios.length === 0) {
        toast.error("Configura primero los destinatarios en Configuración → Correos del Plan Diario");
        return;
      }
      if (!APPS_SCRIPT_URL) {
        toast.error("Falta configurar VITE_SCRAP_APPS_SCRIPT_URL en .env");
        return;
      }

      const formData = new URLSearchParams();
      formData.append("tipo", "PLAN_DIARIO");
      formData.append("fechaPlan", fechaFiltro);
      formData.append("correos", JSON.stringify(destinatarios.map((d) => d.correo)));
      formData.append("partidas", JSON.stringify(planes));
      if (usuarioEmail) formData.append("usuario", usuarioEmail);

      const res = await fetch(APPS_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formData.toString(),
      });

      if (!res.ok) throw new Error("El servidor de correo respondió con error");

      await marcarPlanCorreoEnviado(planes.map((p) => p.id));
      toast.success(`📧 Plan del ${fechaFiltro} enviado a ${destinatarios.length} destinatario(s)`);
      await cargarTodo();
    } catch (e: any) {
      toast.error("No se pudo enviar el correo del plan: " + e.message);
    } finally {
      setEnviandoCorreo(false);
    }
  };

  const rankingProveedores = useMemo(() => {
    const mapa: Record<
      string,
      {
        proveedor: string;
        unidadesProgramadas: number;
        unidadesCumplidas: number;
        kgReales: number;
        ticketsPesados: number;
      }
    > = {};

    todosPlanesMes.forEach((p) => {
      const key = p.consignatario_nombre || "Sin proveedor";
      if (!mapa[key]) {
        mapa[key] = {
          proveedor: key,
          unidadesProgramadas: 0,
          unidadesCumplidas: 0,
          kgReales: 0,
          ticketsPesados: 0,
        };
      }
      const cantU = Number(p.cantidad_unidades) || 1;
      if (p.estado !== "CANCELADO") {
        mapa[key].unidadesProgramadas += cantU;
      }
      if (p.estado === "CUMPLIDO") {
        mapa[key].unidadesCumplidas += cantU;
      }
      if (p.estado === "PARCIAL") {
        mapa[key].unidadesCumplidas += cantU * 0.5;
      }
    });

    remisiones.forEach((r) => {
      const key = r.consignatario_nombre || "Sin proveedor";
      if (!mapa[key]) {
        mapa[key] = {
          proveedor: key,
          unidadesProgramadas: 0,
          unidadesCumplidas: 0,
          kgReales: 0,
          ticketsPesados: 0,
        };
      }
      mapa[key].kgReales += Number(r.peso_neto_total) || 0;
    });

    ticketsBascula.forEach((t) => {
      const key = t.consignatario_nombre || "Sin proveedor";
      if (mapa[key]) mapa[key].ticketsPesados += 1;
    });

    return Object.values(mapa)
      .map((item) => {
        const pct =
          item.unidadesProgramadas > 0
            ? Math.round((item.unidadesCumplidas / item.unidadesProgramadas) * 100)
            : item.kgReales > 0
            ? 100
            : 0;
        return { ...item, pct };
      })
      .sort((a, b) => b.unidadesProgramadas - a.unidadesProgramadas);
  }, [todosPlanesMes, remisiones, ticketsBascula]);

  return (
    <div className="space-y-6">
      {alertaHoraLimite && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-xl flex items-center gap-3 text-amber-900 text-sm font-semibold">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>{alertaHoraLimite}</span>
        </div>
      )}

      {/* INDICADOR DE DATASET ML (ALIMENTACIÓN DE DATOS LIMPIOS) */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/20 text-indigo-300 rounded-xl">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
              Alimentación Dataset Machine Learning (Meta: 60 días limpios)
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              Llevas <b>{estadisticasML.diasUnicos} día(s)</b> registrados ({estadisticasML.registrosLimpios} partidas normalizadas).
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-36 h-2.5 bg-slate-700 rounded-full overflow-hidden">
            <div className="h-full bg-indigo-400 rounded-full" style={{ width: `${estadisticasML.progresoPct}%` }} />
          </div>
          <span className="text-xs font-extrabold text-indigo-300">{estadisticasML.progresoPct}%</span>
          <button
            type="button"
            onClick={aplicarSugerenciaInteligente}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition"
          >
            <Sparkles className="w-3.5 h-3.5" /> Sugerencia Base
          </button>
        </div>
      </div>

      {/* CABECERA */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-amber-100 text-amber-700 rounded-xl">
            <CalendarClock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Plan Diario de Unidades y Retiros (Corte 4:00 PM)</h2>
            <p className="text-xs text-slate-500">
              Solicita góndolas o camionetas con etiquetas limpias, nivel de patio y fotos de evidencia.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFechaFiltro(hoyISO())}
            className={`px-3 py-2 rounded-lg text-xs font-bold border ${
              fechaFiltro === hoyISO() ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-300"
            }`}
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => setFechaFiltro(mananaISO())}
            className={`px-3 py-2 rounded-lg text-xs font-bold border ${
              fechaFiltro === mananaISO() ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-300"
            }`}
          >
            Mañana
          </button>
          <input
            type="date"
            value={fechaFiltro}
            onChange={(e) => setFechaFiltro(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-semibold"
          />
          <button
            type="button"
            onClick={handleEnviarCorreoPlan}
            disabled={enviandoCorreo || planes.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white font-bold text-sm rounded-lg hover:bg-amber-700 disabled:opacity-50 shadow-sm"
          >
            {enviandoCorreo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Enviar Plan por Correo
          </button>
        </div>
      </div>

      {/* FORMULARIO MULTI-LÍNEA CON DATOS LIMPIOS ML */}
      <form onSubmit={handleGuardarLotePlan} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            ➕ Programar Unidades para el {fechaFiltro}
          </h3>
          <button
            type="button"
            onClick={agregarLineaBorrador}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 shadow-xs"
          >
            <Plus className="w-4 h-4" /> Agregar otra línea
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Proveedor / Consignatario *</label>
            <select
              value={consignatarioNombre}
              onChange={(e) => setConsignatarioNombre(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold"
            >
              {consignatarios.map((c) => (
                <option key={c.id} value={c.nombre}>
                  {c.nombre}
                </option>
              ))}
              {consignatarios.length === 0 && (
                <option value="Residuos Industriales Mexicanos SA de CV">Residuos Industriales Mexicanos SA de CV</option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Línea de Transporte</label>
            <select
              value={lineaTransporte}
              onChange={(e) => setLineaTransporte(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {lineasTransporte.map((l) => (
                <option key={l.id} value={l.nombre}>
                  {l.nombre}
                </option>
              ))}
              {lineasTransporte.length === 0 && <option value="Reciclados del puerto">Reciclados del puerto</option>}
            </select>
          </div>
        </div>

        <div className="space-y-3">
          {lineasBorrador.map((linea, idx) => (
            <div key={linea.id_temp} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-amber-600" /> Solicitud #{idx + 1}
                </span>
                {lineasBorrador.length > 1 && (
                  <button
                    type="button"
                    onClick={() => eliminarLineaBorrador(idx)}
                    className="text-xs text-red-600 hover:bg-red-50 px-2 py-1 rounded flex items-center gap-1 font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Quitar línea
                  </button>
                )}
              </div>

              {/* Selección directa desde tu Catálogo de Materiales (scrap_materiales) */}
              <div>
                <label className="block text-[11px] font-bold text-indigo-900 mb-1.5">
                  Materiales del Catálogo * <span className="font-normal text-slate-500">(selecciona 1 o varios; llena automático el detalle)</span>
                </label>
                {catalogoMateriales.length === 0 ? (
                  <p className="text-xs text-amber-700">No hay materiales activos en el catálogo. Escribe el detalle abajo.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1.5 bg-white rounded-lg border border-slate-200">
                    {catalogoMateriales.map((mat) => {
                      const etiqueta = mat.nombre_comun.trim().toUpperCase();
                      const activo = linea.familias_material.includes(etiqueta);
                      return (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => toggleFamiliaBorrador(idx, etiqueta)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                            activo
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                              : "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100"
                          }`}
                          title={`Código: ${mat.codigo}`}
                        >
                          {activo ? "✓ " : "+ "}
                          <span className="font-mono text-[10px] opacity-75 mr-1">[{mat.codigo}]</span>
                          {mat.nombre_comun}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Cant. Unidades *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={linea.cantidad_unidades}
                    onChange={(e) => actualizarLineaBorrador(idx, "cantidad_unidades", e.target.value)}
                    className="w-full px-3 py-2 text-sm font-extrabold text-center border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Tipo de Unidad *</label>
                  <input
                    list={`tipos-unidad-${idx}`}
                    value={linea.tipo_unidad}
                    onChange={(e) => actualizarLineaBorrador(idx, "tipo_unidad", e.target.value.toUpperCase())}
                    placeholder="Ej. GÓNDOLA"
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white uppercase"
                  />
                  <datalist id={`tipos-unidad-${idx}`}>
                    {TIPOS_UNIDAD_SUGERIDOS.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Detalle / Descripción *</label>
                  <input
                    type="text"
                    value={linea.material_descripcion}
                    onChange={(e) => actualizarLineaBorrador(idx, "material_descripcion", e.target.value)}
                    placeholder="Ej. Contaminado, metalizado y PCR"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-indigo-900 mb-1">Nivel en Patio</label>
                  <select
                    value={linea.nivel_patio_pct}
                    onChange={(e) => actualizarLineaBorrador(idx, "nivel_patio_pct", Number(e.target.value))}
                    className="w-full px-2 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                  >
                    {NIVELES_PATIO.map((n) => (
                      <option key={n.valor} value={n.valor}>
                        {n.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Llegada Planta *</label>
                  <input
                    type="time"
                    value={linea.hora_objetivo}
                    onChange={(e) => actualizarLineaBorrador(idx, "hora_objetivo", e.target.value)}
                    className="w-full px-2.5 py-2 text-sm font-mono font-bold border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between pt-1">
                <input
                  type="text"
                  value={linea.observaciones}
                  onChange={(e) => actualizarLineaBorrador(idx, "observaciones", e.target.value)}
                  placeholder="Observaciones de esta carga (opcional)..."
                  className="w-full sm:flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                />

                <div className="flex items-center gap-2 flex-wrap">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100">
                    <Camera className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Adjuntar Fotos Evidencia ({linea.archivos.length})</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => handleAgregarFotosBorrador(idx, e.target.files)}
                    />
                  </label>

                  {linea.previews.map((src, fIdx) => (
                    <div key={fIdx} className="relative group">
                      <img src={src} alt="Evidencia" className="w-9 h-9 object-cover rounded border border-slate-300" />
                      <button
                        type="button"
                        onClick={() => quitarFotoBorrador(idx, fIdx)}
                        className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full p-0.5 shadow"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-between items-center pt-2">
          <button
            type="button"
            onClick={agregarLineaBorrador}
            className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Añadir otra línea de unidades
          </button>

          <button
            type="submit"
            disabled={guardandoPlan}
            className="flex items-center gap-2 px-6 py-2.5 bg-slate-900 text-white font-bold text-sm rounded-xl hover:bg-slate-800 disabled:opacity-50 shadow-sm"
          >
            {guardandoPlan ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Guardar {lineasBorrador.length} Línea(s) en el Plan
          </button>
        </div>
      </form>

      {/* TABLA DEL PLAN DEL DÍA */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <h3 className="text-sm font-bold text-slate-800">
            📋 Programa de Salidas del {fechaFiltro} ({planes.reduce((acc, p) => acc + (p.cantidad_unidades || 1), 0)} unidades en {planes.length} partidas)
          </h3>
          {planes.length > 0 && (
            <span
              className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                planes.every((p) => p.correo_enviado)
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {planes.every((p) => p.correo_enviado) ? "✅ Notificado por Correo" : "⏳ Sin Notificar"}
            </span>
          )}
        </div>

        {cargando ? (
          <div className="p-8 text-center text-slate-400">Cargando plan...</div>
        ) : planes.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">No hay unidades programadas para {fechaFiltro}.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                <tr>
                  <th className="p-3">Llegada Planta</th>
                  <th className="p-3">Proveedor</th>
                  <th className="p-3">Unidades Solicitadas</th>
                  <th className="p-3">Material / Etiquetas ML</th>
                  <th className="p-3 text-center">Evidencias</th>
                  <th className="p-3 text-center">Cumplimiento</th>
                  <th className="p-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {planes.map((p) => {
                  const enEdicion = editandoId === p.id && editForm !== null;

                  if (enEdicion) {
                    return (
                      <tr key={p.id} className="bg-amber-50/60">
                        <td className="p-2">
                          <input
                            type="time"
                            value={editForm.hora_objetivo}
                            onChange={(e) => setEditForm({ ...editForm, hora_objetivo: e.target.value })}
                            className="px-2 py-1 border border-slate-300 rounded bg-white font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={editForm.consignatario_nombre}
                            onChange={(e) => setEditForm({ ...editForm, consignatario_nombre: e.target.value })}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white font-semibold"
                          />
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1">
                            <input
                              type="number"
                              min="1"
                              value={editForm.cantidad_unidades}
                              onChange={(e) => setEditForm({ ...editForm, cantidad_unidades: e.target.value })}
                              className="w-14 px-2 py-1 border border-slate-300 rounded bg-white font-bold text-center"
                            />
                            <input
                              type="text"
                              value={editForm.tipo_unidad}
                              onChange={(e) => setEditForm({ ...editForm, tipo_unidad: e.target.value.toUpperCase() })}
                              className="w-36 px-2 py-1 border border-slate-300 rounded bg-white uppercase"
                            />
                          </div>
                        </td>
                        <td className="p-2 space-y-1">
                          <input
                            type="text"
                            value={editForm.material_descripcion}
                            onChange={(e) => setEditForm({ ...editForm, material_descripcion: e.target.value })}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                          />
                          <select
                            value={editForm.nivel_patio_pct}
                            onChange={(e) => setEditForm({ ...editForm, nivel_patio_pct: Number(e.target.value) })}
                            className="px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                          >
                            {NIVELES_PATIO.map((n) => (
                              <option key={n.valor} value={n.valor}>
                                Patio: {n.etiqueta}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2 text-center">
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-bold">
                            {subiendoFotoEdit ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3 text-emerald-600" />}
                            +{editForm.fotos_evidencia.length}
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              className="hidden"
                              onChange={(e) => handleSubirFotoEnEdicion(e.target.files)}
                            />
                          </label>
                        </td>
                        <td className="p-2 text-center">
                          <select
                            value={editForm.estado}
                            onChange={(e) => setEditForm({ ...editForm, estado: e.target.value as PlanDiarioItem["estado"] })}
                            className="px-2 py-1 border border-slate-300 rounded bg-white font-bold"
                          >
                            <option value="PROGRAMADO">⏳ Programado</option>
                            <option value="CUMPLIDO">✅ Cumplido</option>
                            <option value="PARCIAL">⚠️ Parcial</option>
                            <option value="CANCELADO">❌ Incumplido</option>
                          </select>
                        </td>
                        <td className="p-2 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => guardarEdicionFila(p.id)}
                              className="p-1.5 bg-emerald-600 text-white rounded hover:bg-emerald-700"
                              title="Guardar cambios"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditandoId(null);
                                setEditForm(null);
                              }}
                              className="p-1.5 bg-slate-200 text-slate-700 rounded hover:bg-slate-300"
                              title="Cancelar"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  const fotos = p.fotos_evidencia || [];
                  const fams = p.familias_material || [];

                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono font-bold text-slate-800">{p.hora_objetivo || "—"}</td>
                      <td className="p-3">
                        <div className="font-bold text-slate-800">{p.consignatario_nombre}</div>
                        {p.linea_transporte && <div className="text-[11px] text-slate-500">{p.linea_transporte}</div>}
                      </td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white font-extrabold">
                          {p.cantidad_unidades || 1} × {p.tipo_unidad || "UNIDAD"}
                        </span>
                        <div className="text-[10px] text-indigo-700 font-bold mt-1">
                          Patio: {p.nivel_patio_pct ?? 50}%
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-800">{p.material_descripcion}</div>
                        {fams.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {fams.map((f) => (
                              <span key={f} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[10px] font-bold">
                                {f}
                              </span>
                            ))}
                          </div>
                        )}
                        {p.observaciones && <div className="text-[11px] text-slate-500 mt-0.5">{p.observaciones}</div>}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {fotos.length > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setGaleriaModal({
                                  titulo: `${p.cantidad_unidades} ${p.tipo_unidad} — ${p.material_descripcion}`,
                                  fotos,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-lg font-bold hover:bg-emerald-100"
                            >
                              <ImageIcon className="w-3.5 h-3.5" /> {fotos.length} foto(s)
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px]">Sin fotos</span>
                          )}
                          <label
                            className="cursor-pointer p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600"
                            title="Subir foto de evidencia a esta partida"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              className="hidden"
                              onChange={async (e) => {
                                const files = e.target.files;
                                if (!files || files.length === 0) return;
                                toast.loading("Subiendo evidencia...", { id: "foto-rapida" });
                                try {
                                  const nuevas: string[] = [];
                                  for (const f of Array.from(files)) {
                                    nuevas.push(await subirFotoCloudinary(f));
                                  }
                                  await actualizarItemPlanDiario({
                                    id: p.id,
                                    consignatarioNombre: p.consignatario_nombre,
                                    lineaTransporte: p.linea_transporte,
                                    cantidadUnidades: p.cantidad_unidades || 1,
                                    tipoUnidad: p.tipo_unidad || "GÓNDOLA",
                                    materialDescripcion: p.material_descripcion,
                                    familiasMaterial: p.familias_material || [],
                                    nivelPatioPct: p.nivel_patio_pct ?? 50,
                                    horaObjetivo: p.hora_objetivo,
                                    observaciones: p.observaciones,
                                    estado: p.estado,
                                    fotosEvidencia: [...fotos, ...nuevas],
                                  });
                                  toast.dismiss("foto-rapida");
                                  toast.success("📸 Evidencia guardada");
                                  await cargarTodo();
                                } catch (err: any) {
                                  toast.dismiss("foto-rapida");
                                  toast.error(err.message);
                                }
                              }}
                            />
                          </label>
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <select
                          value={p.estado}
                          onChange={async (e) => {
                            await actualizarEstadoPlanDiario(p.id, e.target.value as PlanDiarioItem["estado"]);
                            toast.success("Estado actualizado");
                            await cargarTodo();
                          }}
                          className={`px-2 py-1 rounded-lg font-bold text-xs border outline-none ${
                            p.estado === "CUMPLIDO"
                              ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                              : p.estado === "PARCIAL"
                              ? "bg-amber-100 text-amber-800 border-amber-300"
                              : p.estado === "CANCELADO"
                              ? "bg-red-100 text-red-800 border-red-300"
                              : "bg-blue-50 text-blue-800 border-blue-200"
                          }`}
                        >
                          <option value="PROGRAMADO">⏳ Programado</option>
                          <option value="CUMPLIDO">✅ Cumplido</option>
                          <option value="PARCIAL">⚠️ Parcial</option>
                          <option value="CANCELADO">❌ Incumplido</option>
                        </select>
                        {p.remision_no_cumplida && (
                          <div className="text-[10px] font-mono text-emerald-700 mt-1">Folio: {p.remision_no_cumplida}</div>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => iniciarEdicion(p)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                            title="Editar partida"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await eliminarItemPlanDiario(p.id);
                              toast.success("Partida eliminada");
                              await cargarTodo();
                            }}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                            title="Eliminar del plan"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* RANKING DE CUMPLIMIENTO POR PROVEEDOR */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Award className="w-5 h-5 text-emerald-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">Control Real de Cumplimiento por Proveedor (Últimos 60 días)</h3>
            <p className="text-xs text-slate-500">
              Mide unidades solicitadas vs. unidades cumplidas, tickets pesados en báscula y kilogramos retirados.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
              <tr>
                <th className="p-3">Proveedor / Consignatario</th>
                <th className="p-3 text-center">Unidades Pedidas</th>
                <th className="p-3 text-center">Unidades Cumplidas</th>
                <th className="p-3 text-center">Tickets Báscula</th>
                <th className="p-3 text-right">Kg Retirados (Real)</th>
                <th className="p-3 w-48">% Cumplimiento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rankingProveedores.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    Aún no hay registros suficientes en los últimos 60 días.
                  </td>
                </tr>
              ) : (
                rankingProveedores.map((prov) => (
                  <tr key={prov.proveedor} className="hover:bg-slate-50">
                    <td className="p-3 font-bold text-slate-800">{prov.proveedor}</td>
                    <td className="p-3 text-center font-bold text-slate-700">{prov.unidadesProgramadas}</td>
                    <td className="p-3 text-center font-bold text-emerald-700">{prov.unidadesCumplidas}</td>
                    <td className="p-3 text-center text-slate-600">{prov.ticketsPesados}</td>
                    <td className="p-3 text-right font-bold text-slate-800">
                      {prov.kgReales.toLocaleString("es-MX", { minimumFractionDigits: 2 })} Kg
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              prov.pct >= 90 ? "bg-emerald-500" : prov.pct >= 70 ? "bg-amber-500" : "bg-red-500"
                            }`}
                            style={{ width: `${Math.min(100, prov.pct)}%` }}
                          />
                        </div>
                        <span
                          className={`font-extrabold w-10 text-right ${
                            prov.pct >= 90 ? "text-emerald-700" : prov.pct >= 70 ? "text-amber-700" : "text-red-600"
                          }`}
                        >
                          {prov.pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL GALERÍA DE EVIDENCIAS */}
      {galeriaModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setGaleriaModal(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <h4 className="font-bold text-sm truncate pr-4">📸 Evidencias: {galeriaModal.titulo}</h4>
              <button onClick={() => setGaleriaModal(null)} className="p-1 hover:bg-slate-800 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-100">
              {galeriaModal.fotos.map((url, idx) => (
                <a
                  key={idx}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="block bg-white rounded-xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-md transition"
                >
                  <img src={url} alt={`Evidencia ${idx + 1}`} className="w-full h-64 object-cover" />
                  <div className="p-2 text-center text-xs font-bold text-blue-600">Abrir imagen completa #{idx + 1}</div>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}