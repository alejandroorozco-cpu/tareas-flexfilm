import { supabase } from "@/lib/supabase";
import type {
  CambioCampoAuditoria,
  CumpleFO005,
  EntradaProveedorRow,
  EtapaOperativaFO005,
  RegistroAuditoriaFO005,
  RegistroFO005Json,
  TipoEntradaCatalogo,
} from "../types";

export function crearCumpleVacio(): CumpleFO005 {
  return {
    transp_limpia: "SI",
    transp_extintor: "SI",
    transp_reversa: "SI",
    transp_fugas: "SI",
    transp_escape: "SI",
    oper_chaleco: "SI",
    oper_credencial: "SI",
    oper_licencia: "SI",
    oper_poliza: "SI",
    oper_politica: "SI",
    recep_identificacion: "",
    recep_certificado: "",
    recep_hoja: "",
    recep_orden: "",
    recep_rombo: "",
    cond_enlonado: "",
    cond_limpieza: "",
    cond_embalaje: "",
    cond_selloHT: "",
    cond_tarima: "",
    hoyos: "",
    agua: "",
    olor: "",
    materialAjeno: "",
    sellos: "",
    muestraLab: "",
  };
}

export function parsearOrdenesCompra(texto: string): string[] {
  return Array.from(
    new Set(
      (texto || "")
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

export function crearRegistroVacio(usuarioNombre = ""): RegistroFO005Json {
  return {
    folio: "AUTO-GENERADO AL GUARDAR",
    fechaHoraEntrada: "ASIGNADA POR SERVIDOR AL GUARDAR",
    gateEntry: "",
    rgp: "",
    ordenCompra: "",
    ordenesCompra: [],
    factura: "",
    tipoEntrada: "Materia Prima",
    numGuia: "",
    vehiculoDesc: "",
    piezas: "",
    paquetes: "",
    numLote: "",
    numTarja: "",
    numComplaint: "",
    proveedor: "",
    areaDestino: "Almacén General",
    tipoVehiculo: "Tráiler",
    tipoVehiculoOtro: "",
    chofer: "",
    lineaTransporte: "",
    placa: "",
    tipoMaterial: "",
    urgencia: "NO",
    usuario: usuarioNombre,
    numRelojEntrada: "",
    numSellos: "",
    verificaSalidaNombre: "",
    fechaVerificacionAlmacen: "",
    firmaVerificacionAlmacen: "",
    autorizaSalidaNombre: "",
    fechaSalida: "",
    firmaSalida: "",
    fechaHoraRevisionVacio: "",
    nombreVigilanciaSalida: "",
    numRelojSalida: "",
    firmaVigilancia: "",
    cumple: crearCumpleVacio(),
  };
}

export function normalizarRegistro(
  raw: Partial<RegistroFO005Json> | undefined | null,
  folioFallback = ""
): RegistroFO005Json {
  const base = crearRegistroVacio();
  if (!raw || typeof raw !== "object") {
    return { ...base, folio: folioFallback || base.folio };
  }
  const listaOc =
    Array.isArray(raw.ordenesCompra) && raw.ordenesCompra.length > 0
      ? raw.ordenesCompra
      : parsearOrdenesCompra(raw.ordenCompra || "");

  return {
    ...base,
    ...raw,
    folio: raw.folio || folioFallback || base.folio,
    ordenCompra: listaOc.join(", "),
    ordenesCompra: listaOc,
    cumple: {
      ...base.cumple,
      ...(raw.cumple || {}),
    },
  };
}

export function calcularDiferenciasRegistro(
  anterior: RegistroFO005Json,
  nuevo: RegistroFO005Json
): CambioCampoAuditoria[] {
  const cambios: CambioCampoAuditoria[] = [];
  const camposClave: (keyof RegistroFO005Json)[] = [
    "gateEntry",
    "rgp",
    "ordenCompra",
    "factura",
    "tipoEntrada",
    "numGuia",
    "vehiculoDesc",
    "piezas",
    "paquetes",
    "numLote",
    "numTarja",
    "numComplaint",
    "proveedor",
    "areaDestino",
    "tipoVehiculo",
    "tipoVehiculoOtro",
    "chofer",
    "lineaTransporte",
    "placa",
    "tipoMaterial",
    "urgencia",
    "usuario",
    "numRelojEntrada",
    "numSellos",
    "verificaSalidaNombre",
    "autorizaSalidaNombre",
    "nombreVigilanciaSalida",
    "numRelojSalida",
  ];

  for (const campo of camposClave) {
    const v1 = String(anterior[campo] ?? "").trim();
    const v2 = String(nuevo[campo] ?? "").trim();
    if (v1 !== v2) {
      cambios.push({ campo: String(campo), antes: v1 || "(vacío)", despues: v2 || "(vacío)" });
    }
  }

  const camposFirma: { key: keyof RegistroFO005Json; etiqueta: string }[] = [
    { key: "firmaVerificacionAlmacen", etiqueta: "firmaVerificacionAlmacen" },
    { key: "firmaSalida", etiqueta: "firmaSalida" },
    { key: "firmaVigilancia", etiqueta: "firmaVigilancia" },
  ];

  for (const f of camposFirma) {
    const f1 = String(anterior[f.key] ?? "").trim();
    const f2 = String(nuevo[f.key] ?? "").trim();
    if (f1 !== f2) {
      cambios.push({
        campo: f.etiqueta,
        antes: f1 ? "[Firma registrada]" : "(sin firma)",
        despues: f2 ? "[Firma modificada/capturada]" : "(firma eliminada)",
      });
    }
  }

  (Object.keys(anterior.cumple) as (keyof CumpleFO005)[]).forEach((k) => {
    const c1 = String(anterior.cumple[k] ?? "");
    const c2 = String(nuevo.cumple[k] ?? "");
    if (c1 !== c2) {
      cambios.push({
        campo: `cumple.${String(k)}`,
        antes: c1 || "(sin marcar)",
        despues: c2 || "(sin marcar)",
      });
    }
  });

  return cambios;
}

const COLUMNAS_LISTADO =
  "id, user_id, folio, estatus, fecha_hora_entrada, proveedor, placa, chofer, orden_compra, area_destino, creado_por_uid, creado_por_nombre, cancelado_por_uid, cancelado_por_nombre, cancelado_motivo, cancelado_en, creado_en, actualizado_en";

export async function listarRegistrosFO005(): Promise<EntradaProveedorRow[]> {
  const { data, error } = await supabase
    .from("entrada_proveedores_registros")
    .select(COLUMNAS_LISTADO)
    .order("id", { ascending: false })
    .limit(500);

  if (error) throw new Error(error.message);
  return (data || []) as EntradaProveedorRow[];
}

export async function obtenerRegistroFO005PorId(id: number): Promise<EntradaProveedorRow> {
  const { data, error } = await supabase
    .from("entrada_proveedores_registros")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) throw new Error(error?.message || "No se encontró el expediente.");
  return data as EntradaProveedorRow;
}

export async function obtenerRegistroFO005PorFolio(
  folio: string
): Promise<EntradaProveedorRow | null> {
  const limpio = folio.trim().toUpperCase();
  if (!limpio) return null;

  const { data, error } = await supabase
    .from("entrada_proveedores_registros")
    .select("*")
    .eq("folio", limpio)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data as EntradaProveedorRow) || null;
}

export async function guardarEtapaFO005Rpc(params: {
  idExistente: number | null;
  userId: string;
  etapa: EtapaOperativaFO005;
  usuarioNombre: string;
  actorRol: string;
  datos: RegistroFO005Json;
  motivoAjuste?: string;
  datosAnteriores?: RegistroFO005Json;
}): Promise<EntradaProveedorRow> {
  const listaOc = parsearOrdenesCompra(params.datos.ordenCompra);
  const datosPreparados: RegistroFO005Json = {
    ...params.datos,
    ordenesCompra: listaOc,
    ordenCompra: listaOc.join(", "),
  };

  const diffs =
    params.etapa === "AJUSTE_AUDITADO" && params.datosAnteriores
      ? calcularDiferenciasRegistro(params.datosAnteriores, datosPreparados)
      : [];

  if (params.etapa === "AJUSTE_AUDITADO" && diffs.length === 0) {
    throw new Error("No se detectaron cambios respecto al expediente original.");
  }

  const { data, error } = await supabase.rpc("rpc_guardar_fo005", {
    p_id: params.idExistente,
    p_user_id: params.userId,
    p_etapa: params.etapa,
    p_usuario_nombre: params.usuarioNombre,
    p_datos: datosPreparados,
    p_actor_rol: params.actorRol,
    p_motivo_ajuste: params.motivoAjuste?.trim() ?? null,
    p_cambios: diffs,
  });

  if (error) throw new Error(error.message);
  return data as EntradaProveedorRow;
}

export async function listarAuditoriaFO005(registroId: number): Promise<RegistroAuditoriaFO005[]> {
  const { data, error } = await supabase
    .from("entrada_proveedores_auditoria")
    .select("*")
    .eq("registro_id", registroId)
    .order("creado_en", { ascending: false });

  if (error) return [];
  return (data || []) as RegistroAuditoriaFO005[];
}

export async function cancelarRegistroFO005Rpc(params: {
  id: number;
  actorUid: string;
  actorNombre: string;
  actorRol: string;
  motivo: string;
}): Promise<EntradaProveedorRow> {
  const { data, error } = await supabase.rpc("rpc_cancelar_fo005", {
    p_id: params.id,
    p_actor_uid: params.actorUid,
    p_actor_nombre: params.actorNombre,
    p_actor_rol: params.actorRol,
    p_motivo: params.motivo.trim(),
  });
  if (error) throw new Error(error.message);
  return data as EntradaProveedorRow;
}

export async function gestionarTiposEntradaRpc(params: {
  accion: "LISTAR" | "CREAR" | "ELIMINAR";
  nombre?: string;
  id?: number;
  actorNombre?: string;
  actorRol?: string;
}): Promise<TipoEntradaCatalogo[]> {
  const { data, error } = await supabase.rpc("rpc_gestionar_tipo_entrada", {
    p_accion: params.accion,
    p_nombre: params.nombre ?? null,
    p_id: params.id ?? null,
    p_actor_nombre: params.actorNombre ?? "Sistema",
    p_actor_rol: params.actorRol ?? "publico",
  });

  if (error) throw new Error(error.message);
  return (data || []) as TipoEntradaCatalogo[];
}
