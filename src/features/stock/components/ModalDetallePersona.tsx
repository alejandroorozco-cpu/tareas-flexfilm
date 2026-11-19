import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  X,
  Loader2,
  User,
  History,
  ArrowRightLeft,
  Search,
  AlertTriangle,
  ClipboardList,
  Calendar,
} from "lucide-react";

interface Props {
  personaQuery: string | null; // Puede venir como nombre ("Iris Hernández") o prefijo de email ("iris.hernandez")
  onClose: () => void;
}

function hoyISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ModalDetallePersona({ personaQuery, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [soloHoy, setSoloHoy] = useState(false);
  const [tab, setTab] = useState<"conteos" | "transferencias" | "hallazgos" | "cuarentena" | "tareas">("conteos");

  const [infoPersona, setInfoPersona] = useState<{ nombre: string; email: string; uid: string | null }>({
    nombre: "",
    email: "",
    uid: null,
  });

  const [conteos, setConteos] = useState<any[]>([]);
  const [transferencias, setTransferencias] = useState<any[]>([]);
  const [hallazgos, setHallazgos] = useState<any[]>([]);
  const [cuarentena, setCuarentena] = useState<any[]>([]);
  const [tareas, setTareas] = useState<any[]>([]);

  useEffect(() => {
    if (!personaQuery) return;
    setTab("conteos");
    setSoloHoy(false);
    void cargarExpediente(personaQuery);
  }, [personaQuery]);

  const cargarExpediente = async (query: string) => {
    setLoading(true);
    try {
      const limpio = query.trim();

      // 1. Intentar resolver nombre, email y uid desde motor_stock_personas
      const { data: personasMotor } = await supabase
        .from("motor_stock_personas")
        .select("*");

      let matchPersona = (personasMotor || []).find(
        (p: any) =>
          (p.nombre || "").toLowerCase() === limpio.toLowerCase() ||
          (p.email || "").toLowerCase() === limpio.toLowerCase() ||
          (p.email || "").split("@")[0].toLowerCase() === limpio.toLowerCase()
      );

      // Si no está en motor_stock_personas, buscar en tareas_inventario
      let emailResuelto = matchPersona?.email || "";
      let uidResuelto = matchPersona?.usuario_id || matchPersona?.uid || null;
      let nombreResuelto = matchPersona?.nombre || limpio;

      if (!emailResuelto) {
        const patron = limpio.includes("@") ? limpio : `${limpio}%`;
        const { data: tareaMatch } = await supabase
          .from("tareas_inventario")
          .select("usuario_email, usuario_id")
          .ilike("usuario_email", patron)
          .limit(1)
          .maybeSingle();

        if (tareaMatch?.usuario_email) {
          emailResuelto = tareaMatch.usuario_email;
          uidResuelto = uidResuelto || tareaMatch.usuario_id;
        }
      }

      setInfoPersona({
        nombre: nombreResuelto,
        email: emailResuelto,
        uid: uidResuelto,
      });

      const filtroResponsable = emailResuelto || limpio;
      const operadorFiltro = emailResuelto ? "eq" : "ilike";
      const valorFiltro = emailResuelto ? emailResuelto : `%${limpio}%`;

      // 2. Consultar todas las tablas de actividad en paralelo
      const qConteos = supabase
        .from("historial_stock")
        .select("*")
        [operadorFiltro]("responsable", valorFiltro)
        .order("fecha_cambio", { ascending: false })
        .limit(500);

      const qTransferencias = supabase
        .from("transferencias")
        .select("*")
        [operadorFiltro]("responsable", valorFiltro)
        .order("fecha_cambio", { ascending: false })
        .limit(500);

      const qHallazgos = supabase
        .from("hallazgos_manuales")
        .select("*")
        [operadorFiltro]("responsable", valorFiltro)
        .order("fecha", { ascending: false })
        .limit(500);

      const qCuarentena = supabase
        .from("cuarentena_stock")
        .select("*")
        [operadorFiltro]("usuario_email", valorFiltro)
        .order("fecha_ingreso", { ascending: false })
        .limit(500);

      const qTareas = uidResuelto
        ? supabase
            .from("tareas_inventario")
            .select("*")
            .eq("usuario_id", uidResuelto)
            .order("updated_at", { ascending: false })
            .limit(1000)
        : supabase
            .from("tareas_inventario")
            .select("*")
            [operadorFiltro]("usuario_email", filtroResponsable ? valorFiltro : `%${limpio}%`)
            .order("updated_at", { ascending: false })
            .limit(1000);

      const [resC, resT, resH, resQ, resTar] = await Promise.all([
        qConteos,
        qTransferencias,
        qHallazgos,
        qCuarentena,
        qTareas,
      ]);

      setConteos(resC.data || []);
      setTransferencias(resT.data || []);
      setHallazgos(resH.data || []);
      setCuarentena(resQ.data || []);
      setTareas(resTar.data || []);
    } catch (e) {
      console.error("Error cargando expediente de persona:", e);
    } finally {
      setLoading(false);
    }
  };

  const esDeHoy = (fechaIso?: string | null) => {
    if (!fechaIso) return false;
    try {
      const d = new Date(fechaIso);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}` === hoyISO();
    } catch {
      return false;
    }
  };

  const conteosFiltrados = useMemo(
    () => (soloHoy ? conteos.filter((c) => esDeHoy(c.fecha_cambio || c.created_at)) : conteos),
    [conteos, soloHoy]
  );
  const transferenciasFiltradas = useMemo(
    () => (soloHoy ? transferencias.filter((t) => esDeHoy(t.fecha_cambio || t.created_at)) : transferencias),
    [transferencias, soloHoy]
  );
  const hallazgosFiltrados = useMemo(
    () => (soloHoy ? hallazgos.filter((h) => esDeHoy(h.fecha || h.created_at)) : hallazgos),
    [hallazgos, soloHoy]
  );
  const cuarentenaFiltrada = useMemo(
    () => (soloHoy ? cuarentena.filter((q) => esDeHoy(q.fecha_ingreso)) : cuarentena),
    [cuarentena, soloHoy]
  );
  const tareasFiltradas = useMemo(
    () => (soloHoy ? tareas.filter((t) => t.estado === "COMPLETADO" && esDeHoy(t.updated_at)) : tareas),
    [tareas, soloHoy]
  );

  if (!personaQuery) return null;

  const fmtFecha = (iso?: string | null) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("es-MX", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const tareasPendientesCount = tareas.filter((t) => t.estado === "PENDIENTE").length;
  const tareasCompletadasCount = tareas.filter((t) => t.estado === "COMPLETADO").length;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="p-2 bg-blue-600 rounded-xl">
                <User className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-extrabold capitalize">{infoPersona.nombre || personaQuery}</h3>
                <p className="text-xs text-slate-300">{infoPersona.email || "Bitácora de actividad"}</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSoloHoy((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition border ${
                soloHoy
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              {soloHoy ? "Mostrando: SOLO HOY" : "Mostrando: TODO"}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* KPIs DE LA PERSONA */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 bg-slate-50 border-b border-slate-200 text-xs">
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-400">Movimientos / Conteos</div>
            <div className="text-base font-extrabold text-blue-600">{conteosFiltrados.length}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-400">Transferencias</div>
            <div className="text-base font-extrabold text-indigo-600">{transferenciasFiltradas.length}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-400">Hallazgos</div>
            <div className="text-base font-extrabold text-cyan-600">{hallazgosFiltrados.length}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-400">Cuarentenas</div>
            <div className="text-base font-extrabold text-red-600">{cuarentenaFiltrada.length}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200 col-span-2 sm:col-span-1">
            <div className="text-[10px] font-bold uppercase text-slate-400">Tareas (Comp / Pend)</div>
            <div className="text-base font-extrabold text-emerald-600">
              {tareasCompletadasCount} <span className="text-xs font-normal text-slate-400">/ {tareasPendientesCount}</span>
            </div>
          </div>
        </div>

        {/* TABS */}
        <div className="flex border-b border-slate-200 bg-white px-3 pt-2 gap-1 overflow-x-auto">
          <button
            onClick={() => setTab("conteos")}
            className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-t-lg flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              tab === "conteos"
                ? "border-blue-600 text-blue-600 bg-blue-50/50"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <History className="w-4 h-4" />
            Movimientos ({conteosFiltrados.length})
          </button>
          <button
            onClick={() => setTab("transferencias")}
            className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-t-lg flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              tab === "transferencias"
                ? "border-indigo-600 text-indigo-600 bg-indigo-50/50"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <ArrowRightLeft className="w-4 h-4" />
            Transferencias ({transferenciasFiltradas.length})
          </button>
          <button
            onClick={() => setTab("hallazgos")}
            className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-t-lg flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              tab === "hallazgos"
                ? "border-cyan-600 text-cyan-600 bg-cyan-50/50"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Search className="w-4 h-4" />
            Hallazgos ({hallazgosFiltrados.length})
          </button>
          <button
            onClick={() => setTab("cuarentena")}
            className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-t-lg flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              tab === "cuarentena"
                ? "border-red-600 text-red-600 bg-red-50/50"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            Cuarentena ({cuarentenaFiltrada.length})
          </button>
          <button
            onClick={() => setTab("tareas")}
            className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-t-lg flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              tab === "tareas"
                ? "border-amber-600 text-amber-600 bg-amber-50/50"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Tareas ({tareasFiltradas.length})
          </button>
        </div>

        {/* CONTENIDO */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              <span className="text-sm font-medium">Cargando actividad de {personaQuery}...</span>
            </div>
          ) : (
            <>
              {/* TAB 1: CONTEOS / MOVIMIENTOS */}
              {tab === "conteos" && (
                conteosFiltrados.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-sm border border-dashed border-slate-300 rounded-xl">
                    No hay movimientos de conteo registrados {soloHoy ? "hoy" : ""}.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                        <tr>
                          <th className="p-2.5">Fecha / Hora</th>
                          <th className="p-2.5">Código</th>
                          <th className="p-2.5">Descripción</th>
                          <th className="p-2.5">Ubicación</th>
                          <th className="p-2.5">Org</th>
                          <th className="p-2.5 text-right">ERP</th>
                          <th className="p-2.5 text-right">Cambio Físico</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {conteosFiltrados.map((c) => (
                          <tr key={c.id} className="hover:bg-blue-50/40">
                            <td className="p-2.5 text-slate-500 whitespace-nowrap">{fmtFecha(c.fecha_cambio || c.created_at)}</td>
                            <td className="p-2.5 font-mono font-bold text-blue-600">{c.code}</td>
                            <td className="p-2.5 text-slate-600 max-w-[220px] truncate" title={c.description}>{c.description || "—"}</td>
                            <td className="p-2.5 font-mono font-bold text-slate-700">{c.locator || "—"}</td>
                            <td className="p-2.5 text-slate-500">{c.organization_code || "—"}</td>
                            <td className="p-2.5 text-right text-slate-500">{c.quantity_erp ?? "—"}</td>
                            <td className="p-2.5 text-right font-bold text-blue-700">
                              {c.cantidad_anterior ?? "—"} → {c.cantidad_nueva}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {/* TAB 2: TRANSFERENCIAS */}
              {tab === "transferencias" && (
                transferenciasFiltradas.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-sm border border-dashed border-slate-300 rounded-xl">
                    No realizó transferencias {soloHoy ? "hoy" : ""}.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                        <tr>
                          <th className="p-2.5">Fecha / Hora</th>
                          <th className="p-2.5">Código</th>
                          <th className="p-2.5">Descripción</th>
                          <th className="p-2.5">Origen → Destino</th>
                          <th className="p-2.5">Org</th>
                          <th className="p-2.5 text-right">Cantidad Movida</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {transferenciasFiltradas.map((t) => (
                          <tr key={t.id} className="hover:bg-indigo-50/40">
                            <td className="p-2.5 text-slate-500 whitespace-nowrap">{fmtFecha(t.fecha_cambio || t.created_at)}</td>
                            <td className="p-2.5 font-mono font-bold text-blue-600">{t.code}</td>
                            <td className="p-2.5 text-slate-600 max-w-[220px] truncate" title={t.description}>{t.description || "—"}</td>
                            <td className="p-2.5 font-mono font-bold text-indigo-700">
                              {t.locator} → {t.ubicacion_nueva}
                            </td>
                            <td className="p-2.5 text-slate-500">{t.organization_code || "—"}</td>
                            <td className="p-2.5 text-right font-bold text-slate-800">{t.cantidad}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {/* TAB 3: HALLAZGOS */}
              {tab === "hallazgos" && (
                hallazgosFiltrados.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-sm border border-dashed border-slate-300 rounded-xl">
                    No registró hallazgos manuales {soloHoy ? "hoy" : ""}.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                        <tr>
                          <th className="p-2.5">Fecha / Hora</th>
                          <th className="p-2.5">Código</th>
                          <th className="p-2.5">Descripción</th>
                          <th className="p-2.5">Ubicación</th>
                          <th className="p-2.5">Org</th>
                          <th className="p-2.5 text-right">Cantidad</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {hallazgosFiltrados.map((h) => (
                          <tr key={h.id} className="hover:bg-cyan-50/40">
                            <td className="p-2.5 text-slate-500 whitespace-nowrap">{fmtFecha(h.fecha || h.created_at)}</td>
                            <td className="p-2.5 font-mono font-bold text-blue-600">{h.codigo}</td>
                            <td className="p-2.5 text-slate-600 max-w-[220px] truncate" title={h.descripcion}>{h.descripcion || "—"}</td>
                            <td className="p-2.5 font-mono font-bold text-cyan-700">{h.ubicacion || "—"}</td>
                            <td className="p-2.5 text-slate-500">{h.organizacion || "—"}</td>
                            <td className="p-2.5 text-right font-bold text-slate-800">{h.cantidad}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {/* TAB 4: CUARENTENA */}
              {tab === "cuarentena" && (
                cuarentenaFiltrada.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-sm border border-dashed border-slate-300 rounded-xl">
                    No envió artículos a cuarentena {soloHoy ? "hoy" : ""}.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                        <tr>
                          <th className="p-2.5">Fecha Ingreso</th>
                          <th className="p-2.5">Código</th>
                          <th className="p-2.5">Descripción</th>
                          <th className="p-2.5">Origen</th>
                          <th className="p-2.5 text-right">Cant.</th>
                          <th className="p-2.5">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cuarentenaFiltrada.map((q) => (
                          <tr key={q.id} className="hover:bg-red-50/40">
                            <td className="p-2.5 text-slate-500 whitespace-nowrap">{fmtFecha(q.fecha_ingreso)}</td>
                            <td className="p-2.5 font-mono font-bold text-blue-600">{q.code}</td>
                            <td className="p-2.5 text-slate-600 max-w-[200px] truncate">{q.description || "—"}</td>
                            <td className="p-2.5 font-mono font-bold">{q.locator_origen}</td>
                            <td className="p-2.5 text-right font-bold text-red-600">{q.cantidad_fisica}</td>
                            <td className="p-2.5">
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                  q.estado === "CUARENTENA"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-emerald-100 text-emerald-700"
                                }`}
                              >
                                {q.estado}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {/* TAB 5: TAREAS */}
              {tab === "tareas" && (
                tareasFiltradas.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-sm border border-dashed border-slate-300 rounded-xl">
                    No tiene tareas registradas en este filtro.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                        <tr>
                          <th className="p-2.5">Ubicación</th>
                          <th className="p-2.5">Org</th>
                          <th className="p-2.5">Código</th>
                          <th className="p-2.5">Descripción</th>
                          <th className="p-2.5">Estado</th>
                          <th className="p-2.5">Actualizado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {tareasFiltradas.map((t) => (
                          <tr key={t.id} className="hover:bg-amber-50/40">
                            <td className="p-2.5 font-mono font-bold text-slate-700">{t.locator_sugerido}</td>
                            <td className="p-2.5 text-slate-500">{t.organization_code}</td>
                            <td className="p-2.5 font-mono font-bold text-blue-600">{t.item_code}</td>
                            <td className="p-2.5 text-slate-600 max-w-[200px] truncate">{t.item_descripcion || "—"}</td>
                            <td className="p-2.5">
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                  t.estado === "COMPLETADO"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {t.estado}
                              </span>
                            </td>
                            <td className="p-2.5 text-slate-500 whitespace-nowrap">{fmtFecha(t.updated_at || t.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}