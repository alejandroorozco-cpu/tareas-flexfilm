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

// NUEVOS TIPOS
export interface ScrapCorreo {
  id: number;
  correo: string;
}

export type VistaScrap = "formulario" | "catalogo" | "reportes" | "configuracion";

export type CampoTransporte = "caja_no" | "placas_caja" | "conductor";
