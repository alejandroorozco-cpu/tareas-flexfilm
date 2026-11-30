export interface Material {
  id: number;
  codigo: string;
  nombre_comun: string;
  unidad: string;
  precio: number;
  tipo_residuo?: "RME" | "RP" | "SUBPRODUCTO" | null;
  clave_semarnat?: string | null;
  corriente_residuo?: string | null;
  tipo_operacion?: string | null;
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
  foto_url?: string;
  bascula_id?: number;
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
  placas_tracto?: string;
  conductor: string;
  licencia_chofer?: string;
  folio_carta_porte?: string;
  manifiesto_no?: string;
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
  tipo_residuo?: "RME" | "RP" | "SUBPRODUCTO";
  clave_semarnat?: string;
  tipo_operacion?: string;
}

export interface ScrapCorreo {
  id: number;
  correo: string;
  nombre?: string | null;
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
  rfc?: string | null;
  autorizacion_ambiental?: string | null;
  vigencia_autorizacion?: string | null;
}

export interface LineaTransporte {
  id: number;
  nombre: string;
  rfc?: string | null;
  permiso_sct?: string | null;
  autorizacion_transporte_ambiental?: string | null;
  vigencia_autorizacion?: string | null;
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
  foto_url?: string | null;
}

export interface RemisionHistorial {
  id: number;
  remision_no: string;
  creado_en: string;
  estado?: "ACTIVA" | "CANCELADA";
  motivo_cancelacion?: string | null;
  caja_no: string;
  sello_no?: string | null;
  placas_caja: string;
  placas_tracto?: string | null;
  conductor: string;
  licencia_chofer?: string | null;
  folio_carta_porte?: string | null;
  manifiesto_no?: string | null;
  manifiesto_foto_url?: string | null;
  manifiesto_actualizado_por?: string | null;
  manifiesto_actualizado_en?: string | null;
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
  condicion_viaje?: "VIAJE_UNICO" | "MISMO_VIAJE_DOS_REMISIONES" | "VIAJE_INDEPENDIENTE" | string | null;
  remision_vinculada?: string | null;
  nota_viaje?: string | null;
  scrap_tickets: TicketHistorial[];
}

export interface PlanDiarioItem {
  id: number;
  fecha_plan: string;
  consignatario_nombre: string;
  linea_transporte: string | null;
  cantidad_unidades: number;
  tipo_unidad: string;
  caja_no: string | null;
  placas_caja: string | null;
  conductor: string | null;
  material_descripcion: string;
  familias_material: string[];
  nivel_patio_pct: number;
  codigo_material: string | null;
  cantidad_estimada: number;
  unidad: string;
  hora_objetivo: string | null;
  observaciones: string | null;
  fotos_evidencia: string[];
  estado: "PROGRAMADO" | "CUMPLIDO" | "PARCIAL" | "CANCELADO";
  remision_no_cumplida: string | null;
  correo_enviado: boolean;
  correo_enviado_en: string | null;
  creado_por: string | null;
  creado_en: string;
}

export interface NuevaLineaPlanInput {
  cantidad_unidades: number;
  tipo_unidad: string;
  material_descripcion: string;
  familias_material: string[];
  nivel_patio_pct: number;
  hora_objetivo: string;
  observaciones: string;
  fotos_evidencia: string[];
}

export interface TicketBascula {
  id: number;
  lote_viaje: string;
  fecha_pesaje: string;
  consignatario_nombre: string;
  placas_caja: string;
  caja_no: string | null;
  conductor: string | null;
  ticket_no: string;
  peso_neto: number;
  peso_bruto: number;
  foto_url: string;
  observaciones: string | null;
  estado: "PENDIENTE" | "USADO";
  remision_no: string | null;
  creado_en: string;
}

export type VistaScrap = "formulario" | "plan" | "historial" | "catalogo" | "reportes" | "configuracion";

export type CampoTransporte = "caja_no" | "placas_caja" | "conductor" | "consignatario" | "linea_transporte";