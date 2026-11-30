import { useState, useEffect, useCallback, Fragment } from "react";
import { Search, Printer, Ban, ChevronDown, ChevronUp, Loader2, FileText, X, Truck } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import type { RemisionHistorial, TicketLinea } from "../types";
import { crearDatosIniciales } from "../constants";
import {
  listarRemisionesHistorial,
  cancelarRemisionPorId,
  actualizarCondicionViajeRemision,
} from "../services/scrapService";
import { imprimirRemision } from "../services/remisionTemplate";

type CondicionViaje = "VIAJE_UNICO" | "MISMO_VIAJE_DOS_REMISIONES" | "VIAJE_INDEPENDIENTE";

export function VistaHistorial() {
  const { usuario } = useAuthStore();
  const esAdmin = usuario?.rol === "admin";

  const [remisiones, setRemisiones] = useState<RemisionHistorial[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [expandidoId, setExpandidoId] = useState<number | null>(null);
  const [reimprimiendoId, setReimprimiendoId] = useState<number | null>(null);
  const [guardandoCondicionId, setGuardandoCondicionId] = useState<number | null>(null);

  const [remisionCondicion, setRemisionCondicion] = useState<RemisionHistorial | null>(null);
  const [folioVinculado, setFolioVinculado] = useState("");
  const [notaViaje, setNotaViaje] = useState("");

  const [remisionACancelar, setRemisionACancelar] = useState<RemisionHistorial | null>(null);
  const [motivoCancelacion, setMotivoCancelacion] = useState("");
  const [cancelando, setCancelando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const data = await listarRemisionesHistorial(150);
      setRemisiones(data);
    } catch (e: any) {
      toast.error("Error al cargar historial: " + e.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function guardarCondicionDirecta(
    rem: RemisionHistorial,
    condicion: CondicionViaje,
    vinculada?: string,
    nota?: string
  ) {
    setGuardandoCondicionId(rem.id);
    try {
      const folioLimpio = condicion === "MISMO_VIAJE_DOS_REMISIONES" ? (vinculada || "").trim() : "";
      const notaLimpia = (nota || "").trim();

      await actualizarCondicionViajeRemision(rem.id, {
        condicion_viaje: condicion,
        remision_vinculada: folioLimpio || null,
        nota_viaje: notaLimpia || null,
      });

      const companera = folioLimpio
        ? remisiones.find((item) => item.remision_no === folioLimpio && item.id !== rem.id)
        : undefined;

      if (companera) {
        await actualizarCondicionViajeRemision(companera.id, {
          condicion_viaje: "MISMO_VIAJE_DOS_REMISIONES",
          remision_vinculada: rem.remision_no,
          nota_viaje: notaLimpia || companera.nota_viaje || null,
        });
      }

      setRemisiones((prev) =>
        prev.map((item) => {
          if (item.id === rem.id) {
            return {
              ...item,
              condicion_viaje: condicion,
              remision_vinculada: folioLimpio || "",
              nota_viaje: notaLimpia || "",
            };
          }
          if (companera && item.id === companera.id) {
            return {
              ...item,
              condicion_viaje: "MISMO_VIAJE_DOS_REMISIONES",
              remision_vinculada: rem.remision_no,
              nota_viaje: notaLimpia || item.nota_viaje || "",
            };
          }
          return item;
        })
      );

      toast.success(
        companera
          ? `Vinculadas ${rem.remision_no} y ${companera.remision_no} como mismo viaje`
          : `Condición actualizada en folio ${rem.remision_no}`
      );
    } catch (err: any) {
      toast.error("No se pudo guardar condición: " + err.message);
    } finally {
      setGuardandoCondicionId(null);
    }
  }

  function manejarCambioSelectorViaje(rem: RemisionHistorial, nuevoValor: CondicionViaje) {
    if (nuevoValor === "MISMO_VIAJE_DOS_REMISIONES") {
      setRemisionCondicion(rem);
      setFolioVinculado(rem.remision_vinculada || "");
      setNotaViaje(rem.nota_viaje || "Dos pesajes en el mismo camión para cargar distintos materiales");
      return;
    }
    void guardarCondicionDirecta(rem, nuevoValor, "", rem.nota_viaje || "");
  }

  async function confirmarDetalleViaje(e: React.FormEvent) {
    e.preventDefault();
    if (!remisionCondicion) return;
    await guardarCondicionDirecta(
      remisionCondicion,
      "MISMO_VIAJE_DOS_REMISIONES",
      folioVinculado,
      notaViaje
    );
    setRemisionCondicion(null);
    setFolioVinculado("");
    setNotaViaje("");
  }

  async function handleReimprimir(rem: RemisionHistorial) {
    setReimprimiendoId(rem.id);
    try {
      const base = crearDatosIniciales();
      const fechaFormateada = new Date(rem.creado_en).toLocaleDateString("es-MX", {
        timeZone: "America/Mexico_City",
      });

      const datos = {
        ...base,
        fecha: fechaFormateada,
        remision_no: rem.remision_no,
        caja_no: rem.caja_no || "",
        placas_caja: rem.placas_caja || "",
        conductor: rem.conductor || "",
        observaciones: rem.observaciones || "",
        embarcador_nombre: rem.embarcador_nombre || base.embarcador_nombre,
        consignatario_nombre: rem.consignatario_nombre || base.consignatario_nombre,
        consignatario_direccion: rem.consignatario_direccion || base.consignatario_direccion,
        linea_transporte: rem.linea_transporte || base.linea_transporte,
        visto_bueno_seguridad: rem.visto_bueno_seguridad || base.visto_bueno_seguridad,
        visto_bueno_carga: rem.conductor || rem.visto_bueno_carga || base.visto_bueno_carga,
      };

      const lineas: TicketLinea[] = (rem.scrap_tickets || []).map((t) => ({
        id_temp: String(t.id),
        ticket_no: t.ticket_no,
        codigo: t.codigo,
        descripcion: t.descripcion,
        cantidad: String(t.cantidad || 0),
        unidad: t.unidad || "KG",
        peso_neto: String(t.peso_neto || 0),
        peso_bruto: String(t.peso_bruto || 0),
      }));

      await imprimirRemision({
        datos,
        lineas,
        pesoNetoTotal: Number(rem.peso_neto_total) || 0,
        pesoBrutoTotal: Number(rem.peso_bruto_total) || 0,
      });
    } catch (e: any) {
      toast.error("Error al reimprimir: " + e.message);
    } finally {
      setReimprimiendoId(null);
    }
  }

  async function confirmarCancelacion(e: React.FormEvent) {
    e.preventDefault();
    if (!remisionACancelar) return;
    if (!motivoCancelacion.trim()) {
      toast.error("Ingresa el motivo de cancelación");
      return;
    }
    setCancelando(true);
    try {
      await cancelarRemisionPorId(remisionACancelar.id, motivoCancelacion, usuario?.email);
      toast.success(`Remisión ${remisionACancelar.remision_no} cancelada y registrada en bitácora`);
      setRemisionACancelar(null);
      setMotivoCancelacion("");
      cargar();
    } catch (err: any) {
      toast.error("No se pudo cancelar: " + err.message);
    } finally {
      setCancelando(false);
    }
  }

  const filtradas = remisiones.filter((r) => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return true;
    const coincideRem =
      r.remision_no?.toLowerCase().includes(q) ||
      r.conductor?.toLowerCase().includes(q) ||
      r.placas_caja?.toLowerCase().includes(q) ||
      r.consignatario_nombre?.toLowerCase().includes(q) ||
      r.manifiesto_no?.toLowerCase().includes(q) ||
      r.folio_carta_porte?.toLowerCase().includes(q) ||
      r.remision_vinculada?.toLowerCase().includes(q);
    const coincideTicket = r.scrap_tickets?.some(
      (t) => t.ticket_no?.toLowerCase().includes(q) || t.codigo?.toLowerCase().includes(q)
    );
    return coincideRem || coincideTicket;
  });

  const candidatosVinculacion = remisionCondicion
    ? remisiones
        .filter((item) => item.id !== remisionCondicion.id && item.estado !== "CANCELADA")
        .sort((a, b) => {
          const diaActual = new Date(remisionCondicion.creado_en).toLocaleDateString("en-CA", {
            timeZone: "America/Mexico_City",
          });
          const diaA = new Date(a.creado_en).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
          const diaB = new Date(b.creado_en).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

          const scoreA =
            (diaA === diaActual ? 4 : 0) +
            (a.conductor && remisionCondicion.conductor && a.conductor === remisionCondicion.conductor ? 2 : 0) +
            (a.caja_no && remisionCondicion.caja_no && a.caja_no === remisionCondicion.caja_no ? 2 : 0);
          const scoreB =
            (diaB === diaActual ? 4 : 0) +
            (b.conductor && remisionCondicion.conductor && b.conductor === remisionCondicion.conductor ? 2 : 0) +
            (b.caja_no && remisionCondicion.caja_no && b.caja_no === remisionCondicion.caja_no ? 2 : 0);

          return scoreB - scoreA;
        })
    : [];

  if (cargando) {
    return (
      <div className="flex justify-center items-center h-64 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 justify-between items-center">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar folio, ticket, manifiesto, destino o chofer..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
          />
        </div>
        <span className="text-xs font-semibold text-slate-500">
          Mostrando {filtradas.length} de {remisiones.length} remisiones
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 w-10"></th>
                <th className="px-4 py-3">Folio</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Conductor / Destino</th>
                <th className="px-4 py-3">Condición de Viaje</th>
                <th className="px-4 py-3 text-center">Tickets</th>
                <th className="px-4 py-3 text-right">P. Neto</th>
                <th className="px-4 py-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtradas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    No se encontraron remisiones.
                  </td>
                </tr>
              ) : (
                filtradas.map((rem) => {
                  const abierto = expandidoId === rem.id;
                  const esCancelada = rem.estado === "CANCELADA";
                  const condicionActual: CondicionViaje =
                    (rem.condicion_viaje as CondicionViaje) || "VIAJE_UNICO";

                  return (
                    <Fragment key={rem.id}>
                      <tr className={`transition-colors ${esCancelada ? "bg-red-50/40 opacity-75" : "hover:bg-slate-50"}`}>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => setExpandidoId(abierto ? null : rem.id)}
                            className="p-1 text-slate-500 hover:text-slate-900 rounded"
                            title="Ver tickets"
                          >
                            {abierto ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`font-mono font-bold ${esCancelada ? "line-through text-red-600" : "text-brand"}`}>
                            {rem.remision_no}
                          </span>
                          {esCancelada && (
                            <span className="block text-[10px] font-extrabold text-red-700 uppercase">CANCELADA</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600 text-xs">
                          {new Date(rem.creado_en).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}{" "}
                          <span className="text-slate-400">
                            {new Date(rem.creado_en).toLocaleTimeString("es-MX", {
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "America/Mexico_City",
                            })}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800 text-xs">{rem.conductor || "-"}</div>
                          <div className="text-[11px] text-slate-500">
                            {rem.consignatario_nombre || "Residuos Industriales Mexicanos"} • Caja: {rem.caja_no || "-"}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs space-y-1">
                          <select
                            value={condicionActual}
                            disabled={guardandoCondicionId === rem.id || esCancelada}
                            onChange={(e) => manejarCambioSelectorViaje(rem, e.target.value as CondicionViaje)}
                            className={`px-2 py-1 rounded-lg border text-xs font-bold outline-none cursor-pointer disabled:opacity-50 ${
                              condicionActual === "MISMO_VIAJE_DOS_REMISIONES"
                                ? "border-amber-300 bg-amber-50 text-amber-900"
                                : condicionActual === "VIAJE_INDEPENDIENTE"
                                ? "border-blue-300 bg-blue-50 text-blue-900"
                                : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            <option value="VIAJE_UNICO">Viaje único</option>
                            <option value="MISMO_VIAJE_DOS_REMISIONES">Mismo viaje (2 rem.)</option>
                            <option value="VIAJE_INDEPENDIENTE">2do viaje real</option>
                          </select>
                          {condicionActual === "MISMO_VIAJE_DOS_REMISIONES" && (
                            <div className="flex items-center gap-1.5 text-[11px] text-amber-800 font-semibold">
                              <Truck className="w-3.5 h-3.5 shrink-0" />
                              <span>{rem.remision_vinculada ? `Con folio ${rem.remision_vinculada}` : "Sin folio ligado"}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setRemisionCondicion(rem);
                                  setFolioVinculado(rem.remision_vinculada || "");
                                  setNotaViaje(rem.nota_viaje || "");
                                }}
                                className="underline text-amber-950 ml-1"
                              >
                                Cambiar
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                            <FileText className="w-3 h-3" /> {rem.scrap_tickets?.length || 0}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-800">
                          {Number(rem.peso_neto_total || 0).toFixed(2)} Kg
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleReimprimir(rem)}
                              disabled={reimprimiendoId === rem.id}
                              className="p-1.5 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors disabled:opacity-50"
                              title="Reimprimir remisión"
                            >
                              {reimprimiendoId === rem.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Printer className="w-4 h-4" />
                              )}
                            </button>
                            {esAdmin && !esCancelada && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRemisionACancelar(rem);
                                  setMotivoCancelacion("");
                                }}
                                className="p-1.5 bg-red-100 text-red-700 rounded hover:bg-red-200 transition-colors"
                                title="Cancelar remisión (ISO 9001 - sin borrado físico)"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {abierto && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={8} className="px-8 py-4">
                            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                              {esCancelada && rem.motivo_cancelacion && (
                                <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                                  <strong>Motivo de cancelación:</strong> {rem.motivo_cancelacion}
                                </div>
                              )}
                              {(condicionActual === "MISMO_VIAJE_DOS_REMISIONES" || rem.nota_viaje) && (
                                <div className="p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900">
                                  <strong>Control de viaje:</strong> {condicionActual}
                                  {rem.remision_vinculada ? ` • Folio ligado: ${rem.remision_vinculada}` : ""}
                                  {rem.nota_viaje ? ` • ${rem.nota_viaje}` : ""}
                                </div>
                              )}
                              <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-slate-500">
                                <span>
                                  <strong>Línea:</strong> {rem.linea_transporte || "Reciclados del puerto"} |{" "}
                                  <strong>Placas Caja:</strong> {rem.placas_caja || "-"}
                                  {rem.placas_tracto ? ` | Tracto: ${rem.placas_tracto}` : ""}
                                  {rem.sello_no ? ` | Sello: ${rem.sello_no}` : ""}
                                  {rem.manifiesto_no ? ` | Manif: ${rem.manifiesto_no}` : ""}
                                  {rem.folio_carta_porte ? ` | CP: ${rem.folio_carta_porte}` : ""}
                                </span>
                                <span>
                                  <strong>Creado por:</strong> {rem.creado_por || "No registrado"}
                                </span>
                              </div>
                              <table className="w-full text-xs text-left border-t border-slate-100">
                                <thead>
                                  <tr className="text-slate-400 uppercase">
                                    <th className="py-1.5">Ticket</th>
                                    <th className="py-1.5">Código</th>
                                    <th className="py-1.5">Descripción</th>
                                    <th className="py-1.5 text-right">Cantidad</th>
                                    <th className="py-1.5 text-right">P. Neto</th>
                                    <th className="py-1.5 text-right">P. Bruto</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {rem.scrap_tickets?.map((t) => (
                                    <tr key={t.id}>
                                      <td className="py-1.5 font-mono font-semibold">{t.ticket_no}</td>
                                      <td className="py-1.5 font-mono text-brand">{t.codigo}</td>
                                      <td className="py-1.5">{t.descripcion}</td>
                                      <td className="py-1.5 text-right">
                                        {t.cantidad} {t.unidad}
                                      </td>
                                      <td className="py-1.5 text-right font-semibold">{Number(t.peso_neto).toFixed(2)} Kg</td>
                                      <td className="py-1.5 text-right">{Number(t.peso_bruto).toFixed(2)} Kg</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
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
      </div>

      {remisionCondicion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={confirmarDetalleViaje} className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-900">
                Mismo Viaje (2 Remisiones) — {remisionCondicion.remision_no}
              </h3>
              <button
                type="button"
                onClick={() => setRemisionCondicion(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Selecciona el folio compañero del mismo camión para vincular ambos y evitar doble cobro al cierre del mes.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Selecciona folio compañero</label>
              <select
                value={folioVinculado}
                onChange={(e) => setFolioVinculado(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none bg-white"
              >
                <option value="">-- Sin seleccionar --</option>
                {candidatosVinculacion.map((cand) => {
                  const fechaCand = new Date(cand.creado_en).toLocaleDateString("es-MX", {
                    timeZone: "America/Mexico_City",
                  });
                  return (
                    <option key={cand.id} value={cand.remision_no}>
                      {cand.remision_no} • {fechaCand} • {cand.conductor || "-"} • Caja {cand.caja_no || "-"} (
                      {Number(cand.peso_neto_total || 0).toFixed(0)} Kg)
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Motivo / observación</label>
              <textarea
                rows={2}
                value={notaViaje}
                onChange={(e) => setNotaViaje(e.target.value)}
                placeholder="Ej. Dos pesajes por cambio de material en la misma caja"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemisionCondicion(null)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm bg-amber-600 text-white rounded-lg font-bold hover:bg-amber-700"
              >
                Vincular y Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {remisionACancelar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={confirmarCancelacion} className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-900">
                Cancelar Remisión {remisionACancelar.remision_no}
              </h3>
              <button
                type="button"
                onClick={() => setRemisionACancelar(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Por norma ISO 9001 el folio no se borra físicamente; quedará marcado como <b>CANCELADA</b> en bitácora.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Motivo de cancelación *</label>
              <textarea
                rows={3}
                required
                value={motivoCancelacion}
                onChange={(e) => setMotivoCancelacion(e.target.value)}
                placeholder="Describe el motivo..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemisionACancelar(null)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg font-semibold"
              >
                Cerrar
              </button>
              <button
                type="submit"
                disabled={cancelando}
                className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {cancelando ? "Cancelando..." : "Confirmar Cancelación"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}