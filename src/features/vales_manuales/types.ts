export type EstadoVale = 'Abierto' | 'Cerrado';

export type AccionHistorialVale =
  | 'CREAR'
  | 'EDITAR_COMENTARIO'
  | 'CERRAR'
  | 'REABRIR';

export interface HistorialValeEvento {
  id: string;
  fecha: string;
  accion: AccionHistorialVale;
  usuario: string;
  detalle: string;
}

export interface EmpleadoVale {
  id: string;
  nombre: string;
  creado_en?: string;
}

export interface MaterialValeItem {
  id: string;
  cantidad: number;
  unidad: string;
  codigo: string;
  descripcion: string;
  locacion?: string;
  ordenCompra?: string;
  idUrgencia?: string;
  justificacion: string;
}

export interface ValeManualRegistro {
  id: number;
  numero_vale: number;
  numero_empleado: string;
  nombre_empleado: string;
  linea: string;
  area: string;
  organizacion: string;
  estado: EstadoVale;
  comentarios: string | null;
  materiales: MaterialValeItem[];
  user_id?: string;
  creado_por?: string | null;
  cerrado_por?: string | null;
  fecha_cierre?: string | null;
  historial?: HistorialValeEvento[];
  creado_en: string;
}

export interface ValeManualInput {
  numero_empleado: string;
  nombre_empleado: string;
  linea: string;
  area: string;
  organizacion: string;
  comentarios?: string;
  materiales: Omit<MaterialValeItem, 'id'>[];
}