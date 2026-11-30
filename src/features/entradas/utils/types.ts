export type FormatoImpresion = "SENCILLA" | "DOBLE" | "TRIPLE" | "NO";

export interface ItemPO {
  pr: string;
  user: string;
  code: string;
  description: string;
  qty: number;
  originalQty: number;
  uom: string;
  unitPrice: number;
  currency: string;
  buyer: string;
  buyerAsignado: string;
  supplier: string;
  po: string;
  ubicacion: string;
  imprimir: FormatoImpresion;
  copies: number;
  locSugerida: string;
  photoBase64: string | null;
}

export interface ItemPORaw {
  pr?: string;
  user?: string;
  code?: string;
  description?: string;
  qty?: number;
  originalQty?: number;
  uom?: string;
  unitPrice?: number;
  currency?: string;
  buyer?: string;
  buyerAsignado?: string;
  supplier?: string;
  po?: string;
}

export interface FilaGuardado extends ItemPO {
  factura: string;
  fechaFactura: string;
  gateEntry: string;
  gin: string;
  rgp?: string;
  sheetId?: string;
  elaboradoPor: string;
  comentarios: string;
}

export interface POResult {
  success: boolean;
  message?: string;
  items?: ItemPO[];
  buyer?: string;
  supplier?: string;
  currency?: string;
  elaboradoPorOpciones?: string[];
  fromCache?: boolean;
}