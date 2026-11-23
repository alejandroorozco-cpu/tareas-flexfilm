import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Printer,
  Edit3,
  Ban,
  Truck,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  RefreshCw,
  Copy,
  ExternalLink,
  ClipboardCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import type {
  EntradaProveedorRow,
  EstatusFO005,
  EtapaOperativaFO005,
  RegistroFO005Json,
} from "./types";
import {
  cancelarRegistroFO005Rpc,
  crearRegistroVacio,
  guardarEtapaFO005Rpc,
  listarRegistrosFO005,
  normalizarRegistro,
  obtenerRegistroFO005PorFolio,
  obtenerRegistroFO005PorId,
} from "./services/entradaProveedoresService";
import { imprimirFormatoFO005 } from "./services/imprimirFO005";
import { FormularioFO005 } from "./components/FormularioFO005";

interface Props {
  modoPublicoVigilancia?: boolean;
}

export function PaginaEntradaProveedores({ modoPublicoVigilancia = false }: Props) {
  const { usuario } = useAuthStore();
  const actorRol = modoPublicoVigilancia
    ? "vigilancia_publica"
    : String(usuario?.rol || "usuario");
  const esAdmin =
    !modoPublicoVigilancia &&
    (usuario?.rol === "admin" || usuario?.rol === "supervisor");

  const paramsUrl = useMemo(() => new URLSearchParams(window.location.search), []);
  const folioUrlInicial = paramsUrl.get("folio")?.toUpperCase() || "";

  const [registros, setRegistros] = useState<EntradaProveedorRow[]>([]);
  const [cargando, setCargando] = useState(true);
  const [abriendoId, setAbriendoId] = useState<number | null>(null);
  const [guardando, setGuardando] = useState(false);

  const [busqueda, setBusqueda] = useState(folioUrlInicial);
  const [filtroEstatus, setFiltroEstatus] = useState<"TODOS" | EstatusFO005>("TODOS");

  const [modoFormulario, setModoFormulario] = useState(false);
  const [registroEditando, setRegistroEditando] = useState<EntradaProveedorRow | null>(null);
  const [datosFormulario, setDatosFormulario] = useState<RegistroFO005Json>(crearRegistroVacio());

  const [ultimoFolioGenerado, setUltimoFolioGenerado] = useState<string | null>(null);
  const [modalCancelarRow, setModalCancelarRow] = useState<EntradaProveedorRow | null>(null);
  const [motivoCancelacion, setMotivoCancelacion] = useState("");
  const [cancelando, setCancelando] = useState(false);

  const cargarDatos = async () => {
    setCargando(true);
    try {
      const lista = await listarRegistrosFO005();
      setRegistros(lista);

      if (folioUrlInicial) {
        const encontrado = await obtenerRegistroFO005PorFolio(folioUrlInicial);
        if (encontrado) {
          setRegistroEditando(encontrado);
          setDatosFormulario(normalizarRegistro(encontrado.datos_json, encontrado.folio));
          setModoFormulario(true);
        }
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al cargar registros");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarDatos();
  }, []);

  const handleNuevo = () => {
    const nuevo = crearRegistroVacio(modoPublicoVigilancia ? "" : usuario?.nombre || "");
    setRegistroEditando(null);
    setDatosFormulario(nuevo);
    setModoFormulario(true);
  };

  const handleEditar = async (row: EntradaProveedorRow) => {
    setAbriendoId(row.id);
    try {
      const completo = await obtenerRegistroFO005PorId(row.id);
      const normalizado = normalizarRegistro(completo.datos_json, completo.folio);
      setRegistroEditando(completo);
      setDatosFormulario(normalizado);
      setModoFormulario(true);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al abrir expediente");
    } finally {
      setAbriendoId(null);
    }
  };

  const handleImprimirFila = async (row: EntradaProveedorRow) => {
    setAbriendoId(row.id);
    try {
      const completo = await obtenerRegistroFO005PorId(row.id);
      const normalizado = normalizarRegistro(completo.datos_json, completo.folio);
      imprimirFormatoFO005(normalizado, {
        estatus: completo.estatus,
        canceladoMotivo: completo.cancelado_motivo,
        canceladoPor: completo.cancelado_por_nombre,
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al preparar impresión");
    } finally {
      setAbriendoId(null);
    }
  };

  const handleGuardarEtapa = async (
    datos: RegistroFO005Json,
    etapa: EtapaOperativaFO005,
    motivoAjuste?: string,
    datosAnteriores?: RegistroFO005Json
  ) => {
    setGuardando(true);
    try {
      const userId = String(
        usuario?.uid || (modoPublicoVigilancia ? `caseta-${datos.numRelojEntrada || "publica"}` : "sistema")
      );
      const usuarioNombre = modoPublicoVigilancia
        ? (etapa === "SALIDA_VIGILANCIA" ? datos.nombreVigilanciaSalida : datos.usuario)
        : usuario?.nombre || "Usuario Sistema";

      const guardado = await guardarEtapaFO005Rpc({
        idExistente: registroEditando?.id ?? null,
        userId,
        etapa,
        usuarioNombre,
        actorRol,
        datos,
        motivoAjuste,
        datosAnteriores,
      });

      if (!registroEditando) {
        setUltimoFolioGenerado(guardado.folio);
      }

      toast.success(
        etapa === "AJUSTE_AUDITADO"
          ? `Ajuste auditado guardado en folio ${guardado.folio}`
          : `Folio ${guardado.folio} actualizado (${guardado.estatus})`
      );
      setModoFormulario(false);
      setRegistroEditando(null);
      await cargarDatos();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setGuardando(false);
    }
  };

  const handleConfirmarCancelacion = async () => {
    if (!modalCancelarRow) return;
    if (motivoCancelacion.trim().length < 10) {
      toast.error("Escribe el motivo de cancelación (mínimo 10 caracteres).");
      return;
    }
    setCancelando(true);
    try {
      await cancelarRegistroFO005Rpc({
        id: modalCancelarRow.id,
        actorUid: String(usuario?.uid || "sistema"),
        actorNombre: usuario?.nombre || "Administrador",
        actorRol,
        motivo: motivoCancelacion.trim(),
      });
      toast.success(`Folio ${modalCancelarRow.folio} cancelado con trazabilidad`);
      setModalCancelarRow(null);
      setMotivoCancelacion("");
      await cargarDatos();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al cancelar folio");
    } finally {
      setCancelando(false);
    }
  };

  const copiarEnlace = (rutaRelativa: string, etiqueta: string) => {
    const full = `${window.location.origin}${rutaRelativa}`;
    navigator.clipboard.writeText(full);
    toast.success(`Enlace copiado: ${etiqueta}`);
  };

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return registros.filter((r) => {
      if (filtroEstatus !== "TODOS" && r.estatus !== filtroEstatus) return false;
      if (!q) return true;
      return (
        r.folio.toLowerCase().includes(q) ||
        r.proveedor.toLowerCase().includes(q) ||
        r.placa.toLowerCase().includes(q) ||
        (r.chofer || "").toLowerCase().includes(q) ||
        (r.orden_compra || "").toLowerCase().includes(q)
      );
    });
  }, [registros, busqueda, filtroEstatus]);

  const countEnPlanta = useMemo(
    () => registros.filter((r) => r.estatus === "EN_PLANTA").length,
    [registros]
  );
  const countVerificados = useMemo(
    () => registros.filter((r) => r.estatus === "VERIFICADO").length,
    [registros]
  );
  const countListoSalida = useMemo(
    () => registros.filter((r) => r.estatus === "LISTO_SALIDA").length,
    [registros]
  );

  const renderBadgeEstatus = (est: EstatusFO005) => {
    switch (est) {
      case "EN_PLANTA":
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
            EN PLANTA (PEND. ALMACÉN)
          </span>
        );
      case "VERIFICADO":
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">
            VERIFICADO ALMACÉN
          </span>
        );
      case "LISTO_SALIDA":
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800">
            LISTO PARA SALIDA
          </span>
        );
      case "CERRADO":
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
            CERRADO
          </span>
        );
      case "CANCELADO":
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
            CANCELADO
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-blue-700" />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              {modoPublicoVigilancia
                ? "Caseta Vigilancia · Control de Accesos (FO-ALM-005)"
                : "Almacén · Recepción de Proveedores (FO-ALM-005)"}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {modoPublicoVigilancia
              ? "Registra entradas y cierra salidas una vez que Almacén autorice la unidad"
              : "Consulta datos de caseta y realiza verificación y autorización de salida"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!modoPublicoVigilancia && (
            <button
              type="button"
              onClick={() => copiarEnlace("/vigilancia-entrada", "Link Público Vigilancia (Sin Login)")}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
              title="Copiar enlace público para tableta/PC de Vigilancia"
            >
              <ExternalLink className="w-3.5 h-3.5 text-blue-700" /> Link Público Vigilancia
            </button>
          )}

          {!modoFormulario && modoPublicoVigilancia && (
            <button
              type="button"
              onClick={handleNuevo}
              className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nueva Entrada
            </button>
          )}
        </div>
      </div>

      {ultimoFolioGenerado && !modoFormulario && (
        <div className="p-4 rounded-2xl bg-blue-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
          <div>
            <div className="text-xs uppercase tracking-wider text-blue-300 font-bold">
              Folio Generado en Caseta · Entregar a Almacén
            </div>
            <div className="text-2xl font-black tracking-wide mt-0.5">{ultimoFolioGenerado}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(ultimoFolioGenerado);
                toast.success(`Folio ${ultimoFolioGenerado} copiado`);
              }}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> Copiar Folio
            </button>
            <button
              type="button"
              onClick={() =>
                copiarEnlace(
                  `/supervisor/entrada-proveedores?folio=${ultimoFolioGenerado}`,
                  `Acceso directo Almacén ${ultimoFolioGenerado}`
                )
              }
              className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Copiar Link Directo Almacén
            </button>
          </div>
        </div>
      )}

      {modoFormulario ? (
        <FormularioFO005
          registroId={registroEditando?.id ?? null}
          registroInicial={datosFormulario}
          estatusActual={registroEditando?.estatus ?? "EN_PLANTA"}
          esEdicion={Boolean(registroEditando)}
          modoVigilancia={modoPublicoVigilancia}
          esAdmin={esAdmin}
          usuarioNombre={usuario?.nombre || ""}
          canceladoInfo={
            registroEditando?.estatus === "CANCELADO"
              ? {
                  por: registroEditando.cancelado_por_nombre || "Administrador",
                  motivo: registroEditando.cancelado_motivo || "Sin motivo",
                  fecha: registroEditando.cancelado_en || registroEditando.actualizado_en,
                }
              : null
          }
          guardando={guardando}
          onGuardarEtapa={handleGuardarEtapa}
          onCancelar={() => {
            setModoFormulario(false);
            setRegistroEditando(null);
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">En Planta</div>
                <div className="text-xl font-bold text-amber-600">{countEnPlanta}</div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">Verificados</div>
                <div className="text-xl font-bold text-indigo-600">{countVerificados}</div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">Listos Salida</div>
                <div className="text-xl font-bold text-sky-600">{countListoSalida}</div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">Total Hist.</div>
                <div className="text-xl font-bold text-slate-900">{registros.length}</div>
              </div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar folio (ej. 000001), proveedor, placas u órdenes de compra..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ["TODOS", "EN_PLANTA", "VERIFICADO", "LISTO_SALIDA", "CERRADO", "CANCELADO"] as const
              ).map((est) => (
                <button
                  key={est}
                  type="button"
                  onClick={() => setFiltroEstatus(est)}
                  className={`px-2.5 py-2 rounded-xl text-[11px] font-bold transition ${
                    filtroEstatus === est
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {est === "TODOS"
                    ? "Todos"
                    : est === "EN_PLANTA"
                    ? "En Planta"
                    : est === "VERIFICADO"
                    ? "Verificados"
                    : est === "LISTO_SALIDA"
                    ? "Listos Salida"
                    : est === "CERRADO"
                    ? "Cerrados"
                    : "Cancelados"}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void cargarDatos()}
                className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600"
                title="Actualizar lista"
              >
                <RefreshCw className={`w-4 h-4 ${cargando ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Folio</th>
                    <th className="py-3 px-4">Entrada</th>
                    <th className="py-3 px-4">Proveedor</th>
                    <th className="py-3 px-4">Placas / Chofer</th>
                    <th className="py-3 px-4">Órdenes Compra / Área</th>
                    <th className="py-3 px-4">Estatus</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {cargando ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Cargando registros FO-ALM-005...
                      </td>
                    </tr>
                  ) : filtrados.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No hay registros que coincidan con la búsqueda.
                      </td>
                    </tr>
                  ) : (
                    filtrados.map((row) => (
                      <tr
                        key={row.id}
                        className={`transition ${
                          row.estatus === "CANCELADO"
                            ? "bg-rose-50/30 opacity-80"
                            : "hover:bg-slate-50/80"
                        }`}
                      >
                        <td className="py-3 px-4 font-bold text-red-700 whitespace-nowrap">
                          {row.folio}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {row.fecha_hora_entrada}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800">
                          {row.proveedor}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800 text-xs">{row.placa}</div>
                          <div className="text-xs text-slate-500">{row.chofer || "—"}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-xs font-medium text-slate-700">
                            {row.orden_compra || "—"}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {row.area_destino || ""}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {renderBadgeEstatus(row.estatus)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={abriendoId === row.id}
                              onClick={() => void handleImprimirFila(row)}
                              className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                              title="Imprimir Formato 1:1"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={abriendoId === row.id}
                              onClick={() => void handleEditar(row)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50 ${
                                modoPublicoVigilancia && row.estatus === "LISTO_SALIDA"
                                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                  : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                              }`}
                              title="Abrir expediente y bitácora"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              {abriendoId === row.id
                                ? "Abriendo..."
                                : modoPublicoVigilancia && row.estatus === "LISTO_SALIDA"
                                ? "Cerrar Salida"
                                : "Abrir"}
                            </button>
                            {esAdmin && row.estatus !== "CANCELADO" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalCancelarRow(row);
                                  setMotivoCancelacion("");
                                }}
                                className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                                title="Cancelar folio (Auditado)"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {modalCancelarRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-rose-900 text-sm flex items-center gap-2">
                <Ban className="w-4 h-4 text-rose-600" />
                Cancelar Folio {modalCancelarRow.folio}
              </h3>
              <button
                type="button"
                onClick={() => setModalCancelarRow(null)}
                className="p-1 rounded hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Para cumplir con la auditoría de folios consecutivos, el expediente{" "}
              <strong>{modalCancelarRow.folio}</strong> ({modalCancelarRow.proveedor}) no se elimina;
              quedará marcado como <strong>CANCELADO</strong> con tu usuario y motivo en la bitácora.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Motivo obligatorio de cancelación (mínimo 10 caracteres) *
              </label>
              <textarea
                rows={3}
                value={motivoCancelacion}
                onChange={(e) => setMotivoCancelacion(e.target.value)}
                placeholder="Ej. Unidad ingresada por error de caseta; proveedor equivocado..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={cancelando}
                onClick={() => setModalCancelarRow(null)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={cancelando || motivoCancelacion.trim().length < 10}
                onClick={() => void handleConfirmarCancelacion()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {cancelando ? "Cancelando..." : "Confirmar Cancelación Auditada"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
