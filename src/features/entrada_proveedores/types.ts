export type ValorCumple = "SI" | "NO" | "N.A." | "";

export type EstatusFO005 =
  | "EN_PLANTA"
  | "VERIFICADO"
  | "LISTO_SALIDA"
  | "CERRADO"
  | "CANCELADO";

export type EtapaOperativaFO005 =
  | "ENTRADA_VIGILANCIA"
  | "VERIFICACION_ALMACEN"
  | "RECEPCION_ALMACEN"
  | "SALIDA_VIGILANCIA"
  | "AJUSTE_AUDITADO";

export type TipoEventoAuditoriaFO005 =
  | "CREACION_ENTRADA"
  | "VERIFICACION_ALMACEN"
  | "AUTORIZACION_SALIDA"
  | "CIERRE_SALIDA"
  | "AJUSTE_AUDITADO"
  | "CANCELACION_FOLIO"
  | "CATALOGO_TIPO_ENTRADA";

export interface CambioCampoAuditoria {
  campo: string;
  antes: string;
  despues: string;
}

export interface RegistroAuditoriaFO005 {
  id: number;
  registro_id: number;
  folio: string;
  tipo_evento?: TipoEventoAuditoriaFO005;
  etapa?: string | null;
  estacion?: string | null;
  actor_uid?: string | null;
  actor_nombre?: string | null;
  actor_rol?: string | null;
  modificado_por: string;
  motivo_ajuste: string;
  cambios: CambioCampoAuditoria[];
  huella_integridad?: string | null;
  creado_en: string;
}

export interface TipoEntradaCatalogo {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface CumpleFO005 {
  transp_limpia: ValorCumple;
  transp_extintor: ValorCumple;
  transp_reversa: ValorCumple;
  transp_fugas: ValorCumple;
  transp_escape: ValorCumple;
  oper_chaleco: ValorCumple;
  oper_credencial: ValorCumple;
  oper_licencia: ValorCumple;
  oper_poliza: ValorCumple;
  oper_politica: ValorCumple;
  recep_identificacion: ValorCumple;
  recep_certificado: ValorCumple;
  recep_hoja: ValorCumple;
  recep_orden: ValorCumple;
  recep_rombo: ValorCumple;
  cond_enlonado: ValorCumple;
  cond_limpieza: ValorCumple;
  cond_embalaje: ValorCumple;
  cond_selloHT: ValorCumple;
  cond_tarima: ValorCumple;
  hoyos: ValorCumple;
  agua: ValorCumple;
  olor: ValorCumple;
  materialAjeno: ValorCumple;
  sellos: ValorCumple;
  muestraLab: ValorCumple;
}

export interface RegistroFO005Json {
  folio: string;
  fechaHoraEntrada: string;
  gateEntry: string;
  rgp: string;
  ordenCompra: string;
  ordenesCompra: string[];
  factura: string;
  tipoEntrada: string;
  numGuia: string;
  vehiculoDesc: string;
  piezas: string;
  paquetes: string;
  numLote: string;
  numTarja: string;
  numComplaint: string;
  proveedor: string;
  areaDestino: string;
  tipoVehiculo: string;
  tipoVehiculoOtro: string;
  chofer: string;
  lineaTransporte: string;
  placa: string;
  tipoMaterial: string;
  urgencia: string;
  usuario: string;
  numRelojEntrada: string;
  numSellos: string;
  verificaSalidaNombre: string;
  fechaVerificacionAlmacen: string;
  firmaVerificacionAlmacen: string;
  autorizaSalidaNombre: string;
  fechaSalida: string;
  firmaSalida: string;
  fechaHoraRevisionVacio: string;
  nombreVigilanciaSalida: string;
  numRelojSalida: string;
  firmaVigilancia: string;
  cumple: CumpleFO005;
}

export interface EntradaProveedorRow {
  id: number;
  user_id: string;
  folio: string;
  estatus: EstatusFO005;
  fecha_hora_entrada: string;
  proveedor: string;
  placa: string;
  chofer: string | null;
  orden_compra: string | null;
  area_destino: string | null;
  datos_json?: RegistroFO005Json;
  creado_por_uid?: string | null;
  creado_por_nombre?: string | null;
  cancelado_por_uid?: string | null;
  cancelado_por_nombre?: string | null;
  cancelado_motivo?: string | null;
  cancelado_en?: string | null;
  creado_en: string;
  actualizado_en: string;
}
