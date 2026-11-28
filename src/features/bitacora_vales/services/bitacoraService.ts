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
localStorage.setItem(LS_BITACORA, JSON.stringify(items.slice(0, 100)));
} catch {
// ignorar si el almacenamiento local no está disponible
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
async getRegistros(limite?: number): Promise<BitacoraRegistro[]> {
const tamanoLote = 1000;
const maxFilas = typeof limite === 'number' && limite > 0 ? limite : Number.POSITIVE_INFINITY;
const todos: BitacoraRegistro[] = [];
let desde = 0;

while (todos.length < maxFilas) {
  const hasta = Math.min(desde + tamanoLote - 1, maxFilas - 1);
  const { data, error } = await supabase
    .from('vales_manuales_bitacora')
    .select('*')
    .order('id', { ascending: false })
    .range(desde, hasta);

  if (error) {
    throw new Error(error.message || 'No se pudo consultar la bitácora en Supabase');
  }

  const lote = (data || []) as BitacoraRegistro[];
  todos.push(...lote);

  if (lote.length < (hasta - desde + 1)) {
    break;
  }
  desde += tamanoLote;
}

return todos;

return Array.isArray(todos) ? todos.map(normalizarFila) : [];
},

async getRegistrosPaginados(params: {
pagina?: number;
tamanoPagina?: number;
busqueda?: string;
estado?: string;
}): Promise<{ registros: BitacoraRegistro[]; total: number }> {
const pagina = Math.max(1, params.pagina ?? 1);
const tamano = Math.max(1, params.tamanoPagina ?? 50);
const desde = (pagina - 1) * tamano;
const hasta = desde + tamano - 1;
const q = (params.busqueda || '').trim();
const estado = (params.estado || '').trim();

let query = supabase
  .from('vales_manuales_bitacora')
  .select('*', { count: 'exact' })
  .order('id', { ascending: false });

if (estado) {
  query = query.eq('estado', estado);
}

if (q) {
  const escaped = q.replace(/[%_,]/g, '');
  const filtros: string[] = [
    `numero_empleado.ilike.*${escaped}*`,
    `nombre_empleado.ilike.*${escaped}*`,
    `linea.ilike.*${escaped}*`,
    `area.ilike.*${escaped}*`,
    `organizacion.ilike.*${escaped}*`,
    `comentarios.ilike.*${escaped}*`,
    `cerrado_por.ilike.*${escaped}*`,
  ];
  if (/^\d+$/.test(escaped)) {
    filtros.unshift(`numero_vale.eq.${escaped}`);
  }
  query = query.or(filtros.join(','));
}

const { data, error, count } = await query.range(desde, hasta);

if (error) {
  throw new Error(error.message || 'No se pudo consultar la bitácora en Supabase');
}

const lista = Array.isArray(data) ? data.map(normalizarFila) : [];
return {
  registros: lista,
  total: typeof count === 'number' ? count : lista.length,
};
},

async crearRegistro(
input: BitacoraInput,
meta?: { userId?: string | null; creadoPor?: string | null }
): Promise<BitacoraRegistro> {
const usuario = (meta?.creadoPor || '').trim() || 'usuario_login';
const ahora = new Date().toISOString();
const descontado = Boolean(input.descontado);
const estado: EstadoBitacora = descontado ? 'Atendido' : 'Pendiente';
const numeroVale = Number(input.numero_vale);
const numeroEmpleado = input.numero_empleado.trim().toUpperCase();
const nombreEmpleado = input.nombre_empleado.trim().toUpperCase();
const comentarios = input.comentarios?.trim() || null;

const evento = crearEvento(
  'CREAR',
  usuario,
  `Registro de bitácora para vale #${numeroVale} (${input.area} · ${input.linea})`
);

const payload = {
  numero_vale: numeroVale,
  numero_empleado: numeroEmpleado,
  nombre_empleado: nombreEmpleado,
  linea: input.linea,
  area: input.area,
  organizacion: input.organizacion,
  descontado,
  estado,
  comentarios,
  user_id: meta?.userId || 'anonimo',
  creado_por: usuario,
  cerrado_por: descontado ? usuario : null,
  fecha_cierre: descontado ? ahora : null,
  historial: [evento],
  creado_en: ahora,
};

const { data: rpcData, error: rpcError } = await supabase.rpc('rpc_bitacora_crear_registro', {
  p_numero_vale: numeroVale,
  p_numero_empleado: numeroEmpleado,
  p_nombre_empleado: nombreEmpleado,
  p_linea: input.linea,
  p_area: input.area,
  p_organizacion: input.organizacion,
  p_descontado: descontado,
  p_comentarios: comentarios,
  p_user_id: meta?.userId || null,
  p_usuario: usuario,
});

if (!rpcError && rpcData) {
  const fila = Array.isArray(rpcData) ? rpcData[0] : rpcData;
  if (fila) return normalizarFila(fila);
}

const { data, error } = await supabase
  .from('vales_manuales_bitacora')
  .insert([payload])
  .select('*')
  .maybeSingle();

if (error) {
  const respaldo: BitacoraRegistro = { ...payload, id: Date.now() };
  guardarLocal([respaldo, ...leerLocal()]);
  throw new Error(error.message || 'No se pudo guardar en Supabase; se guardó respaldo local');
}

return normalizarFila(data || payload);
},

async actualizarComentario(
id: number,
comentarios: string,
meta?: { usuario?: string | null }
): Promise<void> {
const usuario = (meta?.usuario || '').trim() || 'usuario_login';
const { error } = await supabase.rpc('rpc_bitacora_actualizar_comentario', {
  p_id: id,
  p_comentarios: comentarios.trim(),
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