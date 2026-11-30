import { supabase } from "@/lib/supabase";
import type {
  Material,
  TicketLinea,
  ScrapCorreo,
  RemisionHistorial,
  ScrapCatalogoItem,
  Consignatario,
  LineaTransporte,
  ChoferPerfil,
  PlanDiarioItem,
  NuevaLineaPlanInput,
  TicketBascula,
} from "../types";

export async function listarMateriales(): Promise<Material[]> {
  const { data, error } = await supabase.from("scrap_materiales").select("*").order("nombre_comun");
  if (error) throw error;
  return (data as Material[]) || [];
}

export async function crearMaterial(payload: any) {
  return supabase.from("scrap_materiales").insert(payload);
}

export async function actualizarMaterial(payload: any) {
  const { id, ...rest } = payload;
  return supabase.from("scrap_materiales").update(rest).eq("id", id);
}

export async function eliminarMaterialPorId(id: number) {
  return supabase.from("scrap_materiales").delete().eq("id", id);
}

export async function actualizarCondicionViajeRemision(
  id: number,
  payload: {
    condicion_viaje: "VIAJE_UNICO" | "MISMO_VIAJE_DOS_REMISIONES" | "VIAJE_INDEPENDIENTE";
    remision_vinculada?: string | null;
    nota_viaje?: string | null;
  }
) {
  const { error } = await supabase
    .from("scrap_remisiones")
    .update({
      condicion_viaje: payload.condicion_viaje,
      remision_vinculada: payload.remision_vinculada?.trim() || null,
      nota_viaje: payload.nota_viaje?.trim() || null,
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message || "Error al actualizar la condición del viaje");
  }
}

export async function calcularFolioDelDia(_fechaBase?: Date): Promise<string> {
  const { data, error } = await supabase.rpc("obtener_proximo_folio_scrap");
  if (error) {
    throw new Error(error.message || "Error al calcular el folio del día");
  }
  return String(data || "");
}

export interface GuardarRemisionPayload {
  remisionNo?: string;
  lineas: TicketLinea[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
  cajaNo: string;
  selloNo?: string;
  placasCaja: string;
  placasTracto?: string;
  conductor: string;
  licenciaChofer?: string;
  folioCartaPorte?: string;
  manifiestoNo?: string;
  observaciones: string;
  creadoPor?: string;
  embarcadorNombre?: string;
  consignatarioNombre?: string;
  consignatarioDireccion?: string;
  lineaTransporte?: string;
  vistoBuenoSeguridad?: string;
  vistoBuenoCarga?: string;
}

export interface RespuestaRemisionRPC {
  id: number;
  remision_no: string;
  peso_neto_total: number;
  peso_bruto_total: number;
}

export async function guardarRemisionYtickets(payload: GuardarRemisionPayload): Promise<RespuestaRemisionRPC> {
  const {
    lineas,
    cajaNo,
    selloNo,
    placasCaja,
    placasTracto,
    conductor,
    licenciaChofer,
    folioCartaPorte,
    manifiestoNo,
    observaciones,
    creadoPor,
    embarcadorNombre,
    consignatarioNombre,
    consignatarioDireccion,
    lineaTransporte,
    vistoBuenoSeguridad,
    vistoBuenoCarga,
  } = payload;

  const { data, error } = await supabase.rpc("crear_remision_scrap", {
    p_caja_no: cajaNo,
    p_placas_caja: placasCaja,
    p_conductor: conductor,
    p_observaciones: observaciones,
    p_creado_por: creadoPor || null,
    p_embarcador_nombre: embarcadorNombre || null,
    p_consignatario_nombre: consignatarioNombre || null,
    p_consignatario_direccion: consignatarioDireccion || null,
    p_linea_transporte: lineaTransporte || null,
    p_visto_bueno_seguridad: vistoBuenoSeguridad || null,
    p_visto_bueno_carga: vistoBuenoCarga || null,
    p_lineas: lineas.map((l) => ({
      ticket_no: l.ticket_no,
      codigo: l.codigo,
      descripcion: l.descripcion,
      cantidad: Number(l.cantidad) || 0,
      unidad: l.unidad,
      peso_neto: Number(l.peso_neto) || 0,
      peso_bruto: Number(l.peso_bruto) || 0,
    })),
  });

  if (error) {
    throw new Error(error.message || "Error al guardar la remisión en base de datos");
  }

  const res = data as RespuestaRemisionRPC;

  // Guardar campos opcionales normativos solo en BD sin alterar impresión
  const extrasOpcionales: Record<string, string> = {};
  if (selloNo?.trim()) extrasOpcionales.sello_no = selloNo.trim().toUpperCase();
  if (placasTracto?.trim()) extrasOpcionales.placas_tracto = placasTracto.trim().toUpperCase();
  if (licenciaChofer?.trim()) extrasOpcionales.licencia_chofer = licenciaChofer.trim().toUpperCase();
  if (folioCartaPorte?.trim()) extrasOpcionales.folio_carta_porte = folioCartaPorte.trim().toUpperCase();
  if (manifiestoNo?.trim()) extrasOpcionales.manifiesto_no = manifiestoNo.trim().toUpperCase();

  if (Object.keys(extrasOpcionales).length > 0) {
    await supabase.from("scrap_remisiones").update(extrasOpcionales).eq("id", res.id);
  }

  for (const l of lineas) {
    if (l.foto_url) {
      await supabase
        .from("scrap_tickets")
        .update({ foto_url: l.foto_url })
        .eq("remision_id", res.id)
        .eq("ticket_no", l.ticket_no.trim());
    }
    if (l.bascula_id) {
      const { data: orig } = await supabase
        .from("scrap_tickets_bascula")
        .select("ticket_no, peso_neto, peso_bruto")
        .eq("id", l.bascula_id)
        .single();

      const netoFinal = Number(l.peso_neto) || 0;
      const brutoFinal = Number(l.peso_bruto) || 0;
      const ticketFinal = l.ticket_no.trim().toUpperCase();
      const huboCambio =
        orig &&
        (orig.ticket_no !== ticketFinal ||
          Number(orig.peso_neto) !== netoFinal ||
          Number(orig.peso_bruto) !== brutoFinal);

      await supabase
        .from("scrap_tickets_bascula")
        .update({
          estado: "USADO",
          remision_no: res.remision_no,
          ticket_no: ticketFinal,
          peso_neto: netoFinal,
          peso_bruto: brutoFinal,
          ...(huboCambio
            ? {
                corregido_en_remision: true,
                peso_neto_original: orig.peso_neto,
                peso_bruto_original: orig.peso_bruto,
              }
            : {}),
        })
        .eq("id", l.bascula_id);
    }
  }

  if (consignatarioNombre) {
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
    const { data: planesHoy } = await supabase
      .from("scrap_plan_diario")
      .select("id")
      .eq("fecha_plan", hoy)
      .eq("consignatario_nombre", consignatarioNombre)
      .eq("estado", "PROGRAMADO")
      .limit(1);

    if (planesHoy && planesHoy.length > 0) {
      await supabase
        .from("scrap_plan_diario")
        .update({ estado: "CUMPLIDO", remision_no_cumplida: res.remision_no })
        .eq("id", planesHoy[0].id);
    }
  }

  return res;
}

// --- CATÁLOGOS DE TRANSPORTE, CONSIGNATARIOS Y PERFILES DE CHOFER ---
export async function listarCatalogosTransporte(): Promise<ScrapCatalogoItem[]> {
  const { data, error } = await supabase.from("scrap_catalogos").select("id, tipo, valor").order("valor");
  if (error) throw error;
  return (data as ScrapCatalogoItem[]) || [];
}

export async function agregarCatalogoTransporte(tipo: "caja_no" | "placas_caja" | "conductor", valor: string) {
  const valorLimpio = valor.trim().toUpperCase();
  const { error } = await supabase
    .from("scrap_catalogos")
    .upsert({ tipo, valor: valorLimpio }, { onConflict: "tipo,valor" });
  if (error) throw error;
}

export async function listarConsignatarios(): Promise<Consignatario[]> {
  const { data, error } = await supabase.from("scrap_consignatarios").select("*").order("nombre");
  if (error) throw error;
  return (data as Consignatario[]) || [];
}

export async function crearConsignatario(
  nombre: string,
  direccion: string,
  extra?: { rfc?: string; autorizacion_ambiental?: string; vigencia_autorizacion?: string }
): Promise<Consignatario> {
  const { data, error } = await supabase
    .from("scrap_consignatarios")
    .upsert(
      {
        nombre: nombre.trim(),
        direccion: direccion.trim(),
        ...(extra?.rfc ? { rfc: extra.rfc.trim().toUpperCase() } : {}),
        ...(extra?.autorizacion_ambiental
          ? { autorizacion_ambiental: extra.autorizacion_ambiental.trim().toUpperCase() }
          : {}),
        ...(extra?.vigencia_autorizacion ? { vigencia_autorizacion: extra.vigencia_autorizacion } : {}),
      },
      { onConflict: "nombre" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as Consignatario;
}

export async function listarLineasTransporte(): Promise<LineaTransporte[]> {
  const { data, error } = await supabase.from("scrap_lineas_transporte").select("*").order("nombre");
  if (error) throw error;
  return (data as LineaTransporte[]) || [];
}

export async function crearLineaTransporte(
  nombre: string,
  extra?: {
    rfc?: string;
    permiso_sct?: string;
    autorizacion_transporte_ambiental?: string;
    vigencia_autorizacion?: string;
  }
): Promise<LineaTransporte> {
  const { data, error } = await supabase
    .from("scrap_lineas_transporte")
    .upsert(
      {
        nombre: nombre.trim(),
        ...(extra?.rfc ? { rfc: extra.rfc.trim().toUpperCase() } : {}),
        ...(extra?.permiso_sct ? { permiso_sct: extra.permiso_sct.trim().toUpperCase() } : {}),
        ...(extra?.autorizacion_transporte_ambiental
          ? { autorizacion_transporte_ambiental: extra.autorizacion_transporte_ambiental.trim().toUpperCase() }
          : {}),
        ...(extra?.vigencia_autorizacion ? { vigencia_autorizacion: extra.vigencia_autorizacion } : {}),
      },
      { onConflict: "nombre" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as LineaTransporte;
}

export async function listarChoferesPerfil(): Promise<ChoferPerfil[]> {
  const { data, error } = await supabase.from("scrap_choferes_perfil").select("*").order("nombre");
  if (error) throw error;
  return (data as ChoferPerfil[]) || [];
}

export async function guardarChoferPerfil(
  nombre: string,
  consignatarioId: number | null,
  lineaTransporteId: number | null
): Promise<ChoferPerfil> {
  const nombreLimpio = nombre.trim().toUpperCase();
  await agregarCatalogoTransporte("conductor", nombreLimpio);

  const { data, error } = await supabase
    .from("scrap_choferes_perfil")
    .upsert(
      {
        nombre: nombreLimpio,
        consignatario_id: consignatarioId,
        linea_transporte_id: lineaTransporteId,
      },
      { onConflict: "nombre" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as ChoferPerfil;
}

// --- HISTORIAL DE REMISIONES (SIN BORRADO FÍSICO) ---
export async function listarRemisionesHistorial(limite = 150): Promise<RemisionHistorial[]> {
  const { data, error } = await supabase
    .from("scrap_remisiones")
    .select(`
      id,
      remision_no,
      creado_en,
      estado,
      motivo_cancelacion,
      caja_no,
      sello_no,
      placas_caja,
      placas_tracto,
      conductor,
      licencia_chofer,
      folio_carta_porte,
      manifiesto_no,
      manifiesto_foto_url,
      manifiesto_actualizado_por,
      manifiesto_actualizado_en,
      observaciones,
      peso_neto_total,
      peso_bruto_total,
      creado_por,
      embarcador_nombre,
      consignatario_nombre,
      consignatario_direccion,
      linea_transporte,
      visto_bueno_seguridad,
      visto_bueno_carga,
      condicion_viaje,
      remision_vinculada,
      nota_viaje,
      scrap_tickets (
        id,
        ticket_no,
        codigo,
        descripcion,
        cantidad,
        unidad,
        peso_neto,
        peso_bruto,
        precio_unitario,
        foto_url
      )
    `)
    .order("creado_en", { ascending: false })
    .limit(limite);

  if (error) throw error;
  return (data as RemisionHistorial[]) || [];
}

export async function cancelarRemisionPorId(id: number, motivo: string, usuario?: string): Promise<void> {
  const { error } = await supabase.rpc("cancelar_remision_scrap", {
    p_id: id,
    p_motivo: motivo,
    p_usuario: usuario || "Sistema",
  });
  if (error) throw error;
}

export async function registrarFoliosManifiestoRemision(params: {
  id: number;
  manifiestoNo: string;
  folioCartaPorte: string;
  manifiestoFotoUrl?: string;
  usuario?: string;
}): Promise<void> {
  const { error } = await supabase.rpc("registrar_folios_manifiesto_scrap", {
    p_id: params.id,
    p_manifiesto_no: params.manifiestoNo,
    p_folio_carta_porte: params.folioCartaPorte,
    p_usuario: params.usuario || "",
    p_manifiesto_foto_url: params.manifiestoFotoUrl || null,
  });
  if (error) throw error;
}

// --- CORREOS REMISIONES ---
export async function listarCorreos(): Promise<ScrapCorreo[]> {
  const { data, error } = await supabase.from("scrap_correos").select("*").order("correo");
  if (error) throw error;
  return (data as ScrapCorreo[]) || [];
}

export async function agregarCorreo(correo: string) {
  return supabase.from("scrap_correos").insert({ correo: correo.trim().toLowerCase() });
}

export async function eliminarCorreo(id: number) {
  return supabase.from("scrap_correos").delete().eq("id", id);
}

// --- CORREOS PLAN DIARIO (INDEPENDIENTES) ---
export async function listarCorreosPlan(): Promise<ScrapCorreo[]> {
  const { data, error } = await supabase.from("scrap_correos_plan").select("*").order("correo");
  if (error) throw error;
  return (data as ScrapCorreo[]) || [];
}

export async function agregarCorreoPlan(correo: string, nombre?: string) {
  return supabase.from("scrap_correos_plan").insert({
    correo: correo.trim().toLowerCase(),
    nombre: nombre?.trim() || null,
  });
}

export async function eliminarCorreoPlan(id: number) {
  return supabase.from("scrap_correos_plan").delete().eq("id", id);
}

// --- PLAN DIARIO DE SALIDA ---
export async function listarPlanDiario(fechaDesde?: string, fechaHasta?: string): Promise<PlanDiarioItem[]> {
  let query = supabase
    .from("scrap_plan_diario")
    .select("*")
    .order("fecha_plan", { ascending: false })
    .order("id", { ascending: true });

  if (fechaDesde) query = query.gte("fecha_plan", fechaDesde);
  if (fechaHasta) query = query.lte("fecha_plan", fechaHasta);

  const { data, error } = await query.limit(300);
  if (error) throw error;
  return (data as PlanDiarioItem[]) || [];
}

export async function crearLotePlanDiario(params: {
  fechaPlan: string;
  consignatarioNombre: string;
  lineaTransporte?: string;
  observacionesGenerales?: string;
  creadoPor?: string;
  partidas: NuevaLineaPlanInput[];
}) {
  const { data, error } = await supabase.rpc("crear_lote_plan_diario_scrap", {
    p_fecha_plan: params.fechaPlan,
    p_consignatario_nombre: params.consignatarioNombre,
    p_linea_transporte: params.lineaTransporte || null,
    p_observaciones_generales: params.observacionesGenerales || null,
    p_creado_por: params.creadoPor || null,
    p_partidas: params.partidas,
  });
  if (error) throw new Error(error.message || "Error transaccional al crear el plan diario");
  return data;
}

export async function actualizarItemPlanDiario(params: {
  id: number;
  consignatarioNombre: string;
  lineaTransporte: string | null;
  cantidadUnidades: number;
  tipoUnidad: string;
  materialDescripcion: string;
  familiasMaterial?: string[];
  nivelPatioPct?: number;
  horaObjetivo: string | null;
  observaciones: string | null;
  estado: PlanDiarioItem["estado"];
  fotosEvidencia: string[];
}) {
  const { error } = await supabase.rpc("actualizar_plan_diario_scrap", {
    p_id: params.id,
    p_consignatario_nombre: params.consignatarioNombre,
    p_linea_transporte: params.lineaTransporte,
    p_cantidad_unidades: params.cantidadUnidades,
    p_tipo_unidad: params.tipoUnidad,
    p_material_descripcion: params.materialDescripcion,
    p_hora_objetivo: params.horaObjetivo,
    p_observaciones: params.observaciones,
    p_estado: params.estado,
    p_fotos_evidencia: params.fotosEvidencia,
    p_familias_material: params.familiasMaterial || [],
    p_nivel_patio_pct: params.nivelPatioPct ?? 50,
  });
  if (error) throw new Error(error.message || "Error al actualizar partida del plan");
}

export async function actualizarEstadoPlanDiario(
  id: number,
  estado: PlanDiarioItem["estado"],
  remisionNo?: string | null
) {
  const { error } = await supabase
    .from("scrap_plan_diario")
    .update({
      estado,
      ...(remisionNo !== undefined ? { remision_no_cumplida: remisionNo } : {}),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function eliminarItemPlanDiario(id: number) {
  const { error } = await supabase.from("scrap_plan_diario").delete().eq("id", id);
  if (error) throw error;
}

export async function marcarPlanCorreoEnviado(ids: number[]) {
  if (ids.length === 0) return;
  const { error } = await supabase
    .from("scrap_plan_diario")
    .update({ correo_enviado: true, correo_enviado_en: new Date().toISOString() })
    .in("id", ids);
  if (error) throw error;
}

// --- TICKETS DE BÁSCULA (PORTAL EXTERNO) ---
export async function listarTicketsBasculaPendientes(): Promise<TicketBascula[]> {
  const { data, error } = await supabase
    .from("scrap_tickets_bascula")
    .select("*")
    .eq("estado", "PENDIENTE")
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return (data as TicketBascula[]) || [];
}

export async function listarTodosTicketsBascula(limite = 200): Promise<TicketBascula[]> {
  const { data, error } = await supabase
    .from("scrap_tickets_bascula")
    .select("*")
    .order("creado_en", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data as TicketBascula[]) || [];
}

export async function crearTicketsBasculaLote(
  registros: Omit<TicketBascula, "id" | "estado" | "remision_no" | "creado_en">[]
) {
  const { error } = await supabase.from("scrap_tickets_bascula").insert(registros);
  if (error) throw error;
}

export async function actualizarTicketBasculaPendiente(
  id: number,
  cambios: {
    consignatario_nombre: string;
    placas_caja: string;
    ticket_no: string;
    peso_neto: number;
    peso_bruto: number;
  }
) {
  const { error } = await supabase
    .from("scrap_tickets_bascula")
    .update({
      consignatario_nombre: cambios.consignatario_nombre.trim(),
      placas_caja: cambios.placas_caja.trim().toUpperCase(),
      ticket_no: cambios.ticket_no.trim().toUpperCase(),
      peso_neto: cambios.peso_neto,
      peso_bruto: cambios.peso_bruto,
    })
    .eq("id", id)
    .eq("estado", "PENDIENTE");
  if (error) throw new Error(error.message || "No se pudo actualizar el ticket");
}