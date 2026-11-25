import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Loader2,
  FileText,
  RefreshCw,
  Eye,
  Download,
  Pencil,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import { listarSolicitudes, formatearFecha } from "@/lib/tiempoExtra";
import { generarHtmlTiempoExtra } from "@/lib/generarPdfTiempoExtra";
import { exportarTiempoExtraExcel } from "@/lib/exportarExcelTiempoExtra";
import { ModalVerPdfTiempoExtra } from "./ModalVerPdfTiempoExtra";
import { ModalEditarSolicitud } from "./ModalEditarSolicitud";
import { ModalEliminarSolicitud } from "./ModalEliminarSolicitud";
import type { SolicitudTiempoExtra, BloqueTiempoExtra } from "@/lib/tiempoExtra";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

interface Fila {
  solicitud: SolicitudTiempoExtra;
  bloque: BloqueTiempoExtra;
  idxBloque: number;
}

interface Filtros {
  tipoFecha: "aplicacion" | "creacion";
  fechaDesde: string;
  fechaHasta: string;
  empleado: string;
  folio: string;
  horasMin: string;
  horasMax: string;
}

const FILTROS_INICIALES: Filtros = {
  tipoFecha: "aplicacion",
  fechaDesde: "",
  fechaHasta: "",
  empleado: "todos",
  folio: "",
  horasMin: "",
  horasMax: "",
};

const FILAS_POR_PAGINA = 10;

function hoyISO(): string {
  return new Date().toISOString().split("T")[0];
}

function lunesSemanaISO(): string {
  const d = new Date();
  const dia = d.getDay();
  const diff = dia === 0 ? -6 : 1 - dia;
  d.setDate(d.getDate() + diff);
  return d.toISOString().split("T")[0];
}

function domingoSemanaISO(): string {
  const d = new Date();
  const dia = d.getDay();
  const diff = dia === 0 ? 0 : 7 - dia;
  d.setDate(d.getDate() + diff);
  return d.toISOString().split("T")[0];
}

function primerDiaMesISO(): string {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().split("T")[0];
}

function fechaDeSolicitud(
  s: SolicitudTiempoExtra,
  tipo: "aplicacion" | "creacion",
  b: BloqueTiempoExtra
): string {
  if (tipo === "aplicacion") return b.fechaAplicacion;
  const d = new Date(s.creadaEn);
  return d.toISOString().split("T")[0];
}

function formatFechaCorta(ms: number): string {
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = d.getFullYear();
  return `${dd}/${mm}/${yy}`;
}

export function PaginaHistorialTiempoExtra() {
  const { usuario } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { usuarios } = useUsuarios();

  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIALES);
  const [pagina, setPagina] = useState(1);
  const [solicitudVer, setSolicitudVer] = useState<SolicitudTiempoExtra | null>(null);
  const [solicitudEditar, setSolicitudEditar] = useState<SolicitudTiempoExtra | null>(null);
  const [solicitudEliminar, setSolicitudEliminar] = useState<SolicitudTiempoExtra | null>(null);

  const {
    data: solicitudes = [],
    isLoading: cargando,
    isFetching,
  } = useQuery({
    queryKey: ["tiempo_extra_solicitudes"],
    queryFn: listarSolicitudes,
  });

  function actualizarFiltros(updater: (prev: Filtros) => Filtros) {
    setFiltros(updater);
    setPagina(1);
  }

  function refrescarHistorial() {
    queryClient.invalidateQueries({ queryKey: ["tiempo_extra_solicitudes"] });
  }

  const filasBase: Fila[] = useMemo(() => {
    const out: Fila[] = [];
    solicitudes.forEach((s) => {
      s.bloques.forEach((b, idx) => {
        out.push({ solicitud: s, bloque: b, idxBloque: idx });
      });
    });
    return out;
  }, [solicitudes]);

  const filasFiltradas = useMemo(() => {
    return filasBase.filter((f) => {
      const { solicitud: s, bloque: b } = f;
      const fechaRef = fechaDeSolicitud(s, filtros.tipoFecha, b);

      if (filtros.fechaDesde && fechaRef < filtros.fechaDesde) return false;
      if (filtros.fechaHasta && fechaRef > filtros.fechaHasta) return false;

      if (filtros.empleado !== "todos") {
        if (s.nombreCompleto !== filtros.empleado) return false;
      }

      if (filtros.folio) {
        const q = filtros.folio.toLowerCase();
        if (!s.folio.toLowerCase().includes(q)) return false;
      }

      const horas = parseFloat(b.totalHoras) || 0;
      if (filtros.horasMin && horas < parseFloat(filtros.horasMin)) return false;
      if (filtros.horasMax && horas > parseFloat(filtros.horasMax)) return false;

      return true;
    });
  }, [filasBase, filtros]);

  const totalHorasFiltradas = useMemo(() => {
    return filasFiltradas.reduce((acc, f) => acc + (parseFloat(f.bloque.totalHoras) || 0), 0);
  }, [filasFiltradas]);

  const totalPaginas = Math.max(1, Math.ceil(filasFiltradas.length / FILAS_POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const filasPagina = filasFiltradas.slice(
    (paginaActual - 1) * FILAS_POR_PAGINA,
    paginaActual * FILAS_POR_PAGINA
  );

  const esAdmin = usuario?.rol === "admin";
  const esAdminOSup = usuario?.rol === "admin" || usuario?.rol === "supervisor";

  function verPdf(fila: Fila) {
    setSolicitudVer(fila.solicitud);
  }

  async function descargarPdf(fila: Fila) {
    try {
      const html = await generarHtmlTiempoExtra({
        nombreCompleto: fila.solicitud.nombreCompleto,
        noEmpleado: fila.solicitud.noEmpleado,
        departamento: fila.solicitud.departamento,
        turno: fila.solicitud.turno,
        puesto: fila.solicitud.puesto,
        categoria: fila.solicitud.categoria,
        bloques: fila.solicitud.bloques,
      });
      const ventana = window.open("", "_blank");
      if (!ventana) {
        toast.error("Permite las ventanas emergentes");
        return;
      }
      ventana.document.write(html);
      ventana.document.close();
      setTimeout(() => {
        ventana.focus();
        ventana.print();
      }, 500);
    } catch (e: any) {
      console.error(e);
      toast.error("Error al generar el PDF: " + (e.message || "desconocido"));
    }
  }

  function editar(fila: Fila) {
    setSolicitudEditar(fila.solicitud);
  }

  function eliminar(fila: Fila) {
    setSolicitudEliminar(fila.solicitud);
  }

  function exportarExcel() {
    if (filasFiltradas.length === 0) {
      toast.error("No hay datos para exportar");
      return;
    }

    const solicitudesUnicas = new Map<string, SolicitudTiempoExtra>();
    filasFiltradas.forEach((f) => {
      if (!solicitudesUnicas.has(f.solicitud.id)) {
        solicitudesUnicas.set(f.solicitud.id, f.solicitud);
      }
    });

    try {
      const { filas, nombreArchivo } = exportarTiempoExtraExcel({
        solicitudes: Array.from(solicitudesUnicas.values()),
        titulo: "Tiempo_Extra",
      });
      toast.success(`Excel generado: ${filas} filas · ${nombreArchivo}`);
    } catch (e) {
      console.error(e);
      toast.error("Error al generar el Excel");
    }
  }

  function filtroHoy() {
    const h = hoyISO();
    actualizarFiltros((f) => ({ ...f, fechaDesde: h, fechaHasta: h }));
  }
  function filtroSemana() {
    actualizarFiltros((f) => ({
      ...f,
      fechaDesde: lunesSemanaISO(),
      fechaHasta: domingoSemanaISO(),
    }));
  }
  function filtroMes() {
    actualizarFiltros((f) => ({ ...f, fechaDesde: primerDiaMesISO(), fechaHasta: hoyISO() }));
  }
  function filtroTodo() {
    actualizarFiltros((f) => ({ ...f, fechaDesde: "", fechaHasta: "" }));
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const url =
                usuario?.rol === "operador"
                  ? "/operador/tiempo-extra"
                  : "/supervisor/tiempo-extra";
              navigate(url);
            }}
            className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:border-brand hover:text-brand transition"
            title="Volver"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
              <FileText className="w-8 h-8 text-slate-400" />
              Historial de Tiempo Extra
            </h1>
            <p className="text-slate-500 mt-1">
              {filasFiltradas.length} registro{filasFiltradas.length === 1 ? "" : "s"} ·{" "}
              <strong className="text-slate-700">
                {totalHorasFiltradas.toFixed(1)} hrs
              </strong>{" "}
              acumuladas
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={refrescarHistorial}
            disabled={cargando || isFetching}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition disabled:opacity-50"
          >
            {cargando || isFetching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            Refrescar
          </button>
          <button
            type="button"
            onClick={exportarExcel}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-green-300 hover:bg-green-50 hover:text-green-700 transition"
          >
            <Download className="w-4 h-4" />
            Excel
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap gap-4 items-center">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Filtrar por:
          </span>
          <div className="flex gap-2">
            {[
              { v: "aplicacion", l: "Fecha aplicación" },
              { v: "creacion", l: "Fecha creación" },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => actualizarFiltros((f) => ({ ...f, tipoFecha: o.v as any }))}
                className={cn(
                  "px-3 py-1.5 rounded-lg border text-xs font-semibold transition",
                  filtros.tipoFecha === o.v
                    ? "border-brand bg-brand/5 text-brand"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                )}
              >
                {o.l}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Desde</label>
            <input
              type="date"
              value={filtros.fechaDesde}
              onChange={(e) =>
                actualizarFiltros((f) => ({ ...f, fechaDesde: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Hasta</label>
            <input
              type="date"
              value={filtros.fechaHasta}
              onChange={(e) =>
                actualizarFiltros((f) => ({ ...f, fechaHasta: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>
          <div className="flex items-end gap-2 md:col-span-2">
            <button
              type="button"
              onClick={filtroHoy}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:border-brand hover:text-brand transition"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={filtroSemana}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:border-brand hover:text-brand transition"
            >
              Esta semana
            </button>
            <button
              type="button"
              onClick={filtroMes}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:border-brand hover:text-brand transition"
            >
              Este mes
            </button>
            <button
              type="button"
              onClick={filtroTodo}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:border-brand hover:text-brand transition"
            >
              Todo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Empleado</label>
            <select
              value={filtros.empleado}
              onChange={(e) =>
                actualizarFiltros((f) => ({ ...f, empleado: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              <option value="todos">Todos los empleados</option>
              {Object.values(usuarios).map((u) => (
                <option key={u.uid} value={u.nombre}>
                  {u.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Folio</label>
            <input
              type="text"
              placeholder="FO-XXXXXX"
              value={filtros.folio}
              onChange={(e) =>
                actualizarFiltros((f) => ({ ...f, folio: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Horas mín</label>
            <input
              type="number"
              step="0.5"
              placeholder="0"
              value={filtros.horasMin}
              onChange={(e) =>
                actualizarFiltros((f) => ({ ...f, horasMin: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Horas máx</label>
            <input
              type="number"
              step="0.5"
              placeholder="24"
              value={filtros.horasMax}
              onChange={(e) =>
                actualizarFiltros((f) => ({ ...f, horasMax: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => actualizarFiltros(() => FILTROS_INICIALES)}
          className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-brand transition"
        >
          <X className="w-3.5 h-3.5" />
          Limpiar filtros
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {cargando ? (
          <div className="p-12 text-center text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            Cargando solicitudes…
          </div>
        ) : filasFiltradas.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            No hay solicitudes que coincidan con los filtros
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-bold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-3">Folio</th>
                  <th className="px-3 py-3">Fecha</th>
                  <th className="px-3 py-3">Empleado</th>
                  <th className="px-3 py-3">No. Emp</th>
                  <th className="px-3 py-3">Depto</th>
                  <th className="px-3 py-3">Turno</th>
                  <th className="px-3 py-3">Puesto</th>
                  <th className="px-3 py-3">Categoría</th>
                  <th className="px-3 py-3 text-right">Horas</th>
                  <th className="px-3 py-3">Tipo día</th>
                  <th className="px-3 py-3">Motivo</th>
                  <th className="px-3 py-3">Descripción</th>
                  <th className="px-3 py-3">Creado por</th>
                  <th className="px-3 py-3">Fecha creación</th>
                  <th className="px-3 py-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filasPagina.map((fila, i) => (
                  <tr
                    key={`${fila.solicitud.id}-${fila.idxBloque}-${i}`}
                    className="hover:bg-slate-50/50"
                  >
                    <td className="px-3 py-3 font-mono text-xs font-semibold text-brand">
                      {fila.solicitud.folio}
                      {fila.solicitud.bloques.length > 1 && (
                        <span className="ml-1 text-slate-400">
                          ({fila.idxBloque + 1}/{fila.solicitud.bloques.length})
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatearFecha(fila.bloque.fechaAplicacion)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {fila.solicitud.nombreCompleto}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{fila.solicitud.noEmpleado}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {fila.solicitud.departamento}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{fila.solicitud.turno}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{fila.solicitud.puesto}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{fila.solicitud.categoria}</td>
                    <td className="px-3 py-3 text-right font-semibold">
                      {fila.bloque.totalHoras}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{fila.bloque.tipoDia}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{fila.bloque.motivo}</td>
                    <td className="px-3 py-3 max-w-xs truncate" title={fila.bloque.descripcion}>
                      {fila.bloque.descripcion || "—"}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {fila.solicitud.creadaPorNombre}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-500 text-xs">
                      {formatFechaCorta(fila.solicitud.creadaEn)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => verPdf(fila)}
                          title="Ver PDF"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand transition"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => descargarPdf(fila)}
                          title="Descargar PDF"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand transition"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {esAdmin && (
                          <button
                            type="button"
                            onClick={() => editar(fila)}
                            title="Editar"
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {esAdminOSup && (
                          <button
                            type="button"
                            onClick={() => eliminar(fila)}
                            title="Eliminar"
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!cargando && filasFiltradas.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 text-sm">
            <div className="text-slate-500 text-xs">
              Página {paginaActual} de {totalPaginas} · {filasFiltradas.length} registros (
              {totalHorasFiltradas.toFixed(1)} hrs)
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                disabled={paginaActual === 1}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                disabled={paginaActual === totalPaginas}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <ModalVerPdfTiempoExtra
        solicitud={solicitudVer}
        onClose={() => setSolicitudVer(null)}
      />

      <ModalEditarSolicitud
        solicitud={solicitudEditar}
        onClose={() => setSolicitudEditar(null)}
        onSaved={refrescarHistorial}
      />

      <ModalEliminarSolicitud
        solicitud={solicitudEliminar}
        onClose={() => setSolicitudEliminar(null)}
        onDeleted={refrescarHistorial}
      />
    </div>
  );
}