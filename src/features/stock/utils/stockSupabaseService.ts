import { supabase } from "@/lib/supabase";
import type { ItemInventario } from "./typesStock";

export const stockSupabaseService = {
  // Leer un rango de inventario (paginado) para no superar el límite de 1000
  async getRange(from: number, limit: number): Promise<ItemInventario[]> {
    const { data, error } = await supabase
      .from('stock_almacen')
      .select('*')
      .order('locator', { ascending: true })
      .range(from, from + limit - 1);

    if (error) throw error;

    return (data || []).map((r) => ({
      rowIndex: r.id,
      code: r.code || '',
      descripcion: r.description || '',
      unidad: r.uom || '',
      cantidadERP: Number(r.quantity) || 0,
      locator: r.locator || '',
      orgCode: r.organization_code || '',
      cantidadFisica: r.cantidad === null ? null : Number(r.cantidad),
      fechaCaducidad: r.fecha_caducidad || '',
      estado: r.estado || '',
      comentariosInv: r.comentarios || '',
      modificadoPor: r.modificado_por || '',
      fechaCambio: r.fecha_cambio || '',
      ajusteAplicadoErp: Number(r.ajuste_aplicado_erp) || 0,
      estadoAjuste: r.estado_ajuste || '',
      fechaAjusteErp: r.fecha_ajuste_erp || '',
      ajustadoPor: r.ajustado_por || '',
      alertaSync: r.alerta_sync || '',
      origenSync: r.origen_sync || '',
      ultimaVariacionErp: Number(r.ultima_variacion_erp) || 0,
      fechaUltimoMovErp: r.fecha_ultimo_mov_erp || '',
    }));
  },

  // Leer todo el inventario para la caché inicial
  async getAll(): Promise<ItemInventario[]> {
    const { data, error } = await supabase
      .from('stock_almacen')
      .select('*')
      .order('locator', { ascending: true });

    if (error) throw error;

    return (data || []).map((r) => ({
      rowIndex: r.id,
      code: r.code || '',
      descripcion: r.description || '',
      unidad: r.uom || '',
      cantidadERP: Number(r.quantity) || 0,
      locator: r.locator || '',
      orgCode: r.organization_code || '',
      cantidadFisica: r.cantidad === null ? null : Number(r.cantidad),
      fechaCaducidad: r.fecha_caducidad || '',
      estado: r.estado || '',
      comentariosInv: r.comentarios || '',
      modificadoPor: r.modificado_por || '',
      fechaCambio: r.fecha_cambio || '',
      ajusteAplicadoErp: Number(r.ajuste_aplicado_erp) || 0,
      estadoAjuste: r.estado_ajuste || '',
      fechaAjusteErp: r.fecha_ajuste_erp || '',
      ajustadoPor: r.ajustado_por || '',
      alertaSync: r.alerta_sync || '',
      origenSync: r.origen_sync || '',
      ultimaVariacionErp: Number(r.ultima_variacion_erp) || 0,
      fechaUltimoMovErp: r.fecha_ultimo_mov_erp || '',
    }));
  },

  // Buscar directamente en Supabase
  async search(term: string): Promise<ItemInventario[]> {
    if (!term.trim()) return [];
    
    // Dividimos el término en palabras (para buscar "SP3301317 A1")
    const terms = term.toUpperCase().split(/[\s,]+/).filter(t => t.length > 0);
    
    // Si no hay términos, regresamos vacío
    if (terms.length === 0) return [];

    // Escapar caracteres especiales de ILIKE (% y _) para evitar falsos positivos
    const escaparIlike = (s: string) =>
      s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');

    // Un .or() por cada término → Supabase los combina con AND entre bloques
    let query = supabase.from('stock_almacen').select('*');
    for (const t of terms) {
      const safe = escaparIlike(t);
      query = query.or(
        `code.ilike.%${safe}%,locator.ilike.%${safe}%,description.ilike.%${safe}%`
      );
    }

    const { data, error } = await query.order('locator', { ascending: true });

    if (error) throw error;

    return (data || []).map((r) => ({
      rowIndex: r.id,
      code: r.code || '',
      descripcion: r.description || '',
      unidad: r.uom || '',
      cantidadERP: Number(r.quantity) || 0,
      locator: r.locator || '',
      orgCode: r.organization_code || '',
      cantidadFisica: r.cantidad === null ? null : Number(r.cantidad),
      fechaCaducidad: r.fecha_caducidad || '',
      estado: r.estado || '',
      comentariosInv: r.comentarios || '',
      modificadoPor: r.modificado_por || '',
      fechaCambio: r.fecha_cambio || '',
      ajusteAplicadoErp: Number(r.ajuste_aplicado_erp) || 0,
      estadoAjuste: r.estado_ajuste || '',
      fechaAjusteErp: r.fecha_ajuste_erp || '',
      ajustadoPor: r.ajustado_por || '',
      alertaSync: r.alerta_sync || '',
      origenSync: r.origen_sync || '',
      ultimaVariacionErp: Number(r.ultima_variacion_erp) || 0,
      fechaUltimoMovErp: r.fecha_ultimo_mov_erp || '',
    }));
  },

  // Actualizar cantidad física
  async updateCantidad(id: number, cantidad: number, responsable?: string): Promise<void> {
    const { error } = await supabase
      .from('stock_almacen')
      .update({ 
        cantidad, 
        modificado_por: responsable || null,
        fecha_cambio: new Date().toISOString() 
      })
      .eq('id', id);
    if (error) throw error;
  },

  // Actualizar fecha de caducidad
  async updateCaducidad(id: number, fecha: string | null): Promise<void> {
    const { error } = await supabase
      .from('stock_almacen')
      .update({ fecha_caducidad: fecha })
      .eq('id', id);
    if (error) throw error;
  },

  // Actualizar estado
  async updateEstado(id: number, estado: string): Promise<void> {
    const { error } = await supabase
      .from('stock_almacen')
      .update({ estado })
      .eq('id', id);
    if (error) throw error;
  },

  // Actualizar comentarios
  async updateComentario(id: number, comentarios: string): Promise<void> {
    const { error } = await supabase
      .from('stock_almacen')
      .update({ comentarios })
      .eq('id', id);
    if (error) throw error;
  },

  // ─────────────────────────────────────────────────────────
  // 🔥 MÉTODOS PARA LAS NUEVAS TABLAS (Supabase como fuente de verdad)
  // ─────────────────────────────────────────────────────────

  // ─────────────────────────────────────────────────────────
  // 🔥 HISTORIAL DE STOCK (con paginación para traer TODOS)
  // ─────────────────────────────────────────────────────────
  async getHistorial(): Promise<any[]> {
    let allData: any[] = [];
    let from = 0;
    const PAGE = 1000;
    let hasMore = true;
    while (hasMore) {
      const { data, error } = await supabase
        .from('historial_stock')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      const chunk = data || [];
      allData = [...allData, ...chunk];
      hasMore = chunk.length === PAGE;
      from += PAGE;
    }
    return allData;
  },

  async addHistorial(data: any): Promise<void> {
    const { error } = await supabase
      .from('historial_stock')
      .insert([{ ...data, fecha_cambio: new Date().toISOString() }]);
    if (error) throw error;
  },

  // ─────────────────────────────────────────────────────────
  // 🔥 TRANSFERENCIAS (con paginación)
  // ─────────────────────────────────────────────────────────
  async getTransferencias(): Promise<any[]> {
    let allData: any[] = [];
    let from = 0;
    const PAGE = 1000;
    let hasMore = true;
    while (hasMore) {
      const { data, error } = await supabase
        .from('transferencias')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      const chunk = data || [];
      allData = [...allData, ...chunk];
      hasMore = chunk.length === PAGE;
      from += PAGE;
    }
    return allData;
  },

  async addTransferencia(data: any): Promise<void> {
    const { error } = await supabase
      .from('transferencias')
      .insert([{ ...data, fecha_cambio: new Date().toISOString() }]);
    if (error) throw error;
  },

  // ─────────────────────────────────────────────────────────
  // 🔥 HALLAZGOS MANUALES (con paginación)
  // ─────────────────────────────────────────────────────────
  async getHallazgosManuales(): Promise<any[]> {
    let allData: any[] = [];
    let from = 0;
    const PAGE = 1000;
    let hasMore = true;
    while (hasMore) {
      const { data, error } = await supabase
        .from('hallazgos_manuales')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      const chunk = data || [];
      allData = [...allData, ...chunk];
      hasMore = chunk.length === PAGE;
      from += PAGE;
    }
    return allData;
  },

  async addHallazgoManual(data: any): Promise<void> {
    const { error } = await supabase
      .from('hallazgos_manuales')
      .insert([{ ...data, fecha: new Date().toISOString() }]);
    if (error) throw error;
  },
};