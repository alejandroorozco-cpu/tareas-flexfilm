export type EstadoBitacora = 'Pendiente' | 'Atendido';

export type AccionBitacora = 'CREAR' | 'EDITAR_COMENTARIO' | 'ATENDER' | 'REABRIR';

export interface EventoBitacora {
  id: string;
  fecha: string;
  accion: AccionBitacora;
  usuario: string;
  detalle: string;
}

export interface BitacoraRegistro {
  id: number;
  numero_vale: number;
  numero_empleado: string;
  nombre_empleado: string;
  linea: string;
  area: string;
  organizacion: string;
  descontado: boolean;
  estado: EstadoBitacora;
  comentarios: string | null;
  user_id?: string;
  creado_por?: string | null;
  cerrado_por?: string | null;
  fecha_cierre?: string | null;
  historial?: EventoBitacora[];
  creado_en: string;
}

export interface BitacoraInput {
  numero_vale: number;
  numero_empleado: string;
  nombre_empleado: string;
  linea: string;
  area: string;
  organizacion: string;
  descontado?: boolean;
  comentarios?: string;
}