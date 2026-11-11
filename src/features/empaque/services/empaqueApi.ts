// src/features/empaque/services/empaqueApi.ts
import { supabase } from "@/lib/supabase";
import type { MaterialEmpaque, MovimientoEmpaque } from "../types";

// --- MATERIALES ---

export async function listarMateriales(): Promise<MaterialEmpaque[]> {
  const { data, error } = await supabase
    .from("empaque_materiales")
    .select("*")
    .order("nombre", { ascending: true });

  if (error) throw error;
  return (data as MaterialEmpaque[]) || [];
}

export async function crearMaterial(payload: Omit<MaterialEmpaque, "id" | "creado_en" | "actualizado_en">) {
  const { error } = await supabase.from("empaque_materiales").insert(payload);
  if (error) throw error;
}

export async function actualizarMaterial(id: number, payload: Partial<MaterialEmpaque>) {
  const { error } = await supabase
    .from("empaque_materiales")
    .update({ ...payload, actualizado_en: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function eliminarMaterial(id: number) {
  const { error } = await supabase.from("empaque_materiales").delete().eq("id", id);
  if (error) throw error;
}

// --- MOVIMIENTOS (KARDEX) ---

export async function listarMovimientos(): Promise<MovimientoEmpaque[]> {
  const { data, error } = await supabase
    .from("empaque_movimientos")
    .select("*")
    .order("creado_en", { ascending: false });

  if (error) throw error;
  return (data as MovimientoEmpaque[]) || [];
}

export async function registrarMovimiento(payload: Omit<MovimientoEmpaque, "id" | "creado_en">) {
  // 1. Insertar el movimiento
  const { error: errMov } = await supabase.from("empaque_movimientos").insert(payload);
  if (errMov) throw errMov;

  // 2. Actualizar el stock del material
  const { data: material, error: errGet } = await supabase
    .from("empaque_materiales")
    .select("stock_actual")
    .eq("id", payload.material_id)
    .single();

  if (errGet) throw errGet;

  if (material) {
    let nuevoStock = Number(material.stock_actual);
    if (payload.tipo === "entrada") nuevoStock += Number(payload.cantidad);
    if (payload.tipo === "salida") nuevoStock -= Number(payload.cantidad);
    if (payload.tipo === "ajuste") nuevoStock = Number(payload.cantidad);

    const { error: errUpd } = await supabase
      .from("empaque_materiales")
      .update({ stock_actual: nuevoStock, actualizado_en: new Date().toISOString() })
      .eq("id", payload.material_id);

    if (errUpd) throw errUpd;
  }
}