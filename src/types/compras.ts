// ============================================================
// Tipos — Módulo Compras (Supabase)
// ============================================================

export interface Proveedor {
  id: number;
  vendor_number: string;
  vendor_name: string;
  vendor_name_alt?: string;
  email_address?: string;
  global_email?: string;
  phone_number?: string;
  contact_person_name?: string;
  country?: string;
  vendor_type?: string;       // ← NUEVO
  activo: boolean;
}

export interface PRItem {
  id: number;
  pr_id: number;
  item_code: string;
  descripcion: string;
  cantidad: number;
  uom: string;
  // Asignación
  proveedor_id?: number;
  proveedor_temp_id?: number;
  asignado_en?: string;
  // Datos extras del sheet
  req_status?: string;
  po_number?: string;
  vendor_name?: string;
  req_date?: string;
  // Relación (si se hace join)
  proveedor?: Proveedor;
  pr?: {
    req_no: string;
    estatus: string;
  };
}
export interface ProveedorTemporal {
  id: number;
  vendor_name: string;
  email_address: string;
  phone_number?: string;
  contact_person_name?: string;
  notas?: string;
  activo: boolean;
  creado_en: string;
  creado_por?: string;
  creado_por_nombre?: string;
}
export interface AsignacionRfq {
  id: number;
  pr_item_id: number;
  proveedor_id?: number | null;
  proveedor_temp_id?: number | null;
  rfq_no?: string;
  estado: "pendiente" | "enviada" | "respondida" | "seleccionada" | "descartada";
  enviado_en?: string;
  respondido_en?: string;
  precio_unitario?: number;
  moneda?: string;
  tiempo_entrega?: string;
  notas?: string;
  creado_en: string;
  creado_por?: string;
  creado_por_nombre?: string;
}