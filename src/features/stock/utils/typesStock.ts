export interface ItemInventario {
  rowIndex: number;
  code: string;
  descripcion: string;
  unidad: string;
  cantidadERP: number;
  locator: string;
  orgCode: string;
  cantidadFisica: number | null;
  fechaCaducidad: string;
  estado: string;
  comentariosInv: string;
  modificadoPor?: string;
  fechaCambio?: string;
  ajusteAplicadoErp?: number;
  estadoAjuste?: string;
  fechaAjusteErp?: string;
  ajustadoPor?: string;
  alertaSync?: string;
  origenSync?: string;
  ultimaVariacionErp?: number;
  fechaUltimoMovErp?: string;
}

export type TipoLog = "history" | "findings" | "manual" | "transfers";

export interface CambioPendiente {
  quantity: number;
  code: string;
  desc: string;
  locator: string;
  erp: number;
  organization_code?: string;
}