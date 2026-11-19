import { useState, useEffect, useMemo } from "react";
import {
  Scale,
  Plus,
  Trash2,
  Camera,
  CheckCircle2,
  Loader2,
  Upload,
  BarChart3,
  History,
  FilePlus2,
  Search,
  Image as ImageIcon,
  Pencil,
  Check,
  X,
  Truck,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { Consignatario, PlanDiarioItem, RemisionHistorial, TicketBascula } from "./types";
import {
  listarConsignatarios,
  crearTicketsBasculaLote,
  listarTodosTicketsBascula,
  listarPlanDiario,
  listarRemisionesHistorial,
  actualizarTicketBasculaPendiente,
} from "./services/scrapService";

interface TicketItemForm {
  id_temp: string;
  ticket_no: string;
  peso_neto: string;
  peso_bruto: string;
  archivo: File | null;
  preview: string;
}

type TabPortal = "captura" | "cumplimiento" | "historial";

function crearTicketVacio(): TicketItemForm {
  return {
    id_temp: String(Date.now() + Math.random()),
    ticket_no: "",
    peso_neto: "",
    peso_bruto: "",
    archivo: null,
    preview: "",
  };
}

function hoyISO(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
}

async function comprimirImagen(file: File): Promise<Blob> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.src = ev.target?.result as string;
      img.onload = () => {
        const MAX = 1200;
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
        canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.78);
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

async function subirFotoCloudinary(file: File, ticketNo: string): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

  if (!cloudName || !uploadPreset) {
    throw new Error("Falta configuración de Cloudinary en el sistema");
  }

  const optimizada = await comprimirImagen(file);
  const formData = new FormData();
  formData.append("file", optimizada, `ticket_${ticketNo}.jpg`);
  formData.append("upload_preset", uploadPreset);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error("No se pudo subir la foto del ticket " + ticketNo);
  const data = await res.json();
  return data.secure_url;
}

export function PaginaBasculaScrapPublica() {
  const [tab, setTab] = useState<TabPortal>("captura");

  // Estados captura
  const [consignatarios, setConsignatarios] = useState<Consignatario[]>([]);
  const [proveedor, setProveedor] = useState("Residuos Industriales Mexicanos SA de CV");
  const [proveedorOtro, setProveedorOtro] = useState("");
  const [placas, setPlacas] = useState("");
  const [cajaNo, setCajaNo] = useState("");
  const [conductor, setConductor] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [tickets, setTickets] = useState<TicketItemForm[]>([crearTicketVacio()]);
  const [enviando, setEnviando] = useState(false);
  const [enviadoOk, setEnviadoOk] = useState(false);

  // Estados historial y gráficas
  const [historialTickets, setHistorialTickets] = useState<(TicketBascula & { corregido_en_remision?: boolean; peso_neto_original?: number })[]>([]);
  const [planesRecientes, setPlanesRecientes] = useState<PlanDiarioItem[]>([]);
  const [remisionesRecientes, setRemisionesRecientes] = useState<RemisionHistorial[]>([]);
  const [cargandoDatos, setCargandoDatos] = useState(false);
  const [busquedaHistorial, setBusquedaHistorial] = useState("");
  const [fechaDashboard, setFechaDashboard] = useState<string>(hoyISO());

  // Edición de ticket pendiente
  const [editId, setEditId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({
    consignatario_nombre: "",
    placas_caja: "",
    ticket_no: "",
    peso_neto: "",
    peso_bruto: "",
  });

  const cargarDatosTablero = async () => {
    setCargandoDatos(true);
    try {
      const hace20 = new Date();
      hace20.setDate(hace20.getDate() - 20);
      const desde = hace20.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

      const [hist, planes, rems] = await Promise.all([
        listarTodosTicketsBascula(250),
        listarPlanDiario(desde),
        listarRemisionesHistorial(200),
      ]);
      setHistorialTickets(hist);
      setPlanesRecientes(planes);
      setRemisionesRecientes(rems);
    } catch {
      // silencioso
    } finally {
      setCargandoDatos(false);
    }
  };

  useEffect(() => {
    listarConsignatarios()
      .then((lista) => {
        setConsignatarios(lista);
        if (lista.length > 0) setProveedor(lista[0].nombre);
      })
      .catch(() => {});
    void cargarDatosTablero();
  }, []);

  const actualizarTicket = (idx: number, campo: keyof TicketItemForm, valor: any) => {
    setTickets((prev) => {
      const copia = [...prev];
      copia[idx] = { ...copia[idx], [campo]: valor };
      return copia;
    });
  };

  const handleFoto = (idx: number, file: File | null) => {
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setTickets((prev) => {
      const copia = [...prev];
      copia[idx] = { ...copia[idx], archivo: file, preview };
      return copia;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const proveedorFinal = proveedor === "__OTRO__" ? proveedorOtro.trim() : proveedor.trim();

    if (!proveedorFinal) {
      toast.error("Selecciona o escribe el proveedor");
      return;
    }
    if (!placas.trim()) {
      toast.error("Ingresa las placas de la unidad");
      return;
    }

    for (let i = 0; i < tickets.length; i++) {
      const t = tickets[i];
      if (!t.ticket_no.trim()) {
        toast.error(`Falta el número de ticket en la fila ${i + 1}`);
        return;
      }
      const neto = Number(t.peso_neto);
      const bruto = Number(t.peso_bruto);
      if (!neto || neto <= 0 || !bruto || bruto < neto) {
        toast.error(`Revisa los pesos Neto y Bruto del ticket #${t.ticket_no}`);
        return;
      }
      if (!t.archivo) {
        toast.error(`Adjunta la foto del ticket #${t.ticket_no}`);
        return;
      }
    }

    setEnviando(true);
    try {
      const loteViaje = `VIAJE-${Date.now()}`;
      const fechaHoy = hoyISO();

      const registrosParaGuardar = [];
      for (const t of tickets) {
        const fotoUrl = await subirFotoCloudinary(t.archivo!, t.ticket_no.trim());
        registrosParaGuardar.push({
          lote_viaje: loteViaje,
          fecha_pesaje: fechaHoy,
          consignatario_nombre: proveedorFinal,
          placas_caja: placas.trim().toUpperCase(),
          caja_no: cajaNo.trim().toUpperCase() || null,
          conductor: conductor.trim().toUpperCase() || null,
          ticket_no: t.ticket_no.trim().toUpperCase(),
          peso_neto: Number(t.peso_neto),
          peso_bruto: Number(t.peso_bruto),
          foto_url: fotoUrl,
          observaciones: observaciones.trim() || null,
        });
      }

      await crearTicketsBasculaLote(registrosParaGuardar);
      setEnviadoOk(true);
      toast.success("✅ Tickets y evidencias enviados correctamente");
      void cargarDatosTablero();
    } catch (e: any) {
      toast.error("Error al enviar: " + e.message);
    } finally {
      setEnviando(false);
    }
  };

  // --- CÁLCULOS PARA GRÁFICAS DE CUMPLIMIENTO Y KG RETIRADOS ---
  const planesDelDiaSeleccionado = useMemo(
    () => planesRecientes.filter((p) => p.fecha_plan === fechaDashboard),
    [planesRecientes, fechaDashboard]
  );

  const serieUltimos10Dias = useMemo(() => {
    const dias: {
      fecha: string;
      etiqueta: string;
      unidadesPedidas: number;
      unidadesCumplidas: number;
      kgRetirados: number;
      pctCumplimiento: number;
    }[] = [];

    for (let i = 9; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
      const etiqueta = d.toLocaleDateString("es-MX", { day: "2-digit", month: "short", timeZone: "America/Mexico_City" });

      const planesDia = planesRecientes.filter((p) => p.fecha_plan === iso && p.estado !== "CANCELADO");
      const unidadesPedidas = planesDia.reduce((s, p) => s + (Number(p.cantidad_unidades) || 1), 0);
      const unidadesCumplidas = planesDia.reduce((s, p) => {
        const u = Number(p.cantidad_unidades) || 1;
        if (p.estado === "CUMPLIDO") return s + u;
        if (p.estado === "PARCIAL") return s + u * 0.5;
        return s;
      }, 0);

      // Kg retirados: remisiones del día + tickets pendientes del día aún sin remisionar
      const kgRemisiones = remisionesRecientes
        .filter((r) => new Date(r.creado_en).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }) === iso)
        .reduce((s, r) => s + (Number(r.peso_neto_total) || 0), 0);

      const kgTicketsPendientes = historialTickets
        .filter((t) => t.fecha_pesaje === iso && t.estado === "PENDIENTE")
        .reduce((s, t) => s + (Number(t.peso_neto) || 0), 0);

      const kgRetirados = kgRemisiones + kgTicketsPendientes;
      const pctCumplimiento =
        unidadesPedidas > 0 ? Math.round((unidadesCumplidas / unidadesPedidas) * 100) : kgRetirados > 0 ? 100 : 0;

      dias.push({
        fecha: iso,
        etiqueta,
        unidadesPedidas,
        unidadesCumplidas,
        kgRetirados,
        pctCumplimiento,
      });
    }
    return dias;
  }, [planesRecientes, remisionesRecientes, historialTickets]);

  const maxKgSerie = useMemo(
    () => Math.max(1000, ...serieUltimos10Dias.map((d) => d.kgRetirados)),
    [serieUltimos10Dias]
  );

  const resumenKpis = useMemo(() => {
    const pedidasHoy = planesDelDiaSeleccionado
      .filter((p) => p.estado !== "CANCELADO")
      .reduce((s, p) => s + (Number(p.cantidad_unidades) || 1), 0);
    const cumplidasHoy = planesDelDiaSeleccionado.reduce((s, p) => {
      const u = Number(p.cantidad_unidades) || 1;
      if (p.estado === "CUMPLIDO") return s + u;
      if (p.estado === "PARCIAL") return s + u * 0.5;
      return s;
    }, 0);
    const pctHoy = pedidasHoy > 0 ? Math.round((cumplidasHoy / pedidasHoy) * 100) : 0;

    const kgTotal10d = serieUltimos10Dias.reduce((s, d) => s + d.kgRetirados, 0);
    const kgHoy = serieUltimos10Dias.find((d) => d.fecha === fechaDashboard)?.kgRetirados || 0;

    return { pedidasHoy, cumplidasHoy, pctHoy, kgTotal10d, kgHoy };
  }, [planesDelDiaSeleccionado, serieUltimos10Dias, fechaDashboard]);

  const historialFiltrado = useMemo(() => {
    const q = busquedaHistorial.trim().toLowerCase();
    if (!q) return historialTickets;
    return historialTickets.filter(
      (t) =>
        t.ticket_no.toLowerCase().includes(q) ||
        t.placas_caja.toLowerCase().includes(q) ||
        t.consignatario_nombre.toLowerCase().includes(q) ||
        (t.remision_no || "").toLowerCase().includes(q)
    );
  }, [historialTickets, busquedaHistorial]);

  return (
    <div className="min-h-screen bg-slate-100 py-5 px-3 sm:px-6 pb-16">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* ENCABEZADO + NAVEGACIÓN */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-xl shrink-0">
              <Scale className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold">Portal de Báscula y Cumplimiento — Scrap FlexFilm</h1>
              <p className="text-xs text-slate-300">
                Captura de tickets con foto, avance diario del plan de retiro y consulta de historial.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTab("captura");
                setEnviadoOk(false);
              }}
              className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
                tab === "captura" ? "bg-emerald-600 text-white shadow" : "text-slate-300 hover:text-white"
              }`}
            >
              <FilePlus2 className="w-4 h-4" /> Subir Ticket
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("cumplimiento");
                void cargarDatosTablero();
              }}
              className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
                tab === "cumplimiento" ? "bg-amber-600 text-white shadow" : "text-slate-300 hover:text-white"
              }`}
            >
              <BarChart3 className="w-4 h-4" /> Cumplimiento
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("historial");
                void cargarDatosTablero();
              }}
              className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition ${
                tab === "historial" ? "bg-blue-600 text-white shadow" : "text-slate-300 hover:text-white"
              }`}
            >
              <History className="w-4 h-4" /> Historial ({historialTickets.length})
            </button>
          </div>
        </div>

        {/* =========================================================
            PESTAÑA 1: CAPTURA DE TICKETS
           ========================================================= */}
        {tab === "captura" && (
          <>
            {enviadoOk ? (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center space-y-4">
                <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto" />
                <h2 className="text-2xl font-bold text-slate-900">¡Tickets Registrados!</h2>
                <p className="text-sm text-slate-600">
                  Se enviaron <b>{tickets.length} ticket(s)</b> con sus fotos y pesos al sistema de Scrap.
                </p>
                <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTickets([crearTicketVacio()]);
                      setPlacas("");
                      setCajaNo("");
                      setObservaciones("");
                      setEnviadoOk(false);
                    }}
                    className="px-6 py-3 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800"
                  >
                    Registrar Otro Viaje / Ticket
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("historial")}
                    className="px-6 py-3 bg-blue-50 text-blue-700 border border-blue-200 font-bold rounded-xl hover:bg-blue-100"
                  >
                    Ver en Historial
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                  <h2 className="text-xs font-bold uppercase text-slate-400 tracking-wider">1. Datos de la Unidad y Proveedor</h2>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Proveedor / Consignatario *</label>
                    <select
                      value={proveedor}
                      onChange={(e) => setProveedor(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white"
                    >
                      {consignatarios.map((c) => (
                        <option key={c.id} value={c.nombre}>
                          {c.nombre}
                        </option>
                      ))}
                      {consignatarios.length === 0 && (
                        <option value="Residuos Industriales Mexicanos SA de CV">Residuos Industriales Mexicanos SA de CV</option>
                      )}
                      <option value="__OTRO__">Otro proveedor...</option>
                    </select>
                    {proveedor === "__OTRO__" && (
                      <input
                        type="text"
                        value={proveedorOtro}
                        onChange={(e) => setProveedorOtro(e.target.value)}
                        placeholder="Escribe el nombre del proveedor"
                        className="mt-2 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Placas *</label>
                      <input
                        type="text"
                        value={placas}
                        onChange={(e) => setPlacas(e.target.value.toUpperCase())}
                        placeholder="Ej. 2WP009A"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">No. Caja (opcional)</label>
                      <input
                        type="text"
                        value={cajaNo}
                        onChange={(e) => setCajaNo(e.target.value.toUpperCase())}
                        placeholder="Ej. 1"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Chofer (opcional)</label>
                      <input
                        type="text"
                        value={conductor}
                        onChange={(e) => setConductor(e.target.value.toUpperCase())}
                        placeholder="Nombre del chofer"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                      2. Tickets de Báscula ({tickets.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTickets((prev) => [...prev, crearTicketVacio()])}
                      className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700"
                    >
                      <Plus className="w-4 h-4" /> Agregar Otro Ticket
                    </button>
                  </div>

                  {tickets.map((t, idx) => (
                    <div key={t.id_temp} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-extrabold text-blue-700 uppercase">Ticket #{idx + 1}</span>
                        {tickets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setTickets((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg text-xs flex items-center gap-1"
                          >
                            <Trash2 className="w-4 h-4" /> Quitar
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">No. de Ticket *</label>
                          <input
                            type="text"
                            value={t.ticket_no}
                            onChange={(e) => actualizarTicket(idx, "ticket_no", e.target.value.toUpperCase())}
                            placeholder="Ej. 45890"
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Peso Neto (Kg) *</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={t.peso_neto}
                            onChange={(e) => actualizarTicket(idx, "peso_neto", e.target.value)}
                            placeholder="0.00"
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold text-emerald-700"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Peso Bruto (Kg) *</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={t.peso_bruto}
                            onChange={(e) => actualizarTicket(idx, "peso_bruto", e.target.value)}
                            placeholder="0.00"
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Foto Evidencia del Ticket *</label>
                        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:border-emerald-500 hover:bg-emerald-50/30 transition">
                          {t.preview ? (
                            <div className="flex items-center gap-3 w-full">
                              <img src={t.preview} alt="Ticket" className="w-16 h-16 object-cover rounded-lg border" />
                              <div className="text-xs text-emerald-700 font-bold flex-1">
                                ✅ Foto lista ({t.archivo?.name}) — Toca para cambiar
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-slate-600 text-sm font-semibold">
                              <Camera className="w-5 h-5 text-emerald-600" />
                              <span>Tomar foto o seleccionar imagen del ticket</span>
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => handleFoto(idx, e.target.files?.[0] || null)}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Observaciones (opcional)</label>
                  <input
                    type="text"
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    placeholder="Alguna nota sobre el pesaje..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>

                <button
                  type="submit"
                  disabled={enviando}
                  className="w-full py-4 bg-emerald-600 text-white font-extrabold text-base rounded-2xl shadow-lg hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {enviando ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Subiendo fotos y guardando...
                    </>
                  ) : (
                    <>
                      <Upload className="w-5 h-5" /> Enviar {tickets.length} Ticket(s) al Sistema
                    </>
                  )}
                </button>
              </form>
            )}
          </>
        )}

        {/* =========================================================
            PESTAÑA 2: GRÁFICAS DE CUMPLIMIENTO DIARIO Y KG RETIRADOS
           ========================================================= */}
        {tab === "cumplimiento" && (
          <div className="space-y-4">
            {/* Selector de Fecha + KPIs */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Tablero de Cumplimiento Diario</h2>
                  <p className="text-xs text-slate-500">Avance de unidades solicitadas vs. cumplidas y kilogramos retirados.</p>
                </div>
                <input
                  type="date"
                  value={fechaDashboard}
                  onChange={(e) => setFechaDashboard(e.target.value)}
                  className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-bold"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Unidades Pedidas ({fechaDashboard})</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">
                    {resumenKpis.cumplidasHoy} <span className="text-sm font-semibold text-slate-400">/ {resumenKpis.pedidasHoy}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] font-bold text-emerald-700 uppercase">% Cumplimiento Día</div>
                  <div className="text-2xl font-extrabold text-emerald-700 mt-1">{resumenKpis.pctHoy}%</div>
                </div>

                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] font-bold text-blue-700 uppercase">Kg Retirados ({fechaDashboard})</div>
                  <div className="text-xl font-extrabold text-blue-800 mt-1">
                    {resumenKpis.kgHoy.toLocaleString("es-MX", { maximumFractionDigits: 0 })} Kg
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] font-bold text-amber-700 uppercase">Kg Últimos 10 Días</div>
                  <div className="text-xl font-extrabold text-amber-800 mt-1">
                    {resumenKpis.kgTotal10d.toLocaleString("es-MX", { maximumFractionDigits: 0 })} Kg
                  </div>
                </div>
              </div>
            </div>

            {/* Gráficas lado a lado */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* GRÁFICA 1: % CUMPLIMIENTO DIARIO (10 DÍAS) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h3 className="text-sm font-bold text-slate-800 mb-1">📊 Cumplimiento Diario del Plan (Últimos 10 días)</h3>
                <p className="text-[11px] text-slate-500 mb-4">Porcentaje de unidades cumplidas respecto a las programadas por día.</p>

                <div className="h-44 flex items-end gap-2 pt-4 border-b border-slate-200 px-1">
                  {serieUltimos10Dias.map((d) => {
                    const color =
                      d.unidadesPedidas === 0 && d.kgRetirados === 0
                        ? "bg-slate-200"
                        : d.pctCumplimiento >= 90
                        ? "bg-emerald-500"
                        : d.pctCumplimiento >= 60
                        ? "bg-amber-500"
                        : "bg-red-500";
                    return (
                      <div key={d.fecha} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[10px] font-extrabold text-slate-700">
                          {d.unidadesPedidas > 0 ? `${d.pctCumplimiento}%` : "—"}
                        </span>
                        <div className="w-full bg-slate-100 rounded-t-md h-28 flex items-end overflow-hidden">
                          <div
                            className={`w-full rounded-t-md transition-all ${color}`}
                            style={{ height: `${Math.max(d.unidadesPedidas > 0 ? 8 : 2, d.pctCumplimiento)}%` }}
                            title={`${d.fecha}: ${d.unidadesCumplidas}/${d.unidadesPedidas} unidades (${d.pctCumplimiento}%)`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-2 mt-1.5 px-1">
                  {serieUltimos10Dias.map((d) => (
                    <div key={d.fecha} className="flex-1 text-center text-[10px] font-semibold text-slate-500">
                      {d.etiqueta}
                    </div>
                  ))}
                </div>
              </div>

              {/* GRÁFICA 2: KG RETIRADOS POR DÍA (10 DÍAS) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h3 className="text-sm font-bold text-slate-800 mb-1">⚖️ Kilogramos Retirados por Día (Últimos 10 días)</h3>
                <p className="text-[11px] text-slate-500 mb-4">Suma diaria de peso neto retirado (Kg).</p>

                <div className="h-44 flex items-end gap-2 pt-4 border-b border-slate-200 px-1">
                  {serieUltimos10Dias.map((d) => {
                    const alturaPct = Math.round((d.kgRetirados / maxKgSerie) * 100);
                    return (
                      <div key={d.fecha} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[9px] font-extrabold text-blue-700">
                          {d.kgRetirados > 0 ? `${(d.kgRetirados / 1000).toFixed(1)}t` : "0"}
                        </span>
                        <div className="w-full bg-slate-100 rounded-t-md h-28 flex items-end overflow-hidden">
                          <div
                            className="w-full bg-blue-600 rounded-t-md transition-all"
                            style={{ height: `${Math.max(d.kgRetirados > 0 ? 8 : 2, alturaPct)}%` }}
                            title={`${d.fecha}: ${d.kgRetirados.toLocaleString("es-MX")} Kg`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-2 mt-1.5 px-1">
                  {serieUltimos10Dias.map((d) => (
                    <div key={d.fecha} className="flex-1 text-center text-[10px] font-semibold text-slate-500">
                      {d.etiqueta}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* DETALLE DE LO QUE SE CUMPLIÓ Y LO QUE NO EN LA FECHA SELECCIONADA */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-amber-600" /> Detalle del Plan para {fechaDashboard}
                </h3>
                <span className="text-xs font-bold text-slate-500">{planesDelDiaSeleccionado.length} partida(s)</span>
              </div>

              {cargandoDatos ? (
                <div className="p-8 text-center text-slate-400">Cargando avance...</div>
              ) : planesDelDiaSeleccionado.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-sm">No hay unidades programadas para {fechaDashboard}.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {planesDelDiaSeleccionado.map((p) => (
                    <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 bg-slate-900 text-white text-xs font-extrabold rounded">
                            {p.cantidad_unidades || 1} × {p.tipo_unidad || "UNIDAD"}
                          </span>
                          <span className="font-bold text-sm text-slate-900">{p.material_descripcion}</span>
                          {p.hora_objetivo && (
                            <span className="text-xs font-mono text-slate-500">⏰ {p.hora_objetivo}</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Proveedor: <b>{p.consignatario_nombre}</b>
                          {p.observaciones ? ` · ${p.observaciones}` : ""}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {p.estado === "CUMPLIDO" && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">
                            ✅ Cumplido {p.remision_no_cumplida ? `(${p.remision_no_cumplida})` : ""}
                          </span>
                        )}
                        {p.estado === "PARCIAL" && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-800">
                            ⚠️ Cumplimiento Parcial
                          </span>
                        )}
                        {p.estado === "PROGRAMADO" && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-blue-100 text-blue-800">
                            ⏳ Pendiente de Retiro
                          </span>
                        )}
                        {p.estado === "CANCELADO" && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-red-100 text-red-800">
                            ❌ No Cumplido / Cancelado
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================
            PESTAÑA 3: HISTORIAL DE TICKETS SUBIDOS (CON EDICIÓN SI PENDIENTE)
           ========================================================= */}
        {tab === "historial" && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Historial de Tickets Subidos en Báscula</h2>
                <p className="text-xs text-slate-500">
                  Los tickets en estado <b>PENDIENTE</b> pueden corregirse aquí si hubo error de dedo. Los <b>USADOS</b> muestran los datos oficiales de la remisión.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={busquedaHistorial}
                  onChange={(e) => setBusquedaHistorial(e.target.value)}
                  placeholder="Buscar ticket, placas, folio..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
            </div>

            {cargandoDatos ? (
              <div className="p-10 text-center text-slate-400">Cargando historial...</div>
            ) : historialFiltrado.length === 0 ? (
              <div className="p-10 text-center text-slate-400 text-sm">No se encontraron tickets registrados.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {historialFiltrado.map((t) => {
                  const enEdicion = editId === t.id;

                  if (enEdicion) {
                    return (
                      <div key={t.id} className="p-4 bg-amber-50/70 space-y-3">
                        <div className="text-xs font-extrabold text-amber-900">✏️ Corrigiendo Ticket Pendiente</div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600">No. Ticket</label>
                            <input
                              type="text"
                              value={editForm.ticket_no}
                              onChange={(e) => setEditForm({ ...editForm, ticket_no: e.target.value.toUpperCase() })}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-mono font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600">Placas</label>
                            <input
                              type="text"
                              value={editForm.placas_caja}
                              onChange={(e) => setEditForm({ ...editForm, placas_caja: e.target.value.toUpperCase() })}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600">Peso Neto (Kg)</label>
                            <input
                              type="number"
                              step="any"
                              value={editForm.peso_neto}
                              onChange={(e) => setEditForm({ ...editForm, peso_neto: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-bold text-emerald-700"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600">Peso Bruto (Kg)</label>
                            <input
                              type="number"
                              step="any"
                              value={editForm.peso_bruto}
                              onChange={(e) => setEditForm({ ...editForm, peso_bruto: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-bold"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditId(null)}
                            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-bold flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" /> Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const neto = Number(editForm.peso_neto);
                              const bruto = Number(editForm.peso_bruto);
                              if (!editForm.ticket_no.trim() || !neto || neto <= 0 || bruto < neto) {
                                toast.error("Revisa el número de ticket y que Bruto >= Neto");
                                return;
                              }
                              try {
                                await actualizarTicketBasculaPendiente(t.id, {
                                  consignatario_nombre: editForm.consignatario_nombre,
                                  placas_caja: editForm.placas_caja,
                                  ticket_no: editForm.ticket_no,
                                  peso_neto: neto,
                                  peso_bruto: bruto,
                                });
                                toast.success("✅ Ticket corregido");
                                setEditId(null);
                                await cargarDatosTablero();
                              } catch (err: any) {
                                toast.error(err.message);
                              }
                            }}
                            className="px-3 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" /> Guardar Corrección
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-extrabold text-sm text-blue-700">Ticket #{t.ticket_no}</span>
                          <span className="px-2 py-0.5 bg-slate-800 text-white text-[11px] font-mono rounded">
                            {t.placas_caja}
                          </span>
                          <span className="text-xs text-slate-500">{t.fecha_pesaje}</span>
                          {t.estado === "USADO" ? (
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[11px] font-extrabold rounded-full">
                              ✅ Remisión {t.remision_no}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[11px] font-extrabold rounded-full">
                              ⏳ Pendiente de Remisión
                            </span>
                          )}
                        </div>

                        <div className="text-xs font-semibold text-slate-700">{t.consignatario_nombre}</div>

                        <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                          <span>
                            Peso Neto: <b className="text-emerald-700">{Number(t.peso_neto).toFixed(2)} Kg</b>
                          </span>
                          <span>
                            Peso Bruto: <b>{Number(t.peso_bruto).toFixed(2)} Kg</b>
                          </span>
                          {t.corregido_en_remision && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 font-semibold">
                              <AlertCircle className="w-3 h-3" /> Ajustado al remisionar (orig: {t.peso_neto_original} Kg)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {t.estado === "PENDIENTE" && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditId(t.id);
                              setEditForm({
                                consignatario_nombre: t.consignatario_nombre,
                                placas_caja: t.placas_caja,
                                ticket_no: t.ticket_no,
                                peso_neto: String(t.peso_neto),
                                peso_bruto: String(t.peso_bruto),
                              });
                            }}
                            className="px-2.5 py-1.5 bg-amber-50 border border-amber-300 text-amber-800 rounded-lg text-xs font-bold hover:bg-amber-100 flex items-center gap-1"
                            title="Corregir error de dedo"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Corregir
                          </button>
                        )}
                        <a
                          href={t.foto_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> Ver Foto
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}