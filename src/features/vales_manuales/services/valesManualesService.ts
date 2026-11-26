import { supabase } from '@/lib/supabase';
import type {
  ValeManualRegistro,
  ValeManualInput,
  EmpleadoVale,
  EstadoVale,
} from '../types';

const LS_VALES = 'erp_vales_manuales_registros_v1';
const LS_EMPLEADOS = 'erp_vales_manuales_empleados_v1';

export const LINEAS_VALE = [
  'LINEA 9',
  'LINEA 10',
  'PCR',
  'CPP',
  'POWER PLANT',
  'COATING',
];

export const AREAS_VALE = [
  'ALOX',
  'ELECTRICAL',
  'ELECTRONICOS',
  'EREMA',
  'FACILITIES',
  'IT',
  'LAB',
  'MECANICOS',
  'METALIZADO',
  'MOLDEO',
  'PACKING',
  'SAFETY',
  'POWER PLANT',
  'SLITTER',
  'UTILITIES',
  'WINDER',
  'STORE',
];

export const ORGANIZACIONES_VALE = [
  'MSW/LINEA 9/LINEA 10/POWER PLANT',
  'MAW/ALOX',
  'MXW/PCR',
  'MCW/CPP',
  'MOW/COATING',
];
export const UNIDADES_VALE = ['PZA', 'KG', 'LT', 'M', 'ROLLO', 'CAJA', 'PAQ'];
export const JUSTIFICACIONES_VALE = [
  'Cierre de mes',
  'Fallo del ERP',
  'Muestras',
  'Garantia',
  'RGP',
  'JW',
  'CG',
  'Materiales urgentes con remisión',
  'Materiales no inventariados',
  'Errores en factura u orden de compra (PO)',
  'Material de préstamo',
  'Expensive',
];

function leerLocal<T>(clave: string): T[] {
  try {
    const raw = localStorage.getItem(clave);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function guardarLocal<T>(clave: string, items: T[]): void {
  try {
    localStorage.setItem(clave, JSON.stringify(items));
  } catch {
    // ignorar errores de cuota en localStorage
  }
}

function normalizarVale(row: any): ValeManualRegistro {
  const estado: EstadoVale = row.estado === 'Cerrado' ? 'Cerrado' : 'Abierto';
  return {
    ...row,
    estado,
    materiales: Array.isArray(row.materiales) ? row.materiales : [],
    historial: Array.isArray(row.historial) ? row.historial : [],
  };
}

export const valesManualesService = {
  async obtenerCatalogos(): Promise<{ lineas: string[]; areas: string[]; orgs: string[]; justificaciones: string[] }> {
    const base = {
      lineas: [...LINEAS_VALE],
      areas: [...AREAS_VALE],
      orgs: [...ORGANIZACIONES_VALE],
      justificaciones: [...JUSTIFICACIONES_VALE],
    };

    const { data, error } = await supabase
      .from('vales_manuales_catalogos')
      .select('tipo, valor')
      .order('id', { ascending: true });

    if (error || !Array.isArray(data)) {
      return base;
    }

    const unir = (iniciales: string[], tipo: 'linea' | 'area' | 'org' | 'justificacion') => {
      const set = new Set<string>(iniciales);
      for (const row of data) {
        if (row?.tipo === tipo && typeof row?.valor === 'string' && row.valor.trim()) {
          set.add(row.valor.trim().toUpperCase());
        }
      }
      return Array.from(set);
    };

    return {
      lineas: unir(LINEAS_VALE, 'linea'),
      areas: unir(AREAS_VALE, 'area'),
      orgs: unir(ORGANIZACIONES_VALE, 'org'),
      justificaciones: unir(JUSTIFICACIONES_VALE, 'justificacion'),
    };
  },

  async agregarOpcionCatalogo(
    tipo: 'linea' | 'area' | 'org' | 'justificacion',
    valor: string,
    usuario?: string | null
  ): Promise<string> {
    const limpio = valor.trim().toUpperCase();
    if (!limpio) throw new Error('Escribe un valor válido');

    const { data, error } = await supabase.rpc('rpc_catalogo_agregar', {
      p_tipo: tipo,
      p_valor: limpio,
      p_usuario: (usuario || '').trim() || 'usuario_login',
    });

    if (error) {
      throw new Error(error.message || 'No se pudo guardar la opción en Supabase');
    }

    const fila = Array.isArray(data) ? data[0] : data;
    return String(fila?.valor || limpio).trim().toUpperCase();
  },

  async getVales(limite = 5000): Promise<ValeManualRegistro[]> {
    const { data, error } = await supabase
      .from('vales_manuales_registros')
      .select('*')
      .order('id', { ascending: false })
      .limit(limite);

    if (!error && Array.isArray(data)) {
      return data.map(normalizarVale);
    }
    return leerLocal<ValeManualRegistro>(LS_VALES).map(normalizarVale);
  },

  async getEmpleados(): Promise<EmpleadoVale[]> {
    const { data, error } = await supabase
      .from('vales_manuales_empleados')
      .select('*')
      .order('nombre', { ascending: true });

    if (!error && Array.isArray(data)) {
      return data;
    }
    return leerLocal<EmpleadoVale>(LS_EMPLEADOS);
  },

  async registrarEmpleado(
    id: string,
    nombre: string,
    meta?: { userId?: string | null; creadoPor?: string | null }
  ): Promise<EmpleadoVale> {
    const limpioId = id.trim().toUpperCase();
    const limpioNombre = nombre.trim().toUpperCase();
    const nuevo: EmpleadoVale = {
      id: limpioId,
      nombre: limpioNombre,
      creado_en: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('vales_manuales_empleados')
      .upsert([nuevo], { onConflict: 'id' })
      .select('*')
      .maybeSingle();

    if (error) {
      const actuales = leerLocal<EmpleadoVale>(LS_EMPLEADOS).filter((e) => e.id !== limpioId);
      guardarLocal(LS_EMPLEADOS, [nuevo, ...actuales]);
      return nuevo;
    }
    return (data as EmpleadoVale) || nuevo;
  },

  async crearVale(
    input: ValeManualInput,
    meta?: {
      userId?: string | null;
      creadoPor?: string | null;
      numeroVale?: number | null;
      registrarEmpleado?: boolean;
    }
  ): Promise<ValeManualRegistro> {
    const usuario = (meta?.creadoPor || '').trim() || 'usuario_login';
    const uid = (meta?.userId || '').trim() || 'anonimo';
    const materialesNormalizados = (input.materiales || []).map((m, idx) => ({
      id: `${Date.now()}-${idx + 1}`,
      cantidad: Number(m.cantidad) || 0,
      unidad: String(m.unidad || 'PZA').trim(),
      codigo: String(m.codigo || '').trim().toUpperCase(),
      descripcion: String(m.descripcion || '').trim(),
      locacion: String(m.locacion || '').trim(),
      ordenCompra: String(m.ordenCompra || '').trim(),
      idUrgencia: String(m.idUrgencia || '').trim(),
      justificacion: String(m.justificacion || '').trim(),
    }));

    const { data, error } = await supabase.rpc('rpc_vale_crear_atomico', {
      p_numero_empleado: input.numero_empleado.trim().toUpperCase(),
      p_nombre_empleado: input.nombre_empleado.trim().toUpperCase(),
      p_linea: input.linea,
      p_area: input.area,
      p_organizacion: input.organizacion,
      p_comentarios: input.comentarios?.trim() || null,
      p_materiales: materialesNormalizados,
      p_user_id: uid,
      p_creado_por: usuario,
      p_numero_vale: meta?.numeroVale ?? null,
      p_registrar_empleado: meta?.registrarEmpleado ?? true,
    });

    if (error) {
      throw new Error(error.message || 'No se pudo crear el vale manual de forma atómica');
    }

    const fila = (Array.isArray(data) ? data[0] : data) as ValeManualRegistro;
    return normalizarVale({
      ...fila,
      materiales: Array.isArray(fila?.materiales) ? fila.materiales : materialesNormalizados,
      historial: Array.isArray(fila?.historial) ? fila.historial : [],
    });
  },

  async actualizarComentario(
    id: number,
    comentarios: string,
    meta?: { usuario?: string | null }
  ): Promise<void> {
    const usuario = (meta?.usuario || '').trim() || 'usuario_login';
    const { error } = await supabase.rpc('rpc_vale_actualizar_comentario', {
      p_id: id,
      p_comentarios: comentarios,
      p_usuario: usuario,
    });

    if (error) {
      throw new Error(error.message || 'No se pudo actualizar el comentario del vale');
    }
  },

  async cambiarEstadoVale(
    id: number,
    estado: EstadoVale,
    meta?: { usuario?: string | null }
  ): Promise<void> {
    const usuario = (meta?.usuario || '').trim() || 'usuario_login';
    const { error } = await supabase.rpc('rpc_vale_cambiar_estado', {
      p_id: id,
      p_estado: estado,
      p_usuario: usuario,
    });

    if (error) {
      throw new Error(error.message || 'No se pudo cambiar el estado del vale');
    }
  },
  async buscarCatalogoHallazgos(
    termino: string,
    limite = 25
  ): Promise<Array<{ code: string; description: string }>> {
    const limpio = termino.trim();
    if (!limpio) return [];

    const patron = `%${limpio.replace(/[%_]/g, '')}%`;
    const { data, error } = await supabase
      .from('catalogo_hallazgos')
      .select('code, description')
      .or(`code.ilike.${patron},description.ilike.${patron}`)
      .limit(limite);

    if (error || !Array.isArray(data)) {
      return [];
    }

    return data
      .filter((row) => row?.code)
      .map((row) => ({
        code: String(row.code).trim().toUpperCase(),
        description: String(row.description || '').trim(),
      }));
  },
  async obtenerDescripcionCatalogoExacta(codigo: string): Promise<string | null> {
    const limpio = codigo.trim().toUpperCase();
    if (!limpio) return null;

    const { data, error } = await supabase
      .from('catalogo_hallazgos')
      .select('code, description')
      .ilike('code', limpio)
      .limit(1);

    if (error || !Array.isArray(data) || data.length === 0) {
      return null;
    }

    const desc = String(data[0]?.description || '').trim();
    return desc || null;
  },

  async consultarStockAlmacen(
    codigo: string
  ): Promise<{
    totalCantidad: number;
    sugerenciaOrigen: string;
    ubicaciones: Array<{ org: string; locator: string; quantity: number; uom: string; description: string }>;
  }> {
    const limpio = codigo.trim().toUpperCase();
    if (!limpio) {
      return { totalCantidad: 0, sugerenciaOrigen: '', ubicaciones: [] };
    }

    const { data, error } = await supabase
      .from('stock_almacen')
      .select('*')
      .ilike('code', limpio)
      .limit(50);

    if (error || !Array.isArray(data) || data.length === 0) {
      return { totalCantidad: 0, sugerenciaOrigen: '', ubicaciones: [] };
    }

    const ubicaciones = data
      .map((row: any) => {
        const orgRaw =
          row?.organization_code ?? row?.organization ?? row?.org ?? row?.organizacion ?? 'ALMACEN';
        return {
          org: String(orgRaw || 'ALMACEN').trim(),
          locator: String(row?.locator || 'SIN LOCACION').trim(),
          quantity: Number(row?.quantity) || 0,
          uom: String(row?.uom || 'PZA').trim(),
          description: String(row?.description || '').trim(),
        };
      })
      .filter((u) => u.quantity > 0)
      .sort((a, b) => b.quantity - a.quantity);

    const totalCantidad = ubicaciones.reduce((acc, item) => acc + item.quantity, 0);
    const mejor = ubicaciones[0];
    const sugerenciaOrigen = mejor
      ? `${mejor.org} (${mejor.locator}) con ${mejor.quantity} ${mejor.uom}`
      : '';

    return { totalCantidad, sugerenciaOrigen, ubicaciones };
  },
};
