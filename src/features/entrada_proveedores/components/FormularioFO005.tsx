import React, { useEffect, useRef, useState } from "react";
import {
  Printer,
  Save,
  CheckCircle2,
  X,
  ShieldCheck,
  Warehouse,
  LogOut,
  CheckCheck,
  Plus,
  Trash2,
  ClipboardCheck,
  Lock,
  History,
  AlertTriangle,
  Ban,
} from "lucide-react";
import { toast } from "sonner";
import type {
  CumpleFO005,
  EstatusFO005,
  EtapaOperativaFO005,
  RegistroAuditoriaFO005,
  RegistroFO005Json,
  TipoEntradaCatalogo,
  TipoEventoAuditoriaFO005,
  ValorCumple,
} from "../types";
import {
  gestionarTiposEntradaRpc,
  listarAuditoriaFO005,
  parsearOrdenesCompra,
} from "../services/entradaProveedoresService";
import { imprimirFormatoFO005 } from "../services/imprimirFO005";
import { FirmaCanvas } from "./FirmaCanvas";

interface Props {
  registroId: number | null;
  registroInicial: RegistroFO005Json;
  estatusActual: EstatusFO005;
  esEdicion: boolean;
  modoVigilancia: boolean;
  esAdmin: boolean;
  usuarioNombre: string;
  canceladoInfo?: {
    por: string;
    motivo: string;
    fecha: string;
  } | null;
  guardando: boolean;
  onGuardarEtapa: (
    datos: RegistroFO005Json,
    etapa: EtapaOperativaFO005,
    motivoAjuste?: string,
    datosAnteriores?: RegistroFO005Json
  ) => Promise<void>;
  onCancelar: () => void;
}

const ITEMS_TRANSPORTE: { key: keyof CumpleFO005; label: string }[] = [
  { key: "transp_limpia", label: "Unidad limpia y en buenas condiciones (sin golpes severos, huecos)" },
  { key: "transp_extintor", label: "Porta-extintor y extintor vigente" },
  { key: "transp_reversa", label: "Sonido de reversa funcionando" },
  { key: "transp_fugas", label: "Libre de fugas de aceite / agua / diésel" },
  { key: "transp_escape", label: "Escape en buenas condiciones" },
];

const ITEMS_OPERADOR: { key: keyof CumpleFO005; label: string }[] = [
  { key: "oper_chaleco", label: "Utiliza chaleco antirreflejante, pantalón, zapato de seguridad, manga larga" },
  { key: "oper_credencial", label: "Credencial de la línea de transporte" },
  { key: "oper_licencia", label: "Licencia de chofer vigente" },
  { key: "oper_poliza", label: "Póliza de seguro de la unidad" },
  { key: "oper_politica", label: "Tiene conocimiento de la política de la empresa" },
];

const ITEMS_RECEPCION: { key: keyof CumpleFO005; label: string }[] = [
  { key: "recep_identificacion", label: "Identificación correcta del material" },
  { key: "recep_certificado", label: "Certificado de calidad" },
  { key: "recep_hoja", label: "Hoja de seguridad (SDS)" },
  { key: "recep_orden", label: "Orden de compra" },
  { key: "recep_rombo", label: "Rombo de seguridad / NFPA" },
];

const ITEMS_CONDICIONES: { key: keyof CumpleFO005; label: string }[] = [
  { key: "cond_enlonado", label: "Material enlonado, protegido / asegurado" },
  { key: "cond_limpieza", label: "Limpieza del material, libre de contaminantes" },
  { key: "cond_embalaje", label: "Integridad del embalaje (no rotos, sin derrames)" },
  { key: "cond_selloHT", label: "Inspección del sello HT (tratamiento térmico a tarimas)" },
  { key: "cond_tarima", label: "Condición de tarima libre de grasa/aceite, plaga o contaminación" },
];

const ITEMS_EVALUACION: { key: keyof CumpleFO005; label: string }[] = [
  { key: "hoyos", label: "¿Hoyos / huecos en caja?" },
  { key: "agua", label: "¿Agua en paredes, piso y techo?" },
  { key: "olor", label: "¿Olor extraño o contaminante?" },
  { key: "materialAjeno", label: "¿Material ajeno o sustancia química?" },
  { key: "sellos", label: "¿Cuenta la unidad con sellos?" },
  { key: "muestraLab", label: "¿Se requiere toma de muestra para laboratorio?" },
];

const TIPOS_VEHICULO = ["Auto", "Camioneta", "Rabón", "Torton", "Tráiler", "Plataforma", "Otro"];

function etiquetaEventoAuditoria(tipo?: TipoEventoAuditoriaFO005): { texto: string; clase: string } {
  switch (tipo) {
    case "CREACION_ENTRADA":
      return { texto: "1. Alta de Entrada (Caseta)", clase: "bg-blue-100 text-blue-800" };
    case "VERIFICACION_ALMACEN":
      return { texto: "2. Verificación Almacén", clase: "bg-indigo-100 text-indigo-800" };
    case "AUTORIZACION_SALIDA":
      return { texto: "3. Liberación Almacén", clase: "bg-sky-100 text-sky-800" };
    case "CIERRE_SALIDA":
      return { texto: "4. Cierre Salida (Caseta)", clase: "bg-emerald-100 text-emerald-800" };
    case "CANCELACION_FOLIO":
      return { texto: "Folio Cancelado", clase: "bg-rose-100 text-rose-800" };
    default:
      return { texto: "Ajuste / Corrección Auditada", clase: "bg-amber-100 text-amber-900" };
  }
}

export function FormularioFO005({
  registroId,
  registroInicial,
  estatusActual,
  esEdicion,
  modoVigilancia,
  esAdmin,
  usuarioNombre,
  canceladoInfo,
  guardando,
  onGuardarEtapa,
  onCancelar,
}: Props) {
  const [form, setForm] = useState<RegistroFO005Json>(() => ({
    ...registroInicial,
    verificaSalidaNombre: registroInicial.verificaSalidaNombre || (!modoVigilancia ? usuarioNombre : ""),
    nombreVigilanciaSalida: registroInicial.nombreVigilanciaSalida || "",
  }));

  const [modoAjuste, setModoAjuste] = useState(false);
  const [motivoAjuste, setMotivoAjuste] = useState("");
  const [auditoria, setAuditoria] = useState<RegistroAuditoriaFO005[]>([]);

  const [tiposEntrada, setTiposEntrada] = useState<TipoEntradaCatalogo[]>([]);
  const [modalTiposAbierto, setModalTiposAbierto] = useState(false);
  const [nuevoTipoNombre, setNuevoTipoNombre] = useState("");
  const [cargandoTipos, setCargandoTipos] = useState(false);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    gestionarTiposEntradaRpc({ accion: "LISTAR" })
      .then((lista) => setTiposEntrada(lista))
      .catch(() => {});
    if (registroId) {
      listarAuditoriaFO005(registroId)
        .then((hist) => setAuditoria(hist))
        .catch(() => {});
    }
  }, [registroId]);

  const setCampo = <K extends keyof RegistroFO005Json>(campo: K, valor: RegistroFO005Json[K]) => {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  };

  const setCumple = (campo: keyof CumpleFO005, valor: ValorCumple) => {
    setForm((prev) => ({
      ...prev,
      cumple: { ...prev.cumple, [campo]: valor },
    }));
  };

  const marcarGrupo = (keys: (keyof CumpleFO005)[], valor: ValorCumple) => {
    setForm((prev) => {
      const nuevo = { ...prev.cumple };
      keys.forEach((k) => {
        nuevo[k] = valor;
      });
      return { ...prev, cumple: nuevo };
    });
    toast.success(`Bloque marcado como ${valor}`);
  };

  const estaCancelado = estatusActual === "CANCELADO";
  const puedeAjustar = esEdicion && esAdmin && !modoVigilancia && !estaCancelado;

  const bloqueadoEntradaVigilancia = estaCancelado || (esEdicion && !modoAjuste);
  const bloqueadoAlmacen =
    estaCancelado ||
    modoVigilancia ||
    ((estatusActual === "LISTO_SALIDA" || estatusActual === "CERRADO") && !modoAjuste);
  const salidaVigilanciaActiva =
    !estaCancelado &&
    modoVigilancia &&
    esEdicion &&
    (estatusActual === "LISTO_SALIDA" || estatusActual === "CERRADO");
  const bloqueadoSalidaVigilancia =
    estaCancelado || (estatusActual === "CERRADO" && !modoAjuste);

  const handleAgregarTipo = async () => {
    const limpio = nuevoTipoNombre.trim();
    if (!limpio) return;
    setCargandoTipos(true);
    try {
      const lista = await gestionarTiposEntradaRpc({
        accion: "CREAR",
        nombre: limpio,
        actorNombre: usuarioNombre,
        actorRol: esAdmin ? "admin" : "usuario",
      });
      setTiposEntrada(lista);
      setCampo("tipoEntrada", limpio);
      setNuevoTipoNombre("");
      toast.success(`Tipo "${limpio}" agregado con trazabilidad`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al agregar tipo");
    } finally {
      setCargandoTipos(false);
    }
  };

  const handleEliminarTipo = async (item: TipoEntradaCatalogo) => {
    setCargandoTipos(true);
    try {
      const lista = await gestionarTiposEntradaRpc({
        accion: "ELIMINAR",
        id: item.id,
        actorNombre: usuarioNombre,
        actorRol: esAdmin ? "admin" : "usuario",
      });
      setTiposEntrada(lista);
      if (form.tipoEntrada === item.nombre && lista.length > 0) {
        setCampo("tipoEntrada", lista[0].nombre);
      }
      toast.success(`Tipo "${item.nombre}" dado de baja con trazabilidad`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar tipo");
    } finally {
      setCargandoTipos(false);
    }
  };

  const handleAccionEtapa = async (etapa: EtapaOperativaFO005) => {
    if (estaCancelado) {
      toast.error("El folio está cancelado y es de solo lectura.");
      return;
    }
    if (!form.proveedor.trim()) {
      toast.error("El nombre del proveedor es obligatorio.");
      return;
    }
    if (!form.placa.trim()) {
      toast.error("El número de placa es obligatorio.");
      return;
    }
    if (etapa === "ENTRADA_VIGILANCIA") {
      if (!form.usuario.trim()) {
        toast.error("Capture el nombre completo del guardia que registra la entrada.");
        return;
      }
      if (!form.numRelojEntrada.trim()) {
        toast.error("Capture el número de reloj / empleado del guardia de entrada.");
        return;
      }
    }
    if (etapa === "AJUSTE_AUDITADO" && motivoAjuste.trim().length < 10) {
      toast.error("El motivo del ajuste es obligatorio (mínimo 10 caracteres).");
      return;
    }
    if (etapa === "VERIFICACION_ALMACEN" && !form.firmaVerificacionAlmacen) {
      toast.error("Capture la firma de verificación de Almacén.");
      return;
    }
    if (etapa === "RECEPCION_ALMACEN") {
      if (!form.firmaVerificacionAlmacen) {
        toast.error("Capture primero la firma de verificación de Almacén.");
        return;
      }
      if (!form.firmaSalida) {
        toast.error("Capture la firma de autorización de salida de Almacén.");
        return;
      }
    }
    if (etapa === "SALIDA_VIGILANCIA") {
      if (!form.nombreVigilanciaSalida.trim()) {
        toast.error("Capture el nombre completo del guardia que cierra la salida.");
        return;
      }
      if (!form.numRelojSalida.trim()) {
        toast.error("Capture el número de reloj / empleado del guardia de salida.");
        return;
      }
      if (!form.firmaVigilancia) {
        toast.error("Capture la firma de Vigilancia para cerrar la salida.");
        return;
      }
    }

    await onGuardarEtapa(
      form,
      etapa,
      etapa === "AJUSTE_AUDITADO" ? motivoAjuste.trim() : undefined,
      etapa === "AJUSTE_AUDITADO" ? registroInicial : undefined
    );
  };

  const renderChecklist = (
    titulo: string,
    items: { key: keyof CumpleFO005; label: string }[],
    deshabilitado: boolean
  ) => (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
      <div className="bg-slate-100 px-3 py-2 flex items-center justify-between gap-2 border-b border-slate-200">
        <span className="text-xs font-bold uppercase text-slate-700">{titulo}</span>
        {!deshabilitado && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => marcarGrupo(items.map((i) => i.key), "SI")}
              className="text-[11px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200 font-semibold flex items-center gap-1"
            >
              <CheckCheck className="w-3 h-3" /> Todo SI
            </button>
            <button
              type="button"
              onClick={() => marcarGrupo(items.map((i) => i.key), "N.A.")}
              className="text-[11px] px-2 py-0.5 rounded bg-slate-200 text-slate-700 hover:bg-slate-300 font-semibold"
            >
              Todo N.A.
            </button>
          </div>
        )}
      </div>
      <div className="divide-y divide-slate-100">
        {items.map((it) => {
          const val = form.cumple[it.key];
          return (
            <div
              key={it.key}
              className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <span className="text-xs text-slate-700 font-medium">{it.label}</span>
              <div className="flex items-center gap-1 shrink-0">
                {(["SI", "NO", "N.A."] as const).map((op) => {
                  const activo = val === op;
                  const estiloActivo =
                    op === "SI"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : op === "NO"
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-slate-700 text-white border-slate-700";
                  return (
                    <button
                      key={op}
                      type="button"
                      disabled={deshabilitado}
                      onClick={() => setCumple(it.key, op)}
                      className={`px-2.5 py-1 text-xs font-bold rounded border transition ${
                        activo
                          ? estiloActivo
                          : "bg-white text-slate-600 border-slate-300 disabled:opacity-50"
                      }`}
                    >
                      {op}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const opcionesTipo =
    tiposEntrada.length > 0
      ? tiposEntrada.map((t) => t.nombre)
      : ["Materia Prima", "Material / Refacciones", "Servicio", "Traspaso", "Devolución"];

  const listaOcChips = parsearOrdenesCompra(form.ordenCompra);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden space-y-6">
      <div className="bg-slate-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded bg-blue-600 text-xs font-bold tracking-wider">
              FO-ALM-005
            </span>
            <h2 className="text-base sm:text-lg font-bold">
              {esEdicion ? `Expediente: ${form.folio}` : "Nueva Entrada en Caseta"}
            </h2>
            {estaCancelado && (
              <span className="px-2.5 py-0.5 rounded bg-rose-600 text-xs font-extrabold uppercase">
                CANCELADO
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {modoVigilancia
              ? "Estación Vigilancia · Registro de Entrada y Cierre de Salida"
              : "Estación Almacén · Consulta de Entrada y Liberación de Material"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {puedeAjustar && !modoAjuste && (
            <button
              type="button"
              onClick={() => setModoAjuste(true)}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Registrar Ajuste / Corrección
            </button>
          )}
          {esEdicion && (
            <button
              type="button"
              onClick={() =>
                imprimirFormatoFO005(form, {
                  estatus: estatusActual,
                  canceladoMotivo: canceladoInfo?.motivo,
                  canceladoPor: canceladoInfo?.por,
                })
              }
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir 1:1
            </button>
          )}
          <button
            type="button"
            onClick={onCancelar}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {estaCancelado && canceladoInfo && (
        <div className="mx-5 p-4 rounded-xl bg-rose-50 border-2 border-rose-300 text-xs text-rose-950 space-y-1">
          <div className="font-extrabold uppercase flex items-center gap-1.5 text-rose-800">
            <Ban className="w-4 h-4" /> Folio Anulado (Conservado para Auditoría)
          </div>
          <div>
            <strong>Cancelado por:</strong> {canceladoInfo.por} ·{" "}
            <strong>Fecha:</strong> {new Date(canceladoInfo.fecha).toLocaleString("es-MX")}
          </div>
          <div>
            <strong>Motivo registrado:</strong> {canceladoInfo.motivo}
          </div>
        </div>
      )}

      {modoAjuste && (
        <div className="mx-5 p-4 rounded-xl bg-amber-50 border-2 border-amber-400 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase text-amber-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Modo de Ajuste Auditado Activo (Se grabará diff completo, usuario y huella SHA-256)
            </span>
            <button
              type="button"
              onClick={() => {
                setModoAjuste(false);
                setMotivoAjuste("");
                setForm(registroInicial);
              }}
              className="text-xs font-bold text-amber-900 underline"
            >
              Cancelar ajuste
            </button>
          </div>
          <input
            type="text"
            value={motivoAjuste}
            onChange={(e) => setMotivoAjuste(e.target.value)}
            placeholder="Escribe el motivo obligatorio de la corrección (mínimo 10 caracteres)..."
            className="w-full px-3 py-2 text-sm border border-amber-400 rounded-lg bg-white"
          />
        </div>
      )}

      {/* BLOQUE 1: VIGILANCIA (ENTRADA) */}
      <section className="px-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h3 className="text-sm font-extrabold uppercase text-blue-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            1. Datos de Entrada (Vigilancia)
          </h3>
          {bloqueadoEntradaVigilancia && (
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 flex items-center gap-1">
              <Lock className="w-3 h-3" /> Inmodificable (Solo lectura)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <Lock className="w-3 h-3 text-slate-400" /> Folio / Log * (Automático)
            </label>
            <input
              type="text"
              value={form.folio}
              readOnly
              disabled
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-bold text-red-700 bg-slate-100"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
              <Lock className="w-3 h-3 text-slate-400" /> Fecha y Hora Entrada (Servidor)
            </label>
            <input
              type="text"
              value={form.fechaHoraEntrada}
              readOnly
              disabled
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Gate Entry #</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.gateEntry}
              onChange={(e) => setCampo("gateEntry", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">RGP #</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.rgp}
              onChange={(e) => setCampo("rgp", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Proveedor *</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.proveedor}
              onChange={(e) => setCampo("proveedor", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Órdenes de Compra (Puedes poner varias separadas por coma)
            </label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.ordenCompra}
              onChange={(e) => setCampo("ordenCompra", e.target.value)}
              placeholder="Ej. 414262600, 414262605, 414262612"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
            {listaOcChips.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {listaOcChips.map((oc) => (
                  <span
                    key={oc}
                    className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold"
                  >
                    OC: {oc}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Factura / Remisión</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.factura}
              onChange={(e) => setCampo("factura", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-700">Tipo de Entrada</label>
              {!bloqueadoEntradaVigilancia && esAdmin && !modoVigilancia && (
                <button
                  type="button"
                  onClick={() => setModalTiposAbierto(true)}
                  className="text-[11px] text-blue-700 hover:underline font-bold flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" /> Gestionar lista
                </button>
              )}
            </div>
            <select
              disabled={bloqueadoEntradaVigilancia}
              value={form.tipoEntrada}
              onChange={(e) => setCampo("tipoEntrada", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              {opcionesTipo.map((op) => (
                <option key={op} value={op}>{op}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Número de Guía</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.numGuia}
              onChange={(e) => setCampo("numGuia", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Área Destino</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.areaDestino}
              onChange={(e) => setCampo("areaDestino", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Chofer</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.chofer}
              onChange={(e) => setCampo("chofer", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Línea de Transporte</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.lineaTransporte}
              onChange={(e) => setCampo("lineaTransporte", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Número de Placa *</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.placa}
              onChange={(e) => setCampo("placa", e.target.value.toUpperCase())}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase font-semibold disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Vehículo</label>
            <select
              disabled={bloqueadoEntradaVigilancia}
              value={form.tipoVehiculo}
              onChange={(e) => setCampo("tipoVehiculo", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              {TIPOS_VEHICULO.map((tv) => (
                <option key={tv} value={tv}>{tv}</option>
              ))}
            </select>
          </div>

          {form.tipoVehiculo === "Otro" && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Especifique Otro</label>
              <input
                type="text"
                disabled={bloqueadoEntradaVigilancia}
                value={form.tipoVehiculoOtro}
                onChange={(e) => setCampo("tipoVehiculoOtro", e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Descripción Vehículo</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.vehiculoDesc}
              onChange={(e) => setCampo("vehiculoDesc", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Piezas (PIE)</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.piezas}
              onChange={(e) => setCampo("piezas", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Paquetes (PAQ)</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.paquetes}
              onChange={(e) => setCampo("paquetes", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Núm. Sellos</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.numSellos}
              onChange={(e) => setCampo("numSellos", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Número de Lote</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.numLote}
              onChange={(e) => setCampo("numLote", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Número de Tarja</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.numTarja}
              onChange={(e) => setCampo("numTarja", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1"># de Complaint</label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.numComplaint}
              onChange={(e) => setCampo("numComplaint", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Guardia Vigilancia Entrada *
            </label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.usuario}
              onChange={(e) => setCampo("usuario", e.target.value)}
              placeholder="Nombre completo del guardia"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Núm. Reloj Guardia Entrada *
            </label>
            <input
              type="text"
              disabled={bloqueadoEntradaVigilancia}
              value={form.numRelojEntrada}
              onChange={(e) => setCampo("numRelojEntrada", e.target.value)}
              placeholder="Ej. 1045"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {renderChecklist(
            "Medidas de Seguridad del Transporte",
            ITEMS_TRANSPORTE,
            bloqueadoEntradaVigilancia
          )}
          {renderChecklist(
            "Medidas de Seguridad del Operador",
            ITEMS_OPERADOR,
            bloqueadoEntradaVigilancia
          )}
        </div>
      </section>

      {/* BLOQUE 2: SOLO ALMACÉN */}
      {!modoVigilancia && esEdicion && (
        <section className="px-5 pt-4 border-t-2 border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h3 className="text-sm font-extrabold uppercase text-indigo-900 flex items-center gap-2">
              <Warehouse className="w-4 h-4" />
              2. Recepción, Verificación e Inocuidad (Almacén)
            </h3>
            {bloqueadoAlmacen && (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Inmodificable
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Material o Servicio</label>
              <input
                type="text"
                disabled={bloqueadoAlmacen}
                value={form.tipoMaterial}
                onChange={(e) => setCampo("tipoMaterial", e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Material de Urgencia</label>
              <select
                disabled={bloqueadoAlmacen}
                value={form.urgencia}
                onChange={(e) => setCampo("urgencia", e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              >
                <option value="NO">NO (Normal)</option>
                <option value="SI">SI (Urgente)</option>
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                <Lock className="w-3 h-3 text-slate-400" /> Verifica Almacén (Cuenta activa)
              </label>
              <input
                type="text"
                value={form.verificaSalidaNombre || usuarioNombre}
                readOnly
                disabled
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-slate-100 font-semibold text-slate-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {renderChecklist("Recepción de Materiales y/o Servicios", ITEMS_RECEPCION, bloqueadoAlmacen)}
            {renderChecklist("Condiciones del Material", ITEMS_CONDICIONES, bloqueadoAlmacen)}
          </div>

          {renderChecklist(
            "Área para Evaluación de la Unidad / Contenedor (Inocuidad)",
            ITEMS_EVALUACION,
            bloqueadoAlmacen
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-blue-900">
                  Paso A · Verificación de Almacén
                </span>
                <span className="text-[11px] text-slate-500">
                  {form.fechaVerificacionAlmacen || "Servidor al guardar"}
                </span>
              </div>
              <FirmaCanvas
                label="Firma de Verificación Almacén *"
                value={form.firmaVerificacionAlmacen}
                disabled={bloqueadoAlmacen}
                onChange={(url) => setCampo("firmaVerificacionAlmacen", url)}
              />
            </div>

            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-emerald-900">
                  Paso B · Autorización Salida Almacén
                </span>
                <span className="text-[11px] text-slate-500">
                  {form.fechaSalida || "Servidor al liberar"}
                </span>
              </div>
              <FirmaCanvas
                label="Firma / Autorización Salida Almacén *"
                value={form.firmaSalida}
                disabled={bloqueadoAlmacen}
                onChange={(url) => setCampo("firmaSalida", url)}
              />
            </div>
          </div>
        </section>
      )}

      {/* BLOQUE 3: SALIDA VIGILANCIA */}
      {modoVigilancia && esEdicion && (
        <section className="px-5 pt-4 border-t-2 border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h3 className="text-sm font-extrabold uppercase text-emerald-900 flex items-center gap-2">
              <LogOut className="w-4 h-4" />
              2. Cierre y Salida de Unidad Vacía (Vigilancia)
            </h3>
          </div>

          {!salidaVigilanciaActiva && !estaCancelado ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>En espera de Almacén:</strong> La sección de salida se activará automáticamente en cuanto Almacén concluya la recepción y autorice la salida de esta unidad.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                    <Lock className="w-3 h-3 text-slate-400" /> Fecha y Hora Revisión Vacío (Servidor)
                  </label>
                  <input
                    type="text"
                    value={form.fechaHoraRevisionVacio || "Automática al firmar cierre"}
                    readOnly
                    disabled
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-slate-100 text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre Guardia Vigilancia (Salida) *
                  </label>
                  <input
                    type="text"
                    disabled={bloqueadoSalidaVigilancia}
                    value={form.nombreVigilanciaSalida}
                    onChange={(e) => setCampo("nombreVigilanciaSalida", e.target.value)}
                    placeholder="Nombre completo del guardia"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Núm. Reloj Guardia Salida *
                  </label>
                  <input
                    type="text"
                    disabled={bloqueadoSalidaVigilancia}
                    value={form.numRelojSalida}
                    onChange={(e) => setCampo("numRelojSalida", e.target.value)}
                    placeholder="Ej. 1088"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>

              <FirmaCanvas
                label="Firma Vigilancia / Sello Salida *"
                value={form.firmaVigilancia}
                disabled={bloqueadoSalidaVigilancia}
                onChange={(url) => setCampo("firmaVigilancia", url)}
              />
            </div>
          )}
        </section>
      )}

      {/* BITÁCORA INTEGRAL DE TRAZABILIDAD */}
      {auditoria.length > 0 && (
        <section className="px-5 pt-4 border-t border-slate-200 space-y-2">
          <h4 className="text-xs font-extrabold uppercase text-slate-700 flex items-center gap-1.5">
            <History className="w-4 h-4 text-blue-700" />
            Pista de Auditoría Inmutable ({auditoria.length} eventos registrados)
          </h4>
          <div className="space-y-2">
            {auditoria.map((item) => {
              const badge = etiquetaEventoAuditoria(item.tipo_evento);
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${badge.clase}`}>
                        {badge.texto}
                      </span>
                      <span className="font-bold text-slate-800">
                        {item.actor_nombre || item.modificado_por}
                      </span>
                      {item.actor_rol && (
                        <span className="text-[11px] text-slate-500">({item.actor_rol})</span>
                      )}
                    </div>
                    <span className="text-slate-500 font-medium">
                      {new Date(item.creado_en).toLocaleString("es-MX")}
                    </span>
                  </div>

                  {item.motivo_ajuste && (
                    <div className="text-slate-700 font-medium">
                      <strong>Detalle / Motivo:</strong> {item.motivo_ajuste}
                    </div>
                  )}

                  {Array.isArray(item.cambios) && item.cambios.length > 0 && (
                    <ul className="list-disc pl-5 text-slate-600 space-y-0.5">
                      {item.cambios.map((c, idx) => (
                        <li key={idx}>
                          <strong>{c.campo}:</strong>{" "}
                          <span className="line-through text-rose-600">{c.antes}</span> →{" "}
                          <span className="font-bold text-emerald-700">{c.despues}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {item.huella_integridad && (
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      SHA-256: {item.huella_integridad}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* BOTONERA INFERIOR CONTEXTUAL */}
      <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onCancelar}
          disabled={guardando}
          className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-sm font-semibold"
        >
          Volver
        </button>

        {!estaCancelado && (
          <div className="flex flex-wrap items-center gap-2.5">
            {modoAjuste ? (
              <button
                type="button"
                onClick={() => handleAccionEtapa("AJUSTE_AUDITADO")}
                disabled={guardando}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {guardando ? "Registrando ajuste..." : "Guardar Ajuste Auditado"}
              </button>
            ) : (
              <>
                {modoVigilancia && !esEdicion && (
                  <button
                    type="button"
                    onClick={() => handleAccionEtapa("ENTRADA_VIGILANCIA")}
                    disabled={guardando}
                    className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {guardando ? "Registrando..." : "Registrar Entrada y Generar Folio"}
                  </button>
                )}

                {modoVigilancia && salidaVigilanciaActiva && !bloqueadoSalidaVigilancia && (
                  <button
                    type="button"
                    onClick={() => handleAccionEtapa("SALIDA_VIGILANCIA")}
                    disabled={guardando}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {guardando ? "Cerrando..." : "Firmar y Cerrar Salida"}
                  </button>
                )}

                {!modoVigilancia && esEdicion && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAccionEtapa("VERIFICACION_ALMACEN")}
                      disabled={guardando || bloqueadoAlmacen}
                      className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      {guardando ? "Guardando..." : "Guardar Verificación"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAccionEtapa("RECEPCION_ALMACEN")}
                      disabled={guardando || bloqueadoAlmacen}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Autorizar Salida de Almacén
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {modalTiposAbierto && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Catálogo: Tipo de Entrada</h3>
              <button
                type="button"
                onClick={() => setModalTiposAbierto(false)}
                className="p-1 rounded hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={nuevoTipoNombre}
                onChange={(e) => setNuevoTipoNombre(e.target.value)}
                placeholder="Nuevo tipo de entrada..."
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                disabled={cargandoTipos || !nuevoTipoNombre.trim()}
                onClick={handleAgregarTipo}
                className="px-3 py-2 rounded-lg bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
              >
                Agregar
              </button>
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border rounded-xl">
              {tiposEntrada.map((item) => (
                <div key={item.id} className="px-3 py-2 flex items-center justify-between text-sm">
                  <span>{item.nombre}</span>
                  <button
                    type="button"
                    disabled={cargandoTipos}
                    onClick={() => handleEliminarTipo(item)}
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    title="Dar de baja tipo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
