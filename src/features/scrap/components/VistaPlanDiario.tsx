import { useState, useEffect, useMemo } from "react";
import {
  CalendarClock,
  Plus,
  Send,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Award,
  Loader2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { PlanDiarioItem, Consignatario, LineaTransporte, RemisionHistorial, TicketBascula } from "../types";
import {
  listarPlanDiario,
  crearItemPlanDiario,
  actualizarEstadoPlanDiario,
  eliminarItemPlanDiario,
  listarCorreosPlan,
  marcarPlanCorreoEnviado,
  listarRemisionesHistorial,
  listarTodosTicketsBascula,
} from "../services/scrapService";

const APPS_SCRIPT_URL = import.meta.env.VITE_SCRAP_APPS_SCRIPT_URL as string | undefined;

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

export function VistaPlanDiario({
  consignatarios,
  lineasTransporte,
  cajas,
  placas,
  conductores,
  usuarioEmail,
}: Props) {
  const [fechaFiltro, setFechaFiltro] = useState<string>(mananaISO());
  const [planes, setPlanes] = useState<PlanDiarioItem[]>([]);
  const [todosPlanesMes, setTodosPlanesMes] = useState<PlanDiarioItem[]>([]);
  const [remisiones, setRemisiones] = useState<RemisionHistorial[]>([]);
  const [ticketsBascula, setTicketsBascula] = useState<TicketBascula[]>([]);
  const [cargando, setCargando] = useState(true);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);

  const [form, setForm] = useState({
    consignatario_nombre: consignatarios[0]?.nombre || "Residuos Industriales Mexicanos SA de CV",
    linea_transporte: lineasTransporte[0]?.nombre || "Reciclados del puerto",
    caja_no: cajas[0] || "1",
    placas_caja: placas[0] || "",
    conductor: conductores[0] || "",
    material_descripcion: "",
    cantidad_estimada: "",
    unidad: "KG",
    hora_objetivo: "10:00",
    observaciones: "",
  });

  useEffect(() => {
    if (consignatarios.length > 0 && !form.consignatario_nombre) {
      setForm((p) => ({ ...p, consignatario_nombre: consignatarios[0].nombre }));
    }
  }, [consignatarios]);

  const cargarTodo = async () => {
    setCargando(true);
    try {
      const hace30 = new Date();
      hace30.setDate(hace30.getDate() - 30);
      const desde = hace30.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

      const [delDia, delMes, rems, basc] = await Promise.all([
        listarPlanDiario(fechaFiltro, fechaFiltro),
        listarPlanDiario(desde),
        listarRemisionesHistorial(200),
        listarTodosTicketsBascula(200),
      ]);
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

  // Alerta de límite 4:00 PM cuando se planea para mañana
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

  const handleAgregarPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.consignatario_nombre.trim() || !form.material_descripcion.trim()) {
      toast.error("Selecciona un proveedor/consignatario y describe qué va a salir");
      return;
    }
    try {
      await crearItemPlanDiario({
        fecha_plan: fechaFiltro,
        consignatario_nombre: form.consignatario_nombre.trim(),
        linea_transporte: form.linea_transporte || null,
        caja_no: form.caja_no || null,
        placas_caja: form.placas_caja || null,
        conductor: form.conductor || null,
        material_descripcion: form.material_descripcion.trim(),
        codigo_material: null,
        cantidad_estimada: Number(form.cantidad_estimada) || 0,
        unidad: form.unidad,
        hora_objetivo: form.hora_objetivo || null,
        observaciones: form.observaciones.trim() || null,
        estado: "PROGRAMADO",
        creado_por: usuarioEmail || null,
      });
      toast.success("✅ Partida agregada al plan del " + fechaFiltro);
      setForm((p) => ({ ...p, material_descripcion: "", cantidad_estimada: "", observaciones: "" }));
      await cargarTodo();
    } catch (e: any) {
      toast.error("Error al guardar: " + e.message);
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
        toast.error("Configura primero los destinatarios en la pestaña Configuración → Correos del Plan Diario");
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

  // Cálculo de Cumplimiento por Proveedor (últimos 30 días)
  const rankingProveedores = useMemo(() => {
    const mapa: Record<
      string,
      {
        proveedor: string;
        programados: number;
        cumplidos: number;
        parciales: number;
        cancelados: number;
        kgEstimados: number;
        kgReales: number;
        ticketsPesados: number;
      }
    > = {};

    todosPlanesMes.forEach((p) => {
      const key = p.consignatario_nombre || "Sin proveedor";
      if (!mapa[key]) {
        mapa[key] = {
          proveedor: key,
          programados: 0,
          cumplidos: 0,
          parciales: 0,
          cancelados: 0,
          kgEstimados: 0,
          kgReales: 0,
          ticketsPesados: 0,
        };
      }
      if (p.estado !== "CANCELADO") {
        mapa[key].programados += 1;
        mapa[key].kgEstimados += Number(p.cantidad_estimada) || 0;
      } else {
        mapa[key].cancelados += 1;
      }
      if (p.estado === "CUMPLIDO") mapa[key].cumplidos += 1;
      if (p.estado === "PARCIAL") mapa[key].parciales += 1;
    });

    remisiones.forEach((r) => {
      const key = r.consignatario_nombre || "Sin proveedor";
      if (!mapa[key]) {
        mapa[key] = {
          proveedor: key,
          programados: 0,
          cumplidos: 0,
          parciales: 0,
          cancelados: 0,
          kgEstimados: 0,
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
        const puntos = item.cumplidos + item.parciales * 0.5;
        const pct = item.programados > 0 ? Math.round((puntos / item.programados) * 100) : item.kgReales > 0 ? 100 : 0;
        return { ...item, pct };
      })
      .sort((a, b) => b.programados - a.programados);
  }, [todosPlanesMes, remisiones, ticketsBascula]);

  return (
    <div className="space-y-6">
      {/* ALERTA HORA LÍMITE 4 PM */}
      {alertaHoraLimite && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-xl flex items-center gap-3 text-amber-900 text-sm font-semibold">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>{alertaHoraLimite}</span>
        </div>
      )}

      {/* CABECERA Y SELECTOR DE FECHA */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-amber-100 text-amber-700 rounded-xl">
            <CalendarClock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Plan Diario de Salidas (Corte 4:00 PM)</h2>
            <p className="text-xs text-slate-500">
              Programa lo que saldrá al día siguiente, avisa por correo y mide el cumplimiento real del proveedor.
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

      {/* FORMULARIO PARA AGREGAR AL PLAN */}
      <form onSubmit={handleAgregarPlan} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">➕ Programar Salida para {fechaFiltro}</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Proveedor / Consignatario *</label>
            <select
              value={form.consignatario_nombre}
              onChange={(e) => setForm({ ...form, consignatario_nombre: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">Línea Transporte</label>
            <select
              value={form.linea_transporte}
              onChange={(e) => setForm({ ...form, linea_transporte: e.target.value })}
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

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hora Estimada</label>
            <input
              type="time"
              value={form.hora_objetivo}
              onChange={(e) => setForm({ ...form, hora_objetivo: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">¿Qué material / carga va a salir? *</label>
            <input
              type="text"
              value={form.material_descripcion}
              onChange={(e) => setForm({ ...form, material_descripcion: e.target.value })}
              placeholder="Ej. 1 Caja de Film PET, tarimas de cartón y núcleo..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Cantidad Estimada</label>
            <div className="flex gap-1">
              <input
                type="number"
                min="0"
                step="any"
                value={form.cantidad_estimada}
                onChange={(e) => setForm({ ...form, cantidad_estimada: e.target.value })}
                placeholder="0"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={form.unidad}
                onChange={(e) => setForm({ ...form, unidad: e.target.value })}
                className="px-2 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-slate-50"
              >
                <option value="KG">KG</option>
                <option value="CAJAS">CAJAS</option>
                <option value="TARIMAS">TARIMAS</option>
                <option value="PIEZA">PIEZA</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Caja / Placas (opcional)</label>
            <div className="flex gap-1">
              <input
                type="text"
                value={form.caja_no}
                onChange={(e) => setForm({ ...form, caja_no: e.target.value.toUpperCase() })}
                placeholder="Caja"
                className="w-1/2 px-2 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={form.placas_caja}
                onChange={(e) => setForm({ ...form, placas_caja: e.target.value.toUpperCase() })}
                placeholder="Placas"
                className="w-1/2 px-2 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-between items-center pt-1">
          <input
            type="text"
            value={form.observaciones}
            onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
            placeholder="Notas para el proveedor o logística (ej. traer caja limpia, maniobra temprano)..."
            className="w-full sm:flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <button
            type="submit"
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-5 py-2 bg-slate-900 text-white font-bold text-sm rounded-lg hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" /> Agregar al Plan
          </button>
        </div>
      </form>

      {/* TABLA DEL PLAN DEL DÍA */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <h3 className="text-sm font-bold text-slate-800">📋 Partidas Programadas ({planes.length})</h3>
          {planes.length > 0 && (
            <span
              className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                planes.every((p) => p.correo_enviado)
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {planes.every((p) => p.correo_enviado) ? "✅ Plan Notificado por Correo" : "⏳ Pendiente de Notificar"}
            </span>
          )}
        </div>

        {cargando ? (
          <div className="p-8 text-center text-slate-400">Cargando plan...</div>
        ) : planes.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">No hay salidas programadas para {fechaFiltro}.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                <tr>
                  <th className="p-3">Hora</th>
                  <th className="p-3">Proveedor / Consignatario</th>
                  <th className="p-3">Material / Carga</th>
                  <th className="p-3 text-right">Estimado</th>
                  <th className="p-3">Transporte</th>
                  <th className="p-3 text-center">Estado Cumplimiento</th>
                  <th className="p-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {planes.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-slate-700">{p.hora_objetivo || "—"}</td>
                    <td className="p-3">
                      <div className="font-bold text-slate-800">{p.consignatario_nombre}</div>
                      {p.observaciones && <div className="text-[11px] text-slate-500">{p.observaciones}</div>}
                    </td>
                    <td className="p-3 font-medium text-slate-700">{p.material_descripcion}</td>
                    <td className="p-3 text-right font-bold text-slate-800">
                      {Number(p.cantidad_estimada).toLocaleString()} {p.unidad}
                    </td>
                    <td className="p-3 text-slate-600">
                      <div>{p.linea_transporte || "—"}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        Caja: {p.caja_no || "-"} | Placas: {p.placas_caja || "-"}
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
                        <option value="CANCELADO">❌ Incumplido / Cancelado</option>
                      </select>
                      {p.remision_no_cumplida && (
                        <div className="text-[10px] font-mono text-emerald-700 mt-1">Folio: {p.remision_no_cumplida}</div>
                      )}
                    </td>
                    <td className="p-3 text-center">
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MEDIDOR DE CUMPLIMIENTO POR PROVEEDOR (ÚLTIMOS 30 DÍAS) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Award className="w-5 h-5 text-emerald-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">Nivel de Cumplimiento por Proveedor (Últimos 30 días)</h3>
            <p className="text-xs text-slate-500">Compara las salidas programadas contra las cumplidas, tickets pesados en báscula y kg reales retirados.</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
              <tr>
                <th className="p-3">Proveedor / Consignatario</th>
                <th className="p-3 text-center">Programados</th>
                <th className="p-3 text-center">Cumplidos</th>
                <th className="p-3 text-center">Tickets Báscula</th>
                <th className="p-3 text-right">Kg Retirados (Real)</th>
                <th className="p-3 w-48">% Cumplimiento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rankingProveedores.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    Aún no hay historial suficiente para calcular cumplimiento.
                  </td>
                </tr>
              ) : (
                rankingProveedores.map((prov) => (
                  <tr key={prov.proveedor} className="hover:bg-slate-50">
                    <td className="p-3 font-bold text-slate-800">{prov.proveedor}</td>
                    <td className="p-3 text-center font-semibold">{prov.programados}</td>
                    <td className="p-3 text-center font-bold text-emerald-700">
                      {prov.cumplidos} {prov.parciales > 0 && <span className="text-amber-600">(+{prov.parciales} parc.)</span>}
                    </td>
                    <td className="p-3 text-center text-slate-600">{prov.ticketsPesados}</td>
                    <td className="p-3 text-right font-bold text-slate-800">{prov.kgReales.toLocaleString("es-MX", { minimumFractionDigits: 2 })} Kg</td>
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
    </div>
  );
}