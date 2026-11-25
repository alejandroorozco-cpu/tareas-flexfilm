import { supabase } from '@/lib/supabase';
import type { BitacoraRegistro, BitacoraInput, EventoBitacora, EstadoBitacora } from '../types';

const LS_BITACORA = 'erp_bitacora_vales_v1';

export const LINEAS_BITACORA = ['LINEA 1', 'LINEA 2', 'LINEA 3', 'LINEA 4', 'LINEA 5', 'LINEA 9', 'LINEA 10', 'General'];
export const AREAS_BITACORA = ['UTILITIES', 'Mantenimiento', 'Producción', 'CPP', 'Almacén', 'Electrical', 'Electronics', 'Calidad'];
export const ORGS_BITACORA = ['FlexFilm', 'MSW/LINEA 9/LINEA 10/POWER PLANT', 'Almacén', 'IT', 'EHS'];

function leerLocal(): BitacoraRegistro[] {
  try {
    const raw = localStorage.getItem(LS_BITACORA);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function guardarLocal(items: BitacoraRegistro[]): void {
  try {
    localStorage.setItem(LS_BITACORA, JSON.stringify(items));
  } catch {
    // ignorar
  }
}

function crearEvento(accion: EventoBitacora['accion'], usuario: string | null | undefined, detalle: string): EventoBitacora {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fecha: new Date().toISOString(),
    accion,
    usuario: (usuario || '').trim() || 'usuario_login',
    detalle,
  };
}

function normalizarFila(row: any): BitacoraRegistro {
  const descontado = Boolean(row.descontado) || row.estado === 'Atendido';
  return {
    ...row,
    descontado,
    estado: descontado ? 'Atendido' : 'Pendiente',
    historial: Array.isArray(row.historial) ? row.historial : [],
  };
}

export const bitacoraService = {
  async getRegistros(limite = 5000): Promise<BitacoraRegistro[]> {
    const { data, error } = await supabase
      .from('vales_manuales_bitacora')
      .select('*')
      .order('id', { ascending: false })
      .limit(limite);

    if (!error && Array.isArray(data)) {
      return data.map(normalizarFila);
    }
    return leerLocal().map(normalizarFila);
  },

  async crearRegistro(
    input: BitacoraInput,
    meta?: { userId?: string | null; creadoPor?: string | null }
  ): Promise<BitacoraRegistro> {
    const usuario = (meta?.creadoPor || '').trim() || 'usuario_login';
    const ahora = new Date().toISOString();
    const descontado = Boolean(input.descontado);
    const estado: EstadoBitacora = descontado ? 'Atendido' : 'Pendiente';

    const evento = crearEvento(
      'CREAR',
      usuario,
      `Registro de bitácora para vale #${input.numero_vale} (${input.area} · ${input.linea})`
    );

    const payload = {
      numero_vale: Number(input.numero_vale),
      numero_empleado: input.numero_empleado.trim().toUpperCase(),
      nombre_empleado: input.nombre_empleado.trim().toUpperCase(),
      linea: input.linea,
      area: input.area,
      organizacion: input.organizacion,
      descontado,
      estado,
      comentarios: input.comentarios?.trim() || null,
      user_id: meta?.userId || 'anonimo',
      creado_por: usuario,
      cerrado_por: descontado ? usuario : null,
      fecha_cierre: descontado ? ahora : null,
      historial: [evento],
      creado_en: ahora,
    };

    const { data, error } = await supabase
      .from('vales_manuales_bitacora')
      .insert([payload])
      .select('*')
      .maybeSingle();

    if (error) {
      const respaldo: BitacoraRegistro = { ...payload, id: Date.now() };
      guardarLocal([respaldo, ...leerLocal()]);
      return respaldo;
    }
    return normalizarFila(data);
  },

  async actualizarComentario(
    id: number,
    comentarios: string,
    meta?: { usuario?: string | null }
  ): Promise<void> {
    const usuario = (meta?.usuario || '').trim() || 'usuario_login';
    const { error } = await supabase.rpc('rpc_bitacora_actualizar_comentario', {
      p_id: id,
      p_comentarios: comentarios,
      p_usuario: usuario,
    });

    if (error) {
      throw new Error(error.message || 'No se pudo actualizar el comentario de bitácora');
    }
  },

  async cambiarEstado(
    id: number,
    estado: EstadoBitacora,
    meta?: { usuario?: string | null }
  ): Promise<void> {
    const usuario = (meta?.usuario || '').trim() || 'usuario_login';
    const { error } = await supabase.rpc('rpc_bitacora_cambiar_estado', {
      p_id: id,
      p_estado: estado,
      p_usuario: usuario,
    });

    if (error) {
      throw new Error(error.message || 'No se pudo cambiar el estado de bitácora');
    }
  },
};