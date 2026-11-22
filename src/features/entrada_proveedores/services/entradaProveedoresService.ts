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

export function formatearFechaHoraActual(): string {
  const ahora = new Date();
  const dd = String(ahora.getDate()).padStart(2, "0");
  const mm = String(ahora.getMonth() + 1).padStart(2, "0");
  const yyyy = ahora.getFullYear();
  const hh = String(ahora.getHours()).padStart(2, "0");
  const min = String(ahora.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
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
    fechaHoraEntrada: formatearFechaHoraActual(),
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
    numSellos: "",
    verificaSalidaNombre: "",
    fechaVerificacionAlmacen: "",
    firmaVerificacionAlmacen: "",
    autorizaSalidaNombre: "",
    fechaSalida: "",
    firmaSalida: "",
    fechaHoraRevisionVacio: "",
    nombreVigilanciaSalida: "",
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
    "numSellos",
  ];

  for (const campo of camposClave) {
    const v1 = String(anterior[campo] ?? "").trim();
    const v2 = String(nuevo[campo] ?? "").trim();
    if (v1 !== v2) {
      cambios.push({ campo: String(campo), antes: v1 || "(vacío)", despues: v2 || "(vacío)" });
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

export async function listarRegistrosFO005(): Promise<EntradaProveedorRow[]> {
  const { data, error } = await supabase
    .from("entrada_proveedores_registros")
    .select("*")
    .order("id", { ascending: false })
    .limit(400);

  if (error) throw new Error(error.message);
  return (data || []) as EntradaProveedorRow[];
}

export async function guardarEtapaFO005Rpc(params: {
  idExistente: number | null;
  userId: string;
  etapa: EtapaOperativaFO005;
  usuarioNombre: string;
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

  const { data, error } = await supabase.rpc("rpc_guardar_fo005", {
    p_id: params.idExistente,
    p_user_id: params.userId,
    p_etapa: params.etapa,
    p_usuario_nombre: params.usuarioNombre,
    p_datos: datosPreparados,
  });

  if (error) throw new Error(error.message);
  const filaGuardada = data as EntradaProveedorRow;

  if (params.idExistente && params.motivoAjuste && params.datosAnteriores) {
    const diffs = calcularDiferenciasRegistro(params.datosAnteriores, datosPreparados);
    if (diffs.length > 0) {
      await supabase.from("entrada_proveedores_auditoria").insert({
        registro_id: filaGuardada.id,
        folio: filaGuardada.folio,
        modificado_por: params.usuarioNombre,
        motivo_ajuste: params.motivoAjuste.trim(),
        cambios: diffs,
      });
    }
  }

  return filaGuardada;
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

export async function eliminarRegistroFO005Rpc(id: number): Promise<void> {
  const { error } = await supabase.rpc("rpc_eliminar_fo005", {
    p_id: id,
  });
  if (error) throw new Error(error.message);
}

export async function gestionarTiposEntradaRpc(params: {
  accion: "LISTAR" | "CREAR" | "ELIMINAR";
  nombre?: string;
  id?: number;
}): Promise<TipoEntradaCatalogo[]> {
  const { data, error } = await supabase.rpc("rpc_gestionar_tipo_entrada", {
    p_accion: params.accion,
    p_nombre: params.nombre ?? null,
    p_id: params.id ?? null,
  });

  if (error) throw new Error(error.message);
  return (data || []) as TipoEntradaCatalogo[];
}