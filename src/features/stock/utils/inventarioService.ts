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

export interface ConteoUnificadoInput {
  tarea_id?: number | null;
  stock_id?: number | null;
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
  origen?: "MI_INVENTARIO" | "STOCK_GLOBAL";
}

export interface TransferenciaUnificadaInput {
  tarea_id?: number | null;
  stock_id?: number | null;
  usuario_id: string;
  usuario_email: string;
  item_code: string;
  item_descripcion: string;
  unidad?: string;
  locator_origen: string;
  locator_destino: string;
  organization_code?: string | null;
  cantidad_transferir: number;
  cantidad_actual_origen: number;
  cantidad_erp: number;
  ordenado_familia?: boolean;
}

const norm = (val?: string | null) => (val || "").trim().toUpperCase();

export const inventarioService = {
  async asignarTarea(data: Omit<TareaInventario, "id" | "created_at" | "updated_at">): Promise<void> {
    const code = norm(data.item_code);
    const locator = norm(data.locator_sugerido);
    const org = norm(data.organization_code);

    const { data: existente } = await supabase
      .from("tareas_inventario")
      .select("id")
      .eq("item_code", code)
      .eq("locator_sugerido", locator)
      .eq("organization_code", org)
      .eq("estado", "PENDIENTE")
      .maybeSingle();

    if (existente) {
      const { error } = await supabase
        .from("tareas_inventario")
        .update({
          usuario_id: data.usuario_id,
          usuario_email: data.usuario_email,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existente.id);
      if (error) throw error;
      return;
    }

    const { error } = await supabase.from("tareas_inventario").insert([
      {
        ...data,
        item_code: code,
        locator_sugerido: locator,
        organization_code: org,
      },
    ]);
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

  async registrarConteoUnificado(data: ConteoUnificadoInput): Promise<void> {
    const { data: res, error } = await supabase.rpc("rpc_registrar_conteo", {
      p_tarea_id: data.tarea_id && data.tarea_id > 0 ? data.tarea_id : null,
      p_stock_id: data.stock_id && data.stock_id > 0 ? data.stock_id : null,
      p_usuario_id: data.usuario_id,
      p_usuario_email: data.usuario_email,
      p_item_code: norm(data.item_code),
      p_item_descripcion: data.item_descripcion || "",
      p_locator: norm(data.locator),
      p_organization_code: norm(data.organization_code),
      p_cantidad_fisica: Number(data.cantidad_fisica),
      p_cantidad_erp_snapshot: Number(data.cantidad_erp_snapshot ?? 0),
      p_fecha_caducidad: data.fecha_caducidad || null,
      p_estado: data.estado || null,
      p_comentarios: data.comentarios || null,
      p_ordenado_familia: data.ordenado_familia || false,
      p_origen: data.origen || "MI_INVENTARIO",
    });

    if (error) throw error;

    if (res?.tarea_completada && res?.target_usuario_id) {
      supabase.functions
        .invoke("motor-stock", {
          body: { accion: "reponer", usuario_id: res.target_usuario_id },
        })
        .catch(e => console.warn("Motor reponer:", e));
    }
  },

  async guardarConteo(data: ConteoUnificadoInput): Promise<void> {
    return this.registrarConteoUnificado({ ...data, origen: "MI_INVENTARIO" });
  },

  async registrarTransferenciaUnificada(data: TransferenciaUnificadaInput): Promise<void> {
    const { error } = await supabase.rpc("rpc_transferir_stock", {
      p_tarea_id: data.tarea_id && data.tarea_id > 0 ? data.tarea_id : null,
      p_stock_id: data.stock_id && data.stock_id > 0 ? data.stock_id : null,
      p_usuario_id: data.usuario_id,
      p_usuario_email: data.usuario_email,
      p_item_code: norm(data.item_code),
      p_item_descripcion: data.item_descripcion || "",
      p_unidad: data.unidad || "",
      p_locator_origen: norm(data.locator_origen),
      p_locator_destino: norm(data.locator_destino),
      p_organization_code: norm(data.organization_code),
      p_cantidad_transferir: Number(data.cantidad_transferir) || 0,
      p_cantidad_actual_origen: Number(data.cantidad_actual_origen) || 0,
      p_cantidad_erp: Number(data.cantidad_erp) || 0,
      p_ordenado_familia: data.ordenado_familia || false,
    });

    if (error) throw error;
  },

  async eliminarConteoHistorial(item: ItemInventarioUsuario, usuarioEmail: string): Promise<void> {
    const code = norm(item.item_code);
    const locator = norm(item.locator);
    const org = norm(item.organization_code);

    await supabase.from("inventario_usuario").delete().eq("id", item.id);
    await supabase
      .from("historial_conteos")
      .delete()
      .eq("code", code)
      .eq("locator", locator)
      .eq("organization_code", org);

    await supabase
      .from("stock_almacen")
      .update({ cantidad: null, modificado_por: usuarioEmail, fecha_cambio: new Date().toISOString() })
      .eq("code", code)
      .eq("locator", locator)
      .eq("organization_code", org);

    if (item.tarea_id && item.tarea_id > 0) {
      await supabase
        .from("tareas_inventario")
        .update({ estado: "PENDIENTE", updated_at: new Date().toISOString() })
        .eq("id", item.tarea_id);
    }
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