export interface Empleado { id: string; nombre: string; }
export interface InvItem { cod: string; desc: string; }

export interface RespInitialData {
  success: boolean;
  empleados: Empleado[];
  areas: string[];
  lineas: string[];
  inventario: InvItem[];
  message?: string;
}

export interface CoResponsable {
  id: string;
  nombre: string;
  firmaBase64: string;
}

export interface RespItemForm {
  id: number;
  cant: number;
  cod: string;
  desc: string;
  descLocked: boolean;
  obs: string;
  fotoFile: File | null;
  fotoB64: string | null;
  responsables: CoResponsable[];
}

export interface DatosBusquedaFolio {
  folio: string;
  titular: string;
  cod: string;
  desc: string;
}

export type ModalMode = "new" | "update";