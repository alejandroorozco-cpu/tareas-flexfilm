// src/features/empaque/services/erpApi.ts
import { supabase } from "@/lib/supabase";

export type RegistroERP = Record<string, string | number | null> & { id?: number };

export async function listarInventarioERP(): Promise<RegistroERP[]> {
  let todosLosDatos: RegistroERP[] = [];
  let traerMas = true;
  let desde = 0;
  const LOTE = 1000;

  while (traerMas) {
    const { data, error } = await supabase
      .from("empaque_erp")
      .select("*")
      .order("order_number", { ascending: true })
      .range(desde, desde + LOTE - 1);

    if (error) throw error;

    if (data && data.length > 0) {
      todosLosDatos = [...todosLosDatos, ...(data as RegistroERP[])];
      desde += LOTE;
      
      // Si el lote que trajimos fue menor al límite, significa que ya no hay más
      if (data.length < LOTE) {
        traerMas = false;
      }
    } else {
      traerMas = false;
    }
  }

  return todosLosDatos;
}