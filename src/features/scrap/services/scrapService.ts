// src/features/scrap/services/scrapService.ts
import { supabase } from "@/lib/supabase";
import type { Material, TicketLinea, ScrapCorreo } from "../types";

export async function listarMateriales(): Promise<Material[]> {
  const { data } = await supabase.from("scrap_materiales").select("*").order("nombre_comun");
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

export async function calcularFolioDelDia(fechaBase: Date): Promise<string> {
  const dia = String(fechaBase.getDate()).padStart(2, "0");
  const mes = String(fechaBase.getMonth() + 1).padStart(2, "0");
  const anio = String(fechaBase.getFullYear()).slice(-2);
  const fechaStr = `${dia}${mes}${anio}`;

  const inicioDia = new Date(fechaBase.getFullYear(), fechaBase.getMonth(), fechaBase.getDate()).toISOString();
  const { count } = await supabase.from("scrap_remisiones").select("*", { count: "exact", head: true }).gte("creado_en", inicioDia);
  const consecutivo = String((count || 0) + 1).padStart(2, "0");
  return `${consecutivo}${fechaStr}`;
}

export interface GuardarRemisionPayload {
  remisionNo: string;
  lineas: TicketLinea[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
  cajaNo: string;
  placasCaja: string;
  conductor: string;
  observaciones: string;
  creadoPor?: string;
}

export async function guardarRemisionYtickets(payload: GuardarRemisionPayload) {
  const { remisionNo, lineas, pesoNetoTotal, pesoBrutoTotal, cajaNo, placasCaja, conductor, observaciones, creadoPor } = payload;

  const { data: remision, error: dbError } = await supabase.from("scrap_remisiones").insert({
      remision_no: remisionNo,
      fecha: new Date().toISOString(),
      codigo: lineas[0].codigo,
      descripcion: lineas[0].descripcion,
      cantidad: lineas.reduce((sum, l) => sum + (Number(l.cantidad) || 0), 0),
      unidad: lineas[0].unidad,
      peso_neto: pesoNetoTotal,
      peso_bruto: pesoBrutoTotal,
      peso_neto_total: pesoNetoTotal,
      peso_bruto_total: pesoBrutoTotal,
      caja_no: cajaNo,
      placas_caja: placasCaja,
      conductor: conductor,
      observaciones: observaciones,
      creado_por: creadoPor,
    }).select().single();

  if (dbError) throw dbError;

  const ticketsInsert = lineas.map((l) => ({
    remision_id: remision.id,
    ticket_no: l.ticket_no,
    codigo: l.codigo,
    descripcion: l.descripcion,
    cantidad: Number(l.cantidad) || 0,
    unidad: l.unidad,
    peso_neto: Number(l.peso_neto) || 0,
    peso_bruto: Number(l.peso_bruto) || 0,
  }));

  const { error: ticketError } = await supabase.from("scrap_tickets").insert(ticketsInsert);
  if (ticketError) throw ticketError;
  return remision;
}

// --- NUEVAS FUNCIONES PARA CORREOS ---
export async function listarCorreos(): Promise<ScrapCorreo[]> {
  const { data } = await supabase.from("scrap_correos").select("*").order("correo");
  return (data as ScrapCorreo[]) || [];
}

export async function agregarCorreo(correo: string) {
  return supabase.from("scrap_correos").insert({ correo: correo.trim().toLowerCase() });
}

export async function eliminarCorreo(id: number) {
  return supabase.from("scrap_correos").delete().eq("id", id);
}
