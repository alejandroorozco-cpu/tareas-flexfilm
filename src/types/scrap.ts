export interface ScrapItem {
  id?: number;
  item_code: string;
  descripcion: string;
  cantidad: number;
  motivo: string;
  estatus: "pendiente" | "aprobado" | "rechazado";
  creado_en?: string;
  creado_por?: string;
}
