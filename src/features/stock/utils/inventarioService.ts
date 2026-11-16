import { supabase } from "@/lib/supabase";

export interface TareaInventario {
  id: number;
  usuario_id: string;
  usuario_email: string;
  item_code: string;
  item_descripcion: string;
  locator_sugerido: string;
  organization_code: string;
  cantidad_erp: number;
  cantidad_fisica?: number;
  estado: "PENDIENTE" | "COMPLETADO";
  creado_por: string;
  created_at: string;
  updated_at: string;
}

export interface ItemInventarioUsuario {
  id: number;
  usuario_id: string;
  usuario_email: string;
  item_code: string;
  item_descripcion: string;
  locator: string;
  organization_code: string | null;
  cantidad_fisica: number;
  cantidad_erp_snapshot: number | null;
  fecha_caducidad: string | null;
  estado: string | null;
  comentarios: string | null;
  tarea_id: number | null;
  created_at: string;
  updated_at: string;
}

export const inventarioService = {
  async asignarTarea(data: Omit<TareaInventario, "id" | "created_at" | "updated_at">): Promise<void> {
    const { error } = await supabase.from("tareas_inventario").insert([data]);
    if (error) throw error;
  },

  async getTodasLasTareas(): Promise<TareaInventario[]> {
    const { data, error } = await supabase
      .from("tareas_inventario")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data as TareaInventario[];
  },

  async getMisTareas(usuario_id: string): Promise<TareaInventario[]> {
    const { data, error } = await supabase
      .from("tareas_inventario")
      .select("*")
      .eq("usuario_id", usuario_id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data as TareaInventario[];
  },

  async guardarConteo(data: {
    tarea_id: number;
    usuario_id: string;
    usuario_email: string;
    item_code: string;
    item_descripcion: string;
    locator: string;
    organization_code?: string | null;
    cantidad_fisica: number;
    cantidad_erp_snapshot?: number | null;
    fecha_caducidad?: string | null;
    estado?: string | null;
    comentarios?: string | null;
    ordenado_familia?: boolean;
  }): Promise<void> {
    const { error: errorInv } = await supabase
      .from("inventario_usuario")
      .upsert(
        {
          tarea_id: data.tarea_id,
          usuario_id: data.usuario_id,
          usuario_email: data.usuario_email,
          item_code: data.item_code,
          item_descripcion: data.item_descripcion,
          locator: data.locator,
          organization_code: data.organization_code || null,
          cantidad_fisica: data.cantidad_fisica,
          cantidad_erp_snapshot: data.cantidad_erp_snapshot ?? null,
          fecha_caducidad: data.fecha_caducidad || null,
          estado: data.estado || null,
          comentarios: data.comentarios || null,
          ordenado_familia: data.ordenado_familia || false,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "usuario_id,item_code,locator,organization_code" }
      );

    if (errorInv) throw errorInv;

    const { error: errorTarea } = await supabase
      .from("tareas_inventario")
      .update({ estado: "COMPLETADO", updated_at: new Date().toISOString() })
      .eq("id", data.tarea_id);

    if (errorTarea) throw errorTarea;

    // 🔥 GUARDAR EN HISTORIAL DE CONTEOS (para no volver a asignar)
    const { error: errorHist } = await supabase
      .from("historial_conteos")
      .upsert(
        {
          code: data.item_code,
          locator: data.locator,
          organization_code: data.organization_code || null,
          usuario_id: data.usuario_id,
          usuario_email: data.usuario_email,
          cantidad_fisica: data.cantidad_fisica,
          cantidad_erp: data.cantidad_erp_snapshot ?? null,
          diferencia: data.cantidad_fisica - (data.cantidad_erp_snapshot ?? 0),
          ordenado_familia: data.ordenado_familia || false,
          contado_at: new Date().toISOString(),
        },
        { onConflict: "code,locator,organization_code" }
      );
    if (errorHist) console.warn("No se pudo guardar en historial_conteos:", errorHist);

    // 🔥 LÓGICA DE CUARENTENA CENTRALIZADA
    const cantidadFisicaNum = Number(data.cantidad_fisica);
    const erpSnapshot = Number(data.cantidad_erp_snapshot ?? 0);
    const faltante = erpSnapshot - cantidadFisicaNum;

    if (faltante > 0) {
      // Verificamos si ya existe un registro en cuarentena para este código y locación
      const { data: existente } = await supabase
        .from('cuarentena_stock')
        .select('id, cantidad_fisica')
        .match({ code: data.item_code, locator_origen: data.locator, organization_code: data.organization_code || "", estado: 'CUARENTENA' })
        .limit(1);

      if (existente && existente.length > 0) {
        // Si ya existe, sumamos el faltante
        const nuevaCant = existente[0].cantidad_fisica + faltante;
        await supabase.from('cuarentena_stock')
          .update({ cantidad_fisica: nuevaCant })
          .eq('id', existente[0].id);
      } else {
        // Si no existe, creamos el registro
        await supabase.from('cuarentena_stock').insert([{
          code: data.item_code,
          description: data.item_descripcion,
          locator_origen: data.locator,
          organization_code: data.organization_code || "",
          cantidad_fisica: faltante,
          usuario_id: data.usuario_id,
          usuario_email: data.usuario_email,
          estado: 'CUARENTENA'
        }]);
      }
    }

    // 🔥 Motor v4 (solo algoritmo, sin IA): si al terminar esta tarea la
    // persona quedó por debajo de su piso, el motor le repone ubicaciones
    // completas en automático. Sin await: no bloquea el guardado. Si ya
    // está en su piso, el motor responde sin hacer nada.
    supabase.functions.invoke("motor-stock", {
      body: { accion: "reponer", usuario_id: data.usuario_id },
    }).catch((e) => console.warn("Motor reponer:", e));
  },

  async getMiInventario(usuario_id: string): Promise<ItemInventarioUsuario[]> {
    const { data, error } = await supabase
      .from("inventario_usuario")
      .select("*")
      .eq("usuario_id", usuario_id)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return data as ItemInventarioUsuario[];
  },
};