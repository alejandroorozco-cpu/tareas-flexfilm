export interface InvItem {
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
}

export interface FotoStock {
  id: number;
  name: string;
  mimeType: string;
  data: string;
}