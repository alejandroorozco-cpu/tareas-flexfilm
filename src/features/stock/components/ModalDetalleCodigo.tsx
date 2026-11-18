import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { X, Loader2, MapPin, AlertTriangle, ClipboardList, History, ArrowRightLeft, Search, Package } from "lucide-react";

interface Props {
  code: string | null;
  onClose: () => void;
}

export function ModalDetalleCodigo({ code, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"ubicaciones" | "movimientos" | "tareas">("ubicaciones");

  const [ubicaciones, setUbicaciones] = useState<any[]>([]);
  const [cuarentena, setCuarentena] = useState<any[]>([]);
  const [tareas, setTareas] = useState<any[]>([]);
  const [historial, setHistorial] = useState<any[]>([]);
  const [transferencias, setTransferencias] = useState<any[]>([]);
  const [hallazgos, setHallazgos] = useState<any[]>([]);

  useEffect(() => {
    if (!code) return;
    const limpio = code.trim().toUpperCase();
    setTab("ubicaciones");
    void cargarTodoDelCodigo(limpio);
  }, [code]);

  const cargarTodoDelCodigo = async (codigo: string) => {
    setLoading(true);
    try {
      const [
        resStock,
        resCuarentena,
        resTareas,
        resHistorial,
        resTransferencias,
        resHallazgos,
      ] = await Promise.all([
        supabase
          .from("stock_almacen")
          .select("*")
          .eq("code", codigo)
          .order("locator", { ascending: true }),
        supabase
          .from("cuarentena_stock")
          .select("*")
          .eq("code", codigo)
          .order("fecha_ingreso", { ascending: false }),
        supabase
          .from("tareas_inventario")
          .select("*")
          .eq("item_code", codigo)
          .order("updated_at", { ascending: false }),
        supabase
          .from("historial_stock")
          .select("*")
          .eq("code", codigo)
          .order("fecha_cambio", { ascending: false })
          .limit(100),
        supabase
          .from("transferencias")
          .select("*")
          .eq("code", codigo)
          .order("fecha_cambio", { ascending: false })
          .limit(100),
        supabase
          .from("hallazgos_manuales")
          .select("*")
          .eq("codigo", codigo)
          .order("fecha", { ascending: false })
          .limit(100),
      ]);

      setUbicaciones(resStock.data || []);
      setCuarentena(resCuarentena.data || []);
      setTareas(resTareas.data || []);
      setHistorial(resHistorial.data || []);
      setTransferencias(resTransferencias.data || []);
      setHallazgos(resHallazgos.data || []);
    } catch (e) {
      console.error("Error cargando detalle del código:", e);
    } finally {
      setLoading(false);
    }
  };

  if (!code) return null;

  const descripcionPrincipal =
    ubicaciones.find((u) => u.description)?.description ||
    tareas.find((t) => t.item_descripcion)?.item_descripcion ||
    hallazgos.find((h) => h.descripcion)?.descripcion ||
    cuarentena.find((c) => c.description)?.description ||
    "Sin descripción registrada";

  const uomPrincipal = ubicaciones.find((u) => u.uom)?.uom || "";
  const totalERP = ubicaciones.reduce((acc, u) => acc + (Number(u.quantity) || 0), 0);
  const totalFisico = ubicaciones.reduce(
    (acc, u) => acc + (u.cantidad !== null && u.cantidad !== undefined ? Number(u.cantidad) : 0),
    0
  );
  const cuarentenaActiva = cuarentena.filter((c) => c.estado === "CUARENTENA");
  const totalCuarentena = cuarentenaActiva.reduce((acc, c) => acc + (Number(c.cantidad_fisica) || 0), 0);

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

  const totalMovimientos = historial.length + transferencias.length + hallazgos.length;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 bg-blue-600 text-white font-mono font-bold text-base sm:text-lg px-3 py-0.5 rounded-lg">
                <Package className="w-4 h-4" />
                {code.toUpperCase()}
              </span>
              {uomPrincipal && (
                <span className="text-xs bg-slate-700 text-slate-200 px-2 py-0.5 rounded font-semibold">
                  UOM: {uomPrincipal}
                </span>
              )}
              <span className="text-xs bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded font-bold">
                {ubicaciones.length} {ubicaciones.length === 1 ? "ubicación" : "ubicaciones"}
              </span>
              {totalCuarentena > 0 && (
                <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded font-bold animate-pulse">
                  ⚠️ En Cuarentena: {totalCuarentena}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5 line-clamp-2">{descripcionPrincipal}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition shrink-0"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* RESUMEN RÁPIDO */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-slate-50 border-b border-slate-200 text-xs">
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-400">Ubicaciones</div>
            <div className="text-base font-extrabold text-slate-800">{ubicaciones.length}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-400">Total ERP</div>
            <div className="text-base font-extrabold text-blue-600">{totalERP.toLocaleString()}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-400">Total Físico Contado</div>
            <div className="text-base font-extrabold text-emerald-600">{totalFisico.toLocaleString()}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-400">En Cuarentena</div>
            <div className={`text-base font-extrabold ${totalCuarentena > 0 ? "text-red-600" : "text-slate-400"}`}>
              {totalCuarentena.toLocaleString()}
            </div>
          </div>
        </div>

        {/* TABS */}
        <div className="flex border-b border-slate-200 bg-white px-3 pt-2 gap-1 overflow-x-auto">
          <button
            onClick={() => setTab("ubicaciones")}
            className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-t-lg flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              tab === "ubicaciones"
                ? "border-blue-600 text-blue-600 bg-blue-50/50"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <MapPin className="w-4 h-4" />
            Dónde está ({ubicaciones.length})
          </button>
          <button
            onClick={() => setTab("movimientos")}
            className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-t-lg flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              tab === "movimientos"
                ? "border-indigo-600 text-indigo-600 bg-indigo-50/50"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <History className="w-4 h-4" />
            Historial y Movimientos ({totalMovimientos})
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
            Asignaciones y Cuarentena ({tareas.length + cuarentena.length})
          </button>
        </div>

        {/* CONTENIDO */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              <span className="text-sm font-medium">Consultando todo el historial del código...</span>
            </div>
          ) : (
            <>
              {/* TAB 1: UBICACIONES EN STOCK_ALMACEN */}
              {tab === "ubicaciones" && (
                <div className="space-y-3">
                  {ubicaciones.length === 0 ? (
                    <div className="text-center py-10 text-slate-400 text-sm border border-dashed border-slate-300 rounded-xl">
                      Este código no aparece en ninguna ubicación activa de <b>stock_almacen</b>.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                          <tr>
                            <th className="p-2.5">Ubicación</th>
                            <th className="p-2.5">Org</th>
                            <th className="p-2.5 text-right">ERP</th>
                            <th className="p-2.5 text-right">Físico</th>
                            <th className="p-2.5 text-right">Dif</th>
                            <th className="p-2.5">Estado / Caducidad</th>
                            <th className="p-2.5">Comentarios</th>
                            <th className="p-2.5">Responsable / Fecha</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {ubicaciones.map((u) => {
                            const erp = Number(u.quantity) || 0;
                            const tieneFisico = u.cantidad !== null && u.cantidad !== undefined;
                            const fisico = tieneFisico ? Number(u.cantidad) : 0;
                            const diff = tieneFisico ? fisico - erp : 0;
                            return (
                              <tr key={u.id} className="hover:bg-blue-50/50">
                                <td className="p-2.5">
                                  <span className="bg-slate-800 text-white font-mono font-bold px-2 py-0.5 rounded">
                                    {u.locator || "SIN LOCATOR"}
                                  </span>
                                </td>
                                <td className="p-2.5 font-semibold text-slate-600">{u.organization_code || "—"}</td>
                                <td className="p-2.5 text-right font-medium text-slate-700">{erp}</td>
                                <td className="p-2.5 text-right font-bold text-blue-700">
                                  {tieneFisico ? fisico : <span className="text-slate-300">Sin contar</span>}
                                </td>
                                <td className="p-2.5 text-right font-bold">
                                  {!tieneFisico ? (
                                    <span className="text-slate-300">—</span>
                                  ) : diff === 0 ? (
                                    <span className="text-slate-400">0</span>
                                  ) : diff > 0 ? (
                                    <span className="text-emerald-600">+{diff}</span>
                                  ) : (
                                    <span className="text-red-600">{diff}</span>
                                  )}
                                </td>
                                <td className="p-2.5">
                                  <div className="space-y-0.5">
                                    {u.estado && (
                                      <span className="inline-block bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-semibold">
                                        {u.estado}
                                      </span>
                                    )}
                                    {u.fecha_caducidad && (
                                      <div className="text-[11px] text-amber-700 font-medium">
                                        Cad: {u.fecha_caducidad}
                                      </div>
                                    )}
                                    {!u.estado && !u.fecha_caducidad && <span className="text-slate-300">—</span>}
                                  </div>
                                </td>
                                <td className="p-2.5 text-slate-600 max-w-[180px]">{u.comentarios || "—"}</td>
                                <td className="p-2.5 whitespace-nowrap">
                                  <div className="font-semibold text-slate-700">
                                    {u.modificado_por ? u.modificado_por.split("@")[0] : "—"}
                                  </div>
                                  <div className="text-[10px] text-slate-400">{fmtFecha(u.fecha_cambio)}</div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: HISTORIAL DE CONTEOS, TRANSFERENCIAS Y HALLAZGOS */}
              {tab === "movimientos" && (
                <div className="space-y-5">
                  {/* Conteos */}
                  <div>
                    <h4 className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-blue-600" />
                      Historial de Conteos ({historial.length})
                    </h4>
                    {historial.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-lg">Sin cambios de cantidad registrados.</p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                            <tr>
                              <th className="p-2">Fecha</th>
                              <th className="p-2">Ubicación</th>
                              <th className="p-2">Org</th>
                              <th className="p-2">Cambio</th>
                              <th className="p-2">Responsable</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {historial.map((h) => (
                              <tr key={h.id} className="hover:bg-slate-50">
                                <td className="p-2 text-slate-500 whitespace-nowrap">{fmtFecha(h.fecha_cambio || h.created_at)}</td>
                                <td className="p-2 font-mono font-bold text-slate-700">{h.locator || "—"}</td>
                                <td className="p-2 text-slate-500">{h.organization_code || "—"}</td>
                                <td className="p-2 font-bold text-blue-700">
                                  {h.cantidad_anterior ?? "—"} → {h.cantidad_nueva}
                                </td>
                                <td className="p-2 text-slate-700 font-medium">{h.responsable || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Transferencias */}
                  <div>
                    <h4 className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />
                      Transferencias ({transferencias.length})
                    </h4>
                    {transferencias.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-lg">Sin transferencias registradas.</p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                            <tr>
                              <th className="p-2">Fecha</th>
                              <th className="p-2">Origen → Destino</th>
                              <th className="p-2">Org</th>
                              <th className="p-2">Cantidad</th>
                              <th className="p-2">Responsable</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {transferencias.map((t) => (
                              <tr key={t.id} className="hover:bg-slate-50">
                                <td className="p-2 text-slate-500 whitespace-nowrap">{fmtFecha(t.fecha_cambio || t.created_at)}</td>
                                <td className="p-2 font-mono font-bold text-indigo-700">
                                  {t.locator} → {t.ubicacion_nueva}
                                </td>
                                <td className="p-2 text-slate-500">{t.organization_code || "—"}</td>
                                <td className="p-2 font-bold text-slate-800">{t.cantidad}</td>
                                <td className="p-2 text-slate-700 font-medium">{t.responsable || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Hallazgos */}
                  <div>
                    <h4 className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-cyan-600" />
                      Hallazgos Manuales ({hallazgos.length})
                    </h4>
                    {hallazgos.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-lg">Sin hallazgos manuales.</p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                            <tr>
                              <th className="p-2">Fecha</th>
                              <th className="p-2">Ubicación</th>
                              <th className="p-2">Org</th>
                              <th className="p-2">Cantidad</th>
                              <th className="p-2">Responsable</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {hallazgos.map((h) => (
                              <tr key={h.id} className="hover:bg-slate-50">
                                <td className="p-2 text-slate-500 whitespace-nowrap">{fmtFecha(h.fecha || h.created_at)}</td>
                                <td className="p-2 font-mono font-bold text-cyan-700">{h.ubicacion || "—"}</td>
                                <td className="p-2 text-slate-500">{h.organizacion || "—"}</td>
                                <td className="p-2 font-bold text-slate-800">{h.cantidad}</td>
                                <td className="p-2 text-slate-700 font-medium">{h.responsable || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: TAREAS Y CUARENTENA */}
              {tab === "tareas" && (
                <div className="space-y-5">
                  {/* Cuarentena */}
                  <div>
                    <h4 className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                      Registros en Cuarentena ({cuarentena.length})
                    </h4>
                    {cuarentena.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-lg">Nunca ha estado en cuarentena.</p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                            <tr>
                              <th className="p-2">Fecha Ingreso</th>
                              <th className="p-2">Origen</th>
                              <th className="p-2">Ubicación Actual</th>
                              <th className="p-2">Cant.</th>
                              <th className="p-2">Estado</th>
                              <th className="p-2">Reportado por</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {cuarentena.map((c) => (
                              <tr key={c.id} className="hover:bg-slate-50">
                                <td className="p-2 text-slate-500 whitespace-nowrap">{fmtFecha(c.fecha_ingreso)}</td>
                                <td className="p-2 font-mono font-bold">{c.locator_origen}</td>
                                <td className="p-2 font-mono text-slate-600">{c.locator_actual || "—"}</td>
                                <td className="p-2 font-bold text-red-600">{c.cantidad_fisica}</td>
                                <td className="p-2">
                                  <span
                                    className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                      c.estado === "CUARENTENA"
                                        ? "bg-red-100 text-red-700"
                                        : "bg-emerald-100 text-emerald-700"
                                    }`}
                                  >
                                    {c.estado}
                                  </span>
                                </td>
                                <td className="p-2 text-slate-700">{c.usuario_email || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Tareas Asignadas */}
                  <div>
                    <h4 className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
                      <ClipboardList className="w-3.5 h-3.5 text-amber-600" />
                      Tareas de Conteo ({tareas.length})
                    </h4>
                    {tareas.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-lg">No tiene tareas de conteo asignadas.</p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 text-slate-600 uppercase font-bold">
                            <tr>
                              <th className="p-2">Ubicación</th>
                              <th className="p-2">Org</th>
                              <th className="p-2">Asignado a</th>
                              <th className="p-2">Estado</th>
                              <th className="p-2">Actualizado</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {tareas.map((t) => (
                              <tr key={t.id} className="hover:bg-slate-50">
                                <td className="p-2 font-mono font-bold text-slate-700">{t.locator_sugerido}</td>
                                <td className="p-2 text-slate-500">{t.organization_code}</td>
                                <td className="p-2 font-semibold text-slate-700">{t.usuario_email || "—"}</td>
                                <td className="p-2">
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
                                <td className="p-2 text-slate-500 whitespace-nowrap">{fmtFecha(t.updated_at || t.created_at)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}