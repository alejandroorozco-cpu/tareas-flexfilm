// src/features/scrap/services/scrapService.ts
import { supabase } from "@/lib/supabase";
import type { Material, TicketLinea, ScrapCorreo, RemisionHistorial, CampoTransporte, ScrapCatalogoItem } from "../types";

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
  placasCaja: string;
  conductor: string;
  observaciones: string;
  creadoPor?: string;
  embarcadorNombre?: string;
  consignatarioNombre?: string;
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
    placasCaja,
    conductor,
    observaciones,
    creadoPor,
    embarcadorNombre,
    consignatarioNombre,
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

  return data as RespuestaRemisionRPC;
}

// --- CATÁLOGOS DE TRANSPORTE PERSISTENTES ---
export async function listarCatalogosTransporte(): Promise<ScrapCatalogoItem[]> {
  const { data, error } = await supabase.from("scrap_catalogos").select("id, tipo, valor").order("valor");
  if (error) throw error;
  return (data as ScrapCatalogoItem[]) || [];
}

export async function agregarCatalogoTransporte(tipo: CampoTransporte, valor: string) {
  const valorLimpio = valor.trim().toUpperCase();
  const { error } = await supabase
    .from("scrap_catalogos")
    .upsert({ tipo, valor: valorLimpio }, { onConflict: "tipo,valor" });
  if (error) throw error;
}

// --- HISTORIAL DE REMISIONES (CRUD) ---
export async function listarRemisionesHistorial(limite = 150): Promise<RemisionHistorial[]> {
  const { data, error } = await supabase
    .from("scrap_remisiones")
    .select(`
      id,
      remision_no,
      creado_en,
      caja_no,
      placas_caja,
      conductor,
      observaciones,
      peso_neto_total,
      peso_bruto_total,
      creado_por,
      embarcador_nombre,
      consignatario_nombre,
      visto_bueno_seguridad,
      visto_bueno_carga,
      scrap_tickets (
        id,
        ticket_no,
        codigo,
        descripcion,
        cantidad,
        unidad,
        peso_neto,
        peso_bruto,
        precio_unitario
      )
    `)
    .order("creado_en", { ascending: false })
    .limit(limite);

  if (error) throw error;
  return (data as RemisionHistorial[]) || [];
}

export async function eliminarRemisionPorId(id: number): Promise<void> {
  const { error } = await supabase.from("scrap_remisiones").delete().eq("id", id);
  if (error) throw error;
}

// --- CORREOS ---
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