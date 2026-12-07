export interface CoResponsableItem {
  id: string;
  nombre: string;
  firmaBase64: string;
}

export interface MaterialFormItem {
  cant: number;
  cod: string;
  desc: string;
  obs: string;
  fotoNombre?: string | null;
  fotoBase64?: string | null;
  responsables: CoResponsableItem[];
}

export interface RegistroResponsivaDb {
  id: number;
  folio: string;
  empleado_id: string;
  empleado_nombre: string;
  area: string;
  linea: string;
  fecha_registro: string;
  cantidad: number;
  codigo: string;
  descripcion: string;
  observaciones: string;
  materiales: MaterialFormItem[];
  firma_base64: string;
  firma_url: string;
  drive_url: string;
  drive_file_id: string;
  user_id: string;
  creado_por: string | null;
  creado_en: string;
}

export interface CoResponsableDb {
  id: number;
  folio: string;
  empleado_id: string;
  empleado_nombre: string;
  codigo: string;
  descripcion_item: string;
  firma_base64: string;
  firma_url: string;
  momento_firma: string;
  fecha_texto: string;
  user_id: string;
  creado_por: string | null;
  creado_en: string;
}