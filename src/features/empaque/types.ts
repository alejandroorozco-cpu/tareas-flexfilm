// src/features/empaque/types.ts

export interface MaterialEmpaque {
  id: number;
  codigo: string;
  nombre: string;
  tipo: string;
  medida: string | null;
  unidad: string;
  stock_actual: number;
  stock_minimo: number;
  ubicacion: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface MovimientoEmpaque {
  id: number;
  material_id: number;
  tipo: "entrada" | "salida" | "ajuste";
  cantidad: number;
  motivo: string | null;
  creado_por: string | null;
  creado_en: string;
}

export type VistaEmpaque = "inventario" | "movimientos" | "erp";

export interface NuevoMaterialForm {
  codigo: string;
  nombre: string;
  tipo: string;
  medida: string;
  unidad: string;
  stock_actual: string;
  stock_minimo: string;
  ubicacion: string;
}