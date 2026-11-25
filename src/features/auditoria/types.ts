export type EstadoHallazgo =
  | 'Pendiente'
  | 'En progreso'
  | 'Completado'
  | 'En espera'
  | 'Cancelado';

export type OrigenHallazgo =
  | 'Auditoria Interna'
  | 'Auditoria Externa'
  | 'Cliente'
  | 'Seguridad / EHS'
  | 'Operacion / Planta';

export type EstatusRequisito = 'Cumple' | 'En tiempo' | 'Por vencer' | 'Vencido';
export type PeriodicidadRequisito = 'Mensual' | 'Trimestral' | 'Semestral' | 'Anual';
export type EstadoIncidenteFlash = 'Abierto' | 'En investigacion' | 'Cerrado';
export type EstadoMoc = 'Pendiente aprobacion' | 'Aprobado' | 'Rechazado';

export interface EvidenciaItem {
  url: string;
  nombre?: string;
  provider: 'cloudinary' | 'drive';
  subidoEn?: string;
}

export interface RegistroAuditoriaLog {
  id: string;
  fecha: string;
  accion: 'CREAR' | 'EDITAR' | 'CIERRE' | 'REAPERTURA';
  usuario: string;
  motivo: string;
  resumen: string;
}

export interface Hallazgo {
  id: number;
  id_original: number | null;
  area: string;
  accion: string;
  origen?: OrigenHallazgo;
  clausula_iso?: string | null;
  causa_raiz?: string | null;
  verificacion_eficacia?: string | null;
  verificado_por?: string | null;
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
  historial_auditoria?: RegistroAuditoriaLog[];
  creado_en: string | null;
}

export interface HallazgoUpdate {
  estado?: EstadoHallazgo;
  avance?: number;
  fecha_compromiso?: string | null;
  origen?: OrigenHallazgo;
  clausula_iso?: string | null;
  causa_raiz?: string | null;
  verificacion_eficacia?: string | null;
  verificado_por?: string | null;
  proximo_paso?: string | null;
  bloqueadores?: string | null;
  comentarios?: string | null;
  responsable?: string;
  responsable_email?: string | null;
  evidencias?: EvidenciaItem[];
  historial_auditoria?: RegistroAuditoriaLog[];
  ultima_actualizacion?: string;
  _motivoCambio?: string;
  _usuarioEmail?: string | null;
}

export interface ResumenAuditoria {
  total: number;
  completados: number;
  enProgreso: number;
  pendientes: number;
  enEspera: number;
  cancelados: number;
  porVencer: number;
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
  origen?: OrigenHallazgo | '';
  responsable?: string;
  texto?: string;
}

export interface HallazgoInput {
  area: string;
  accion: string;
  origen?: OrigenHallazgo;
  clausula_iso?: string | null;
  causa_raiz?: string | null;
  verificacion_eficacia?: string | null;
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

export interface RequisitoNormativo {
  id: number;
  codigo: string;
  requisito: string;
  norma_o_autoridad: string;
  area: string;
  periodicidad: PeriodicidadRequisito;
  fecha_vencimiento: string;
  estatus: EstatusRequisito;
  responsable: string;
  evidencia_url?: string | null;
}

export interface IncidenteFlash {
  id: number;
  folio: string;
  titulo: string;
  area: string;
  tipo: 'Incidente' | 'Derrame / Ambiental' | 'Condicion insegura' | 'MOC';
  severidad: 'Baja' | 'Media' | 'Alta' | 'Critica';
  estado: EstadoIncidenteFlash | EstadoMoc;
  reportado_por: string;
  detalle: string;
  evidencia_url?: string | null;
  creado_en: string;
}