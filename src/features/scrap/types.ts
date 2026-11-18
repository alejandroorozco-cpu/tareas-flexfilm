// src/features/scrap/types.ts
export interface Material {
  id: number;
  codigo: string;
  nombre_comun: string;
  unidad: string;
  precio: number;
}

export interface TicketLinea {
  id_temp: string;
  codigo: string;
  descripcion: string;
  cantidad: string;
  unidad: string;
  peso_neto: string;
  peso_bruto: string;
  ticket_no: string;
}

export interface DatosRemision {
  fecha: string;
  formato: string;
  remision_no: string;
  embarcador_nombre: string;
  embarcador_direccion: string;
  embarcador_clave: string;
  consignatario_nombre: string;
  consignatario_direccion: string;
  linea_transporte: string;
  caja_no: string;
  sello_no: string;
  placas_caja: string;
  conductor: string;
  visto_bueno_seguridad: string;
  visto_bueno_carga: string;
  observaciones: string;
  sello_destinatario: string;
}

export interface NuevoMaterialForm {
  codigo: string;
  nombre_comun: string;
  unidad: string;
  precio: string;
}

export interface ScrapCorreo {
  id: number;
  correo: string;
}

export interface ScrapCatalogoItem {
  id: number;
  tipo: CampoTransporte;
  valor: string;
}

export interface Consignatario {
  id: number;
  nombre: string;
  direccion: string;
}

export interface LineaTransporte {
  id: number;
  nombre: string;
}

export interface ChoferPerfil {
  id: number;
  nombre: string;
  consignatario_id: number | null;
  linea_transporte_id: number | null;
}

export interface TicketHistorial {
  id: number;
  ticket_no: string;
  codigo: string;
  descripcion: string;
  cantidad: number;
  unidad: string;
  peso_neto: number;
  peso_bruto: number;
  precio_unitario?: number;
}

export interface RemisionHistorial {
  id: number;
  remision_no: string;
  creado_en: string;
  caja_no: string;
  placas_caja: string;
  conductor: string;
  observaciones: string;
  peso_neto_total: number;
  peso_bruto_total: number;
  creado_por: string | null;
  embarcador_nombre?: string | null;
  consignatario_nombre?: string | null;
  consignatario_direccion?: string | null;
  linea_transporte?: string | null;
  visto_bueno_seguridad?: string | null;
  visto_bueno_carga?: string | null;
  scrap_tickets: TicketHistorial[];
}

export type VistaScrap = "formulario" | "historial" | "catalogo" | "reportes" | "configuracion";

export type CampoTransporte = "caja_no" | "placas_caja" | "conductor" | "consignatario" | "linea_transporte";