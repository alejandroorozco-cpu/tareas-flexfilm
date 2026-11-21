export type EstadoHallazgo =
  | 'Pendiente'
  | 'En progreso'
  | 'Completado'
  | 'En espera'
  | 'Cancelado';

export interface EvidenciaItem {
  url: string;
  nombre?: string;
  provider: 'cloudinary' | 'drive';
  subidoEn?: string;
}

export interface Hallazgo {
  id: number;
  id_original: number | null;
  area: string;
  accion: string;
  responsable: string;
  responsable_email: string | null;
  fecha_compromiso: string | null;
  estado: EstadoHallazgo;
  avance: number;
  ultima_actualizacion: string | null;
  proximo_paso: string | null;
  bloqueadores: string | null;
  comentarios: string | null;
  evidencia_url: string | null;
  evidencias: EvidenciaItem[];
  creado_en: string | null;
}

export interface HallazgoUpdate {
  estado?: EstadoHallazgo;
  avance?: number;
  fecha_compromiso?: string | null;
  proximo_paso?: string | null;
  bloqueadores?: string | null;
  comentarios?: string | null;
  responsable?: string;
  responsable_email?: string | null;
  evidencias?: EvidenciaItem[];
  ultima_actualizacion?: string;
}

export interface ResumenAuditoria {
  total: number;
  completados: number;
  enProgreso: number;
  pendientes: number;
  enEspera: number;
  atrasados: number;
  avancePromedio: number;
  porcentajeCompletado: number;
  porArea: Record<string, {
    total: number;
    completados: number;
    avancePromedio: number;
    porcentajeCompletado: number;
  }>;
  porResponsable: Record<string, {
    total: number;
    completados: number;
    avancePromedio: number;
  }>;
}

export interface FiltrosAuditoria {
  estado?: EstadoHallazgo | '';
  area?: string;
  responsable?: string;
  texto?: string;
}
export interface HallazgoInput {
  area: string;
  accion: string;
  responsable: string;
  responsable_email: string | null;
  fecha_compromiso: string | null;
  estado: EstadoHallazgo;
  avance: number;
  proximo_paso?: string | null;
  bloqueadores?: string | null;
  comentarios?: string | null;
}
export interface ProcedimientoAuditoria {
  id: number;
  codigo: string;
  titulo: string;
  area: string;
  version: string;
  descripcion: string | null;
  archivo_url: string;
  archivo_nombre: string;
  subido_por: string | null;
  creado_en: string;
}