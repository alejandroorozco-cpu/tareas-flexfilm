export interface RolTurno {
  id: number;
  empleado: string;
  fecha: string;
  turno: "A" | "B" | "C" | "D";
  hora_inicio: string;
  hora_fin: string;
  creado_en?: string;
}

export interface EmpleadoRol {
  nombre: string;
  turnoHoy: string;
  horaInicio: string;
  horaFin: string;
}
