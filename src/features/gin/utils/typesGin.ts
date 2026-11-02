export interface DashboardData {
  generado: string;
  total: number;
  closed: number;
  open: number;
  allWeeks: string[];
  weeklyCumulative: { week: string; opened: number; closed: number; open: number }[];
  weeklyNewClosed: { week: string; new: number; closed: number }[];
  compradores: Record<string, {
    total: number; closed: number; open: number;
    items: PenItem[];
    motivos: Record<string, number>;
    weekly?: { week: string; opened: number; closed: number; open: number }[];
  }>;
  motivos: Record<string, { total: number; closed: number; open: number }>;
  openItems: PenItem[];
}

export interface PenItem {
  pen: string;
  rowIndex: number;
  comprador: string;
  inicio: string | null;
  cierre: string | null;
  closed: boolean;
  factura: string;
  proveedor: string;
  motivo: string;
  comentarios: string;
}

export interface DetailRow {
  rowIndex: number;
  pen: string;
  inicio: string;
  factura: string;
  proveedor: string;
  po: string;
  codigo: string;
  desc: string;
  cantidad: string;
  unidad: string;
  ubicacion: string;
  motivo: string;
  comprador: string;
  elaboradoPor: string;
  gins: string;
  comentariosComprador: string;
  cierre: string;
  closed: boolean;
}

export interface DetailData { rows: DetailRow[]; }

export interface DocItem {
  id: string;
  name: string;
  type: string;
  url: string;
  date: string;
}

export type DocsMap = Record<string, DocItem[]>;

export interface Expeditor {
  name: string;
  buyers: string[] | null;
}