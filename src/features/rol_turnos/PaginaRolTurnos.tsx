import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Calendar, Loader2, RefreshCw, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RolTurno } from "@/types/rol_turnos";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

export function PaginaRolTurnos() {
  const [cargando, setCargando] = useState(true);
  const [datos, setDatos] = useState<RolTurno[]>([]);
  const [vacaciones, setVacaciones] = useState<any[]>([]);
  const [mesActual, setMesActual] = useState(new Date().getMonth()); 
  
  async function cargarDatos() {
    setCargando(true);
    try {
      const anio = new Date().getFullYear();
      const mesStr = String(mesActual + 1).padStart(2, "0");
      const inicio = `${anio}-${mesStr}-01`;
      const ultimoDia = new Date(anio, mesActual + 1, 0).getDate();
      const fin = `${anio}-${mesStr}-${String(ultimoDia).padStart(2, "0")}`;

      // 1. Cargar Rol de Turnos
      const { data: rolData, error: rolError } = await supabase
        .from("rol_turnos")
        .select("*")
        .gte("fecha", inicio)
        .lte("fecha", fin)
        .order("fecha", { ascending: true });

      if (rolError) throw rolError;
      setDatos(rolData || []);

      // 2. Cargar Vacaciones de este mes (para cruzar)
      const { data: vacData, error: vacError } = await supabase
        .from("vacaciones_solicitudes")
        .select("*")
        .lte("fecha_inicio", fin)
        .gte("fecha_fin", inicio);

      if (vacError) throw vacError;
      setVacaciones(vacData || []);

    } catch (e: any) {
      toast.error("Error al cargar datos: " + e.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarDatos();
  }, [mesActual]);

  const anio = new Date().getFullYear();
  const diasEnMes = new Date(anio, mesActual + 1, 0).getDate();
  const diasArray = Array.from({ length: diasEnMes }, (_, i) => i + 1);

  // Unir empleados del rol y de vacaciones para que no se pierda ninguno
  const empleadosRol = datos.map(d => d.empleado);
  const empleadosVac = vacaciones.map(v => v.empleado_nombre);
  const empleados = Array.from(new Set([...empleadosRol, ...empleadosVac])).sort();

  const getColorTurno = (turno: string) => {
    if (turno === "A") return "bg-blue-100 text-blue-800 font-bold border border-blue-200";
    if (turno === "B") return "bg-green-100 text-green-800 font-bold border border-green-200";
    if (turno === "C") return "bg-amber-100 text-amber-800 font-bold border border-amber-200";
    return "bg-slate-100 text-slate-400 font-bold border border-slate-200"; 
  };

  // Función para saber si un empleado está de vacaciones en una fecha específica
  const estaDeVacaciones = (empleado: string, fechaStr: string) => {
    // Comparación de strings directa ("YYYY-MM-DD") para evitar problemas de zona horaria
    return vacaciones.find(v => {
      const nombreCoincide = v.empleado_nombre.toLowerCase().trim() === empleado.toLowerCase().trim();
      const dentroDeRango = fechaStr >= v.fecha_inicio && fechaStr <= v.fecha_fin;
      return nombreCoincide && dentroDeRango;
    });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Calendar className="w-8 h-8 text-slate-400" />
            Rol de Turnos y Vacaciones
          </h1>
          <p className="text-slate-500 mt-1">Calendario de guardias y control de ausencias</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={mesActual}
            onChange={(e) => setMesActual(Number(e.target.value))}
            className="px-4 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand/30 font-semibold text-slate-700"
          >
            {MESES.map((mes, idx) => (
              <option key={idx} value={idx}>{mes} {anio}</option>
            ))}
          </select>
          <button onClick={cargarDatos} className="p-2.5 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition text-slate-600">
            <RefreshCw className={cn("w-5 h-5", cargando && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {cargando ? (
          <div className="p-12 flex items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin" /> Cargando rol...
          </div>
        ) : empleados.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <p>No hay datos registrados para este mes.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-100 border-b border-slate-300">
                <tr>
                  <th className="px-4 py-3 text-left sticky left-0 bg-slate-100 z-10 shadow-[1px_0_0_0_#e2e8f0]">Empleado</th>
                  {diasArray.map(dia => (
                    <th key={dia} className="px-1 py-3 text-center min-w-[35px] font-bold text-slate-600">{dia}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {empleados.map(emp => (
                  <tr key={emp} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-800 sticky left-0 bg-white z-10 shadow-[1px_0_0_0_#e2e8f0]">{emp}</td>
                    {diasArray.map(dia => {
                      const fechaDia = `${anio}-${String(mesActual + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
                      
                      // 1. Buscar turno
                      const registro = datos.find(d => {
                        const [y, m, dd] = d.fecha.split("-");
                        return d.empleado === emp && Number(y) === anio && Number(m) === (mesActual + 1) && Number(dd) === dia;
                      });

                      // 2. Buscar si está de vacaciones
                      const vacacion = estaDeVacaciones(emp, fechaDia);

                      if (vacacion) {
                        return (
                          <td key={dia} className="px-1 py-2 text-center">
                            <div 
                              className="w-8 h-8 mx-auto rounded-md flex items-center justify-center bg-red-100 text-red-600 border border-red-300 font-bold shadow-sm" 
                              title={`Vacaciones: ${vacacion.tipo} (${vacacion.dias} días)`}
                            >
                              <AlertTriangle className="w-4 h-4" />
                            </div>
                          </td>
                        );
                      }

                      return (
                        <td key={dia} className="px-1 py-2 text-center">
                          {registro ? (
                            <div className={cn("w-8 h-8 mx-auto rounded-md flex items-center justify-center text-xs", getColorTurno(registro.turno))} title={`${registro.hora_inicio} - ${registro.hora_fin}`}>
                              {registro.turno}
                            </div>
                          ) : (
                            <div className="w-8 h-8 mx-auto rounded-md bg-slate-50 text-slate-200 flex items-center justify-center text-xs">-</div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center gap-4 text-sm font-semibold text-slate-700 bg-white p-4 rounded-xl border border-slate-200 w-fit shadow-sm">
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-blue-100 border border-blue-300" /> Turno A (7am - 3pm)</div>
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-green-100 border border-green-300" /> Turno B (3pm - 11pm)</div>
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-amber-100 border border-amber-300" /> Turno C (11pm - 7am)</div>
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-slate-100 border border-slate-300" /> Descanso</div>
        <div className="flex items-center gap-2 ml-4 pl-4 border-l border-slate-300">
          <div className="w-4 h-4 rounded bg-red-100 border border-red-400 flex items-center justify-center text-red-600"><AlertTriangle className="w-3 h-3" /></div> 
          Vacaciones / Ausencia
        </div>
      </div>
    </div>
  );
}
