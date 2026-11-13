import { supabase } from "@/lib/supabase";
import type { ItemInventario } from "./typesStock";

export const stockSupabaseService = {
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
    }));
  },

  // Buscar directamente en Supabase
  async search(term: string): Promise<ItemInventario[]> {
    if (!term.trim()) return [];
    
    // Dividimos el término en palabras (para buscar "SP3301317 A1")
    const terms = term.toUpperCase().split(/[\s,]+/).filter(t => t.length > 0);
    
    // Si no hay términos, regresamos vacío
    if (terms.length === 0) return [];

    // Construimos el filtro OR: code ILIKE %term% OR locator ILIKE %term% OR description ILIKE %term%
    // Para hacerlo simple, buscaremos coincidencia parcial en los 3 campos usando el primer término más largo
    const mainTerm = terms.reduce((a, b) => a.length > b.length ? a : b);
    
    const { data, error } = await supabase
      .from('stock_almacen')
      .select('*')
      .or(`code.ilike.%${mainTerm}%,locator.ilike.%${mainTerm}%,description.ilike.%${mainTerm}%`)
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
    }));
  },

  // Actualizar cantidad física
  async updateCantidad(id: number, cantidad: number): Promise<void> {
    const { error } = await supabase
      .from('stock_almacen')
      .update({ cantidad, fecha_cambio: new Date().toISOString() })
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