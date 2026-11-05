export interface Entregados {
  zapatos: boolean;
  camisa: boolean;
  pantalon: boolean;
  overol: boolean;
  cofia: boolean;
  camisa_regalo: boolean; // NUEVO
}

export interface EmpleadoUniformes {
  numEmp: string;
  nombre: string;
  zapatos: string;
  camisa: string;
  pantalon: string;
  overol: string;
  pedido: string;
  codigoUnitam: string;
  adelanto: string;
  fechaAct: string;
  correo: string;
  telefono: string;
  area: string;
  cofia: string;
  camisa_regalo: string; // NUEVO
  organizacion: string;
  autorizado: boolean;
  entregados: Entregados;
}

export interface UniformesResponse {
  success: boolean;
  numEmp?: string;
  nombre?: string;
  zapatos?: string;
  camisa?: string;
  pantalon?: string;
  overol?: string;
  pedido?: string;
  codigoUnitam?: string;
  adelanto?: string;
  fechaAct?: string;
  correo?: string;
  telefono?: string;
  area?: string;
  cofia?: string;
  camisa_regalo?: string; // NUEVO
  organizacion?: string;
  autorizado?: boolean;
  entregados?: Entregados;
  message?: string;
}

export type ItemKey = "zapatos" | "camisa" | "pantalon" | "overol" | "cofia" | "camisa_regalo"; // NUEVO

export interface ItemsSeleccion {
  zapatos: boolean;
  camisa: boolean;
  pantalon: boolean;
  overol: boolean;
  cofia: boolean;
  camisa_regalo: boolean; // NUEVO
}
