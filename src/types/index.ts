// ============================================================
// Tipos del dominio
// ============================================================

export type Rol =    "admin" | "supervisor" | "operador" | "comprador" | 'auditado' | 'auditor' | 'auditor';
export type EstatusUsuario = "activo" | "comida" | "inactivo" | "no_volvio";
export type EstatusTarea =
  | "pendiente"
  | "en_ejecucion"
  | "pausada"
  | "finalizada"
  | "cancelada";
export type GravedadIncidencia = "baja" | "media" | "alta";
export type EstatusIncidencia = "abierta" | "en_revision" | "resuelta";
export type EstadoMontacargas = "disponible" | "en_uso" | "mantenimiento";

export type Categoria = "Sindicalizado" | "No Sindicalizado";
export type UnidadMedida = "kg" | "unidad";

/**
 * Tipo de tarea:
 *  - "montacargas" = tareas asignadas a operadores (mueven montacargas).
 *  - "supervisor" = tareas asignadas a supervisores (no manejan montacargas).
 */
export type TipoTarea = "montacargas" | "supervisor";

// ============================================================
// Usuario
// ============================================================
export interface Usuario {
  uid: string;
  nombre: string;
  email: string;
  rol: Rol;
  montacargasAsignado: string | null;
  colorTarjeta: string;
  estatus: EstatusUsuario;
  comidaInicio: number | null;
  comidaFin: number | null;
  creadoEn: number;
  creadoPor: string;
  noEmpleado?: string;
  departamento?: string;
  turno?: string;
  puesto?: string;
  categoria?: Categoria;
}

// ============================================================
// Catalogos
// ============================================================
export interface Catalogos {
  departamentos: string[];
  turnos: string[];
  puestos: string[];
  lineas: string[];
  actualizadoEn: number;
}

// ============================================================
// Montacargas
// ============================================================
export interface Montacargas {
  numero: string;
  operadorActual: string | null;
  estado: EstadoMontacargas;
}

// ============================================================
// Tarea
// ============================================================
export interface Tarea {
  numero: string;
  titulo: string;
  descripcion: string;
  estatus: EstatusTarea;
  tipo: TipoTarea;
  asignadoA: string;
  asignadoPor: string;
  montacargas: string;
  colorTarjeta: string;
  autoasignada: boolean;
  creadaEn: number;
  iniciadaEn: number | null;
  ultimoInicioMs: number | null;
  tiempoAcumuladoMs: number;
  finalizadaEn: number | null;
  finalizadaPor: string | null;
  canceladaPor: string | null;
  motivoCancelacion: string | null;
  fotoInicio: string | null;
  motivoSinFotoInicio: string | null;
  fotosFin: string[];
  motivoSinFotoFin: string | null;
  fotoFin?: string | null;
  fotosReferencia: string[];
}

// ============================================================
// Incidencia
// ============================================================
export interface Incidencia {
  numero: string;
  titulo: string;
  descripcion: string;
  gravedad: GravedadIncidencia;
  fotoUrl: string | null;
  tareaRelacionada: string | null;
  reportadaPor: string;
  estatus: EstatusIncidencia;
  creadaEn: number;
  resueltaEn: number | null;
  resueltaPor: string | null;
}

// ============================================================
// Contador
// ============================================================
export interface Contador {
  fecha: string;
  total: number;
  finalizadas: number;
  enEjecucion: number;
  pausadas: number;
  pendientes: number;
  operadoresEnComida: number;
  operadoresNoVolvieron: number;
  ultimaActualizacion: number;
}

// ============================================================
// Config del sistema
// ============================================================
export interface ConfigSistema {
  ultimoNumeroTarea: number;
  ultimoNumeroIncidencia: number;
  umbralAlertaComidaMin: number;
  minutosComida: number;
  nombreEmpresa: string;
  zonasTrabajo: string[];
  version: string;
}

// ============================================================
// Inventario
// ============================================================
export interface ProductoInventario {
  id: string;
  operadorUid: string;
  operadorNombre: string;
  montacargas: string;
  linea: string;
  descripcion: string;
  unidadMedida: UnidadMedida;
  cantidadInicial: number;
  stockActual: number;
  totalEntregado: number;
  creadoEn: number;
  actualizadoEn: number;
  ultimoEnModificarUid: string;
  ultimoEnModificarNombre: string;
  ultimoEnModificarFecha?: number;
}

export interface MovimientoInventario {
  id: string;
  productoId: string;
  operadorUid: string;
  tipo: "entrada" | "salida";
  cantidad: number;
  motivo: string;
  uid: string;
  nombre: string;
  fecha: number;
}

export interface LineaInventario {
  nombre: string;
  creadoEn: number;
}

// ============================================================
// Pedidos
// ============================================================
export type TipoCarga = "sencillo" | "full" | "no_aplica";

export interface Pedido {
  id: string;
  material: string;
  cantidad: number;
  tipoCarga: TipoCarga;
  notas: string;
  solicitadoPorUid: string;
  solicitadoPorNombre: string;
  montacargas: string;
  creadoEn: number;
  actualizadoEn: number;
  editadoPorUid: string | null;
  editadoPorNombre: string | null;
}

// ============================================================
// Helper para normalizar tareas viejas (sin tipo)
// ============================================================
export function normalizarTipo(tarea: Tarea): TipoTarea {
  if (tarea.tipo === "supervisor" || tarea.tipo === "montacargas") {
    return tarea.tipo;
  }
  return "montacargas";
}


// ============================================================
// Módulo de Básculas — Calibración
// ============================================================

export type ResultadoCalibracion = "aprobado" | "rechazado" | "condicional";

export interface GpsBascula {
  lat: number;
  lng: number;
  precision?: number;
  capturadoEn: number;
}

export interface RegistroCalibracion {
  fecha: string;
  tecnico: string;
  resultado: ResultadoCalibracion;
  notas?: string;
  fotoBascula?: string;
  certificados?: string[];
  gps?: GpsBascula;
  actualizadoEn: number;
  actualizadoPor: string;
  actualizadoPorNombre: string;
}

export interface Bascula {
  id: string;
  virgen?: boolean;      // true = QR generado sin activar
  activadoEn?: number;
  activadoPor?: string;
  activadoPorNombre?: string;
  nombre: string;
  marca?: string;
  modelo?: string;
  numeroSerie?: string;
  fechaCalibracion?: string;
  proximaCalibracion?: string;
  tecnico?: string;
  resultado?: ResultadoCalibracion;
  notas?: string;
  fotoBascula?: string;
  certificados?: string[];
  gps?: GpsBascula;
  creadoEn: number;
  creadoPor: string;
  creadoPorNombre: string;
  actualizadoEn?: number;
  actualizadoPor?: string;
  actualizadoPorNombre?: string;
  historialCalibraciones?: RegistroCalibracion[];
  eliminada?: boolean;
}
