import type { EstadoHallazgo } from '../types';

export const ESTADOS: EstadoHallazgo[] = [
  'Pendiente',
  'En progreso',
  'Completado',
  'En espera',
  'Cancelado',
];

export const COLORES_ESTADO: Record<EstadoHallazgo, string> = {
  'Pendiente':    '#fd7e14',
  'En progreso':  '#ffc107',
  'Completado':   '#28a745',
  'En espera':    '#6c757d',
  'Cancelado':    '#dc3545',
};

export const ESTADO_A_AVANCE: Partial<Record<EstadoHallazgo, number>> = {
  'Pendiente':   0,
  'En progreso': 25,
  'Completado':  100,
};