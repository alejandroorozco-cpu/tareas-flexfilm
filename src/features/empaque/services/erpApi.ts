// src/features/empaque/services/erpApi.ts
import { supabase } from "@/lib/supabase";

export type RegistroERP = Record<string, string | number | null>;

export async function listarInventarioERP(): Promise<RegistroERP[]> {
  // Solo traemos las columnas más comunes para no saturar la memoria
  // El resto se puede ver si el usuario las activa, pero cargamos todas de una
  // ya que el reporte diario no suele pasar de 5000-10000 filas.
  const { data, error } = await supabase
    .from("empaque_erp")
    .select("*")
    .order("order_number", { ascending: true });

  if (error) throw error;
  return (data as RegistroERP[]) || [];
}