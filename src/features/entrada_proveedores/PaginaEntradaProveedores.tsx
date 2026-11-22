import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Printer,
  Edit3,
  Trash2,
  Truck,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  RefreshCw,
  Copy,
  ExternalLink,
  ClipboardCheck,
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
  crearRegistroVacio,
  eliminarRegistroFO005Rpc,
  guardarEtapaFO005Rpc,
  listarRegistrosFO005,
  normalizarRegistro,
} from "./services/entradaProveedoresService";
import { imprimirFormatoFO005 } from "./services/imprimirFO005";
import { FormularioFO005 } from "./components/FormularioFO005";

interface Props {
  modoPublicoVigilancia?: boolean;
}

export function PaginaEntradaProveedores({ modoPublicoVigilancia = false }: Props) {
  const { usuario } = useAuthStore();
  const esAdmin = !modoPublicoVigilancia && (usuario?.rol === "admin" || usuario?.rol === "supervisor");

  const paramsUrl = useMemo(() => new URLSearchParams(window.location.search), []);
  const folioUrlInicial = paramsUrl.get("folio")?.toUpperCase() || "";

  const [registros, setRegistros] = useState<EntradaProveedorRow[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [busqueda, setBusqueda] = useState(folioUrlInicial);
  const [filtroEstatus, setFiltroEstatus] = useState<"TODOS" | EstatusFO005>("TODOS");

  const [modoFormulario, setModoFormulario] = useState(false);
  const [registroEditando, setRegistroEditando] = useState<EntradaProveedorRow | null>(null);
  const [datosFormulario, setDatosFormulario] = useState<RegistroFO005Json>(crearRegistroVacio());

  const [ultimoFolioGenerado, setUltimoFolioGenerado] = useState<string | null>(null);
  const [confirmandoEliminarId, setConfirmandoEliminarId] = useState<number | null>(null);

  const cargarDatos = async () => {
    setCargando(true);
    try {
      const lista: EntradaProveedorRow[] = await listarRegistrosFO005();
      setRegistros(lista);

      if (folioUrlInicial) {
        const encontrado = lista.find((r: EntradaProveedorRow) => r.folio.toUpperCase() === folioUrlInicial);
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
    const nuevo = crearRegistroVacio(usuario?.nombre || (modoPublicoVigilancia ? "Vigilancia Caseta" : ""));
    setRegistroEditando(null);
    setDatosFormulario(nuevo);
    setModoFormulario(true);
  };

  const handleEditar = (row: EntradaProveedorRow) => {
    const normalizado = normalizarRegistro(row.datos_json, row.folio);
    setRegistroEditando(row);
    setDatosFormulario(normalizado);
    setModoFormulario(true);
  };

  const handleGuardarEtapa = async (
    datos: RegistroFO005Json,
    etapa: EtapaOperativaFO005,
    motivoAjuste?: string,
    datosAnteriores?: RegistroFO005Json
  ) => {
    setGuardando(true);
    try {
      const userId = String(usuario?.uid || (modoPublicoVigilancia ? "vigilancia-publica" : "sistema"));
      const usuarioNombre =
        usuario?.nombre || (modoPublicoVigilancia ? "Vigilancia Caseta" : "Usuario Sistema");

      const guardado = await guardarEtapaFO005Rpc({
        idExistente: registroEditando?.id ?? null,
        userId,
        etapa,
        usuarioNombre,
        datos,
        motivoAjuste,
        datosAnteriores,
      });

      if (!registroEditando) {
        setUltimoFolioGenerado(guardado.folio);
      }

      toast.success(
        motivoAjuste
          ? `Ajuste guardado con trazabilidad en ${guardado.folio}`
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

  const handleEliminar = async (id: number) => {
    try {
      await eliminarRegistroFO005Rpc(id);
      toast.success("Registro eliminado");
      setConfirmandoEliminarId(null);
      await cargarDatos();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar");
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
          usuarioNombre={usuario?.nombre || (modoPublicoVigilancia ? "Vigilancia Caseta" : "")}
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
              {(["TODOS", "EN_PLANTA", "VERIFICADO", "LISTO_SALIDA", "CERRADO"] as const).map(
                (est) => (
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
                      : "Cerrados"}
                  </button>
                )
              )}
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
                      <tr key={row.id} className="hover:bg-slate-50/80 transition">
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
                              onClick={() => imprimirFormatoFO005(row.datos_json)}
                              className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                              title="Imprimir Formato 1:1"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditar(row)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${
                                modoPublicoVigilancia && row.estatus === "LISTO_SALIDA"
                                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                  : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                              }`}
                              title="Abrir expediente"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              {modoPublicoVigilancia && row.estatus === "LISTO_SALIDA"
                                ? "Cerrar Salida"
                                : "Abrir"}
                            </button>
                            {esAdmin && (
                              <>
                                {confirmandoEliminarId === row.id ? (
                                  <div className="inline-flex items-center gap-1 ml-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleEliminar(row.id)}
                                      className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold"
                                    >
                                      Sí
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmandoEliminarId(null)}
                                      className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-[11px] font-bold"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmandoEliminarId(row.id)}
                                    className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                                    title="Eliminar registro"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </>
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
    </div>
  );
}